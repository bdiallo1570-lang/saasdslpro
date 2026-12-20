import {
  CorridorCode,
  CorridorTarifType,
  DevisStatus,
  ModeTransport,
  PricingCategory,
  Prisma,
  SequenceType,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/errors';
import { nextSequenceNumber } from '@/lib/sequence';
import { getCurrentRateToGnf } from '@/lib/exchangeRate';
import {
  auCentime,
  calculerLignes,
  calculerTotaux,
  CorridorCalculError,
  LigneCalculee,
  resteAPayer,
  statutFacture,
  TarifsCorridor,
  verifierTransport,
} from './corridors.calcul';
import {
  DevisCorridorInput,
  FactureCorridorInput,
  ModificationFactureInput,
  PaiementCorridorInput,
  LivraisonReglagesInput,
  ProfilInput,
  PagePubliqueInput,
} from './corridors.schema';

// Documents financiers des corridors Chine → Europe (EUR), Chine → États-Unis (USD) et Chine →
// Canada (CAD) : devis et proformas, factures, encaissements et reçus. Totalement séparé de la
// Guinée (tables à part) : rien ici ne touche à la caisse de Madina, aux soldes GNF des clients
// ni aux créances Guinée. Chaque lecture filtre sur le corridor : un document EU n'est jamais
// servi par une adresse US ou CA.

export class CorridorError extends AppError {}

const VALIDITE_JOURS = 15;
const MODIFIABLE: DevisStatus[] = ['BROUILLON', 'ENVOYE'];
// Paiements en série (double clic, deux agents) : même verrou et même délai que la Guinée
const TRANSACTION_OPTIONS = { timeout: 15000, maxWait: 10000 };

const n = (v: Prisma.Decimal | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));

function erreurCalcul<T>(fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    if (error instanceof CorridorCalculError) throw new CorridorError(error.message);
    throw error;
  }
}

// ─── Profil (identité imprimée sur les documents) ─────────────────────────

export async function getProfil(code: CorridorCode) {
  const profil = await prisma.corridorProfil.findUnique({ where: { code } });
  if (!profil) throw new CorridorError('Corridor non configuré.', 404);
  return profil;
}

export type Profil = Awaited<ReturnType<typeof getProfil>>;

export function serializeProfil(p: Profil) {
  return {
    ...p,
    tauxTva: n(p.tauxTva),
    fraisLivraison: p.fraisLivraison === null ? null : n(p.fraisLivraison),
    minimumM3: p.minimumM3 === null ? null : n(p.minimumM3),
  };
}

// Voie maritime : volume minimum facturé par colis (Admin), tracé au journal
export async function setMinimumM3(code: CorridorCode, minimumM3: number | null, userId: string) {
  await getProfil(code);
  const profil = await prisma.$transaction(async (tx) => {
    const p = await tx.corridorProfil.update({
      where: { code },
      data: { minimumM3: minimumM3 === null ? null : Math.round(minimumM3 * 1000) / 1000 },
    });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:minimum_m3',
        entityType: 'CorridorProfil',
        entityId: code,
        metadata: { minimumM3 },
      },
    });
    return p;
  });
  return serializeProfil(profil);
}

// Livraison à domicile : forfait et transporteurs proposés aux agents (Admin)
export async function setReglagesLivraison(code: CorridorCode, input: LivraisonReglagesInput, userId: string) {
  await getProfil(code);
  const transporteurs = [...new Map(input.transporteurs.map((t) => [t.toLowerCase(), t])).values()];
  const profil = await prisma.$transaction(async (tx) => {
    const p = await tx.corridorProfil.update({
      where: { code },
      data: { fraisLivraison: input.fraisLivraison === null ? null : auCentime(input.fraisLivraison), transporteurs },
    });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:livraison',
        entityType: 'CorridorProfil',
        entityId: code,
        metadata: { fraisLivraison: input.fraisLivraison, transporteurs },
      },
    });
    return p;
  });
  return serializeProfil(profil);
}

// Page publique du corridor sur le site : pays couverts, délais et moyens de paiement (Admin)
export async function setPagePublique(code: CorridorCode, input: PagePubliqueInput, userId: string) {
  await getProfil(code);
  const moyensPaiement = [...new Set(input.moyensPaiement)];
  const profil = await prisma.$transaction(async (tx) => {
    const p = await tx.corridorProfil.update({ where: { code }, data: { ...input, moyensPaiement } });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:page_publique',
        entityType: 'CorridorProfil',
        entityId: code,
        metadata: { ...input, moyensPaiement },
      },
    });
    return p;
  });
  return serializeProfil(profil);
}

export async function updateProfil(code: CorridorCode, input: ProfilInput, userId: string) {
  await getProfil(code);
  const profil = await prisma.$transaction(async (tx) => {
    const p = await tx.corridorProfil.update({ where: { code }, data: input });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:profil',
        entityType: 'CorridorProfil',
        entityId: code,
        metadata: input,
      },
    });
    return p;
  });
  return serializeProfil(profil);
}

// ─── Tarifs (historisés : jamais modifiés, remplacés) ─────────────────────

// Guinée : le dédouanement au m³ est fixé en GNF (frais payés à Conakry) et facturé en USD, au taux
// du jour saisi dans « Taux de change » ; sans taux, le dédouanement ne peut pas être facturé
export async function getTarifs(code: CorridorCode): Promise<TarifsCorridor & { dedouanementGnf?: number | null }> {
  const actifs = await prisma.corridorTarif.findMany({
    where: { corridor: code, isActive: true },
    orderBy: { effectiveFrom: 'desc' },
  });
  const prix = (type: CorridorTarifType) => {
    const t = actifs.find((a) => a.type === type);
    return t ? n(t.prix) : null;
  };
  const tarifs = {
    standardKg: prix('AERIEN_STANDARD'),
    sensibleKg: prix('AERIEN_SENSIBLE'),
    maritimeM3: prix('MARITIME'),
    dedouanementM3: prix('DEDOUANEMENT'),
  };
  if (code !== 'GN') return tarifs;
  const dedouanementGnf = tarifs.dedouanementM3;
  const taux = dedouanementGnf ? await getCurrentRateToGnf('USD').catch(() => null) : null;
  return {
    ...tarifs,
    dedouanementM3: dedouanementGnf && taux ? auCentime(dedouanementGnf / taux) : null,
    dedouanementGnf,
  };
}

// La Guinée ne passe ici que pour la voie maritime : son aérien a sa propre facturation (GNF),
// ses propres tarifs au kilo et ses encaissements dans la caisse de Madina
const TARIFS_GN: CorridorTarifType[] = ['MARITIME', 'DEDOUANEMENT'];

function verifierVoie(code: CorridorCode, transport: ModeTransport) {
  if (code === 'GN' && transport !== 'MARITIME') {
    throw new CorridorError(
      'Pour la Guinée, seuls les documents maritimes sont établis ici : l’aérien passe par la facturation Guinée.',
    );
  }
}

// Filtres par voie (section Aérien ou Maritime) ; sans voie : tout le corridor
const facturesDeLaVoie = (transport?: ModeTransport): Prisma.CorridorFactureWhereInput =>
  transport ? { transport } : {};

// Un acompte (versé avant la facture, dès la réception du colis) suit la voie de son colis ; un
// acompte sans colis (ancienne saisie) compte dans l'aérien
const paiementsDeLaVoie = (transport?: ModeTransport): Prisma.CorridorPaiementWhereInput => {
  if (!transport) return {};
  if (transport === 'MARITIME') {
    return { OR: [{ facture: { transport: 'MARITIME' } }, { factureId: null, colis: { transport: 'MARITIME' } }] };
  }
  return {
    OR: [
      { facture: { transport: 'AERIEN' } },
      { factureId: null, OR: [{ colisId: null }, { colis: { transport: 'AERIEN' } }] },
    ],
  };
};

export async function getHistoriqueTarifs(code: CorridorCode) {
  const lignes = await prisma.corridorTarif.findMany({
    where: { corridor: code },
    orderBy: { effectiveFrom: 'desc' },
    take: 60,
  });
  return lignes.map((t) => ({
    id: t.id,
    type: t.type,
    prix: n(t.prix),
    effectiveFrom: t.effectiveFrom,
    isActive: t.isActive,
  }));
}

// Tarifs au kilo repris par la réception des colis (table des tarifs des colis, par corridor) : les
// Réglages du corridor restent la seule source des prix.
const CATEGORIE_COLIS: Partial<Record<CorridorTarifType, { categorie: PricingCategory; libelle: string }>> = {
  AERIEN_STANDARD: { categorie: 'STANDARD', libelle: 'Colis standard' },
  AERIEN_SENSIBLE: { categorie: 'RISQUE', libelle: 'Colis à risque' },
};

export async function setTarif(code: CorridorCode, type: CorridorTarifType, prix: number, userId: string) {
  if (code === 'GN' && !TARIFS_GN.includes(type)) {
    throw new CorridorError('Les tarifs aériens de la Guinée se règlent dans « Tarifs » (en GNF).');
  }
  await prisma.$transaction(async (tx) => {
    await tx.corridorTarif.updateMany({ where: { corridor: code, type, isActive: true }, data: { isActive: false } });
    await tx.corridorTarif.create({ data: { corridor: code, type, prix: auCentime(prix), createdById: userId } });
    const colis = CATEGORIE_COLIS[type];
    if (colis) {
      const { devise } = await tx.corridorProfil.findUniqueOrThrow({ where: { code }, select: { devise: true } });
      await tx.pricingRule.updateMany({
        where: { corridor: code, categoryName: colis.categorie, isActive: true },
        data: { isActive: false },
      });
      await tx.pricingRule.create({
        data: {
          corridor: code,
          categoryName: colis.categorie,
          label: colis.libelle,
          pricePerKg: auCentime(prix),
          currency: devise,
        },
      });
    }
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:tarif',
        entityType: 'CorridorTarif',
        entityId: code,
        metadata: { type, prix },
      },
    });
  });
  return getTarifs(code);
}

// ─── Commun ───────────────────────────────────────────────────────────────

async function verifierClient(clientId: string) {
  const client = await prisma.client.findFirst({ where: { id: clientId, deletedAt: null } });
  if (!client) throw new CorridorError('Client introuvable.', 404);
}

interface ClientEnBase {
  id: string;
  fullName: string;
  clientCode: string;
  phoneWhatsapp: string | null;
  phoneGn: string | null;
  phoneCn: string | null;
  address: string | null;
}

const clientDto = (c: ClientEnBase) => ({
  id: c.id,
  nom: c.fullName,
  code: c.clientCode,
  telephone: c.phoneWhatsapp || c.phoneGn || c.phoneCn || null,
  adresse: c.address,
});

interface LigneEnBase {
  type: string;
  libelle: string;
  quantite: Prisma.Decimal;
  unite: string;
  prixUnitaire: Prisma.Decimal;
  montant: Prisma.Decimal;
}

const ligneDto = (l: LigneEnBase) => ({
  type: l.type,
  libelle: l.libelle,
  quantite: n(l.quantite),
  unite: l.unite,
  prixUnitaire: n(l.prixUnitaire),
  montant: n(l.montant),
});

interface TotauxEnBase {
  tauxTva: Prisma.Decimal;
  sousTotal: Prisma.Decimal;
  remise: Prisma.Decimal;
  totalHt: Prisma.Decimal;
  montantTva: Prisma.Decimal;
  totalTtc: Prisma.Decimal;
}

const totauxDto = (d: TotauxEnBase) => ({
  tauxTva: n(d.tauxTva),
  sousTotal: n(d.sousTotal),
  remise: n(d.remise),
  totalHt: n(d.totalHt),
  montantTva: n(d.montantTva),
  totalTtc: n(d.totalTtc),
});

// Le calcul utilise le taux de taxe du profil au moment de l'émission ; il est ensuite figé sur le
// document (un changement de taux ne modifie jamais un document déjà émis).
// `tauxImpose` : taux déjà figé sur une facture qu'on modifie (sinon celui du profil)
function chiffrer(
  input: { lignes: DevisCorridorInput['lignes']; remise: number },
  tarifs: TarifsCorridor,
  profil: Profil,
  transport: ModeTransport,
  tauxImpose?: number,
) {
  const taux = tauxImpose ?? n(profil.tauxTva);
  return erreurCalcul(() => {
    // Un document aérien ne contient pas de fret maritime, et inversement
    verifierTransport(input.lignes, transport);
    const lignes = calculerLignes(input.lignes, tarifs, profil.nom, profil.devise);
    const totaux = calculerTotaux(lignes, input.remise, taux);
    return { lignes, totaux, tauxTva: taux };
  });
}

const lignesData = (lignes: LigneCalculee[]) => lignes.map((l) => ({ ...l }));

// ─── Devis / proforma ─────────────────────────────────────────────────────

const devisInclude = {
  client: true,
  lignes: { orderBy: { ordre: 'asc' } },
  facture: { select: { id: true, numero: true } },
} satisfies Prisma.CorridorDevisInclude;

type DevisComplet = Prisma.CorridorDevisGetPayload<{ include: typeof devisInclude }>;

const expire = (status: DevisStatus, validUntil: Date) =>
  (status === 'BROUILLON' || status === 'ENVOYE') && validUntil.getTime() < Date.now();

export function serializeDevis(d: DevisComplet) {
  return {
    id: d.id,
    corridor: d.corridor,
    transport: d.transport,
    devise: d.devise,
    numero: d.numero,
    numeroProforma: d.numero.replace(/^DEV-/, 'PF-'),
    status: d.status,
    expire: expire(d.status, d.validUntil),
    validUntil: d.validUntil,
    ...totauxDto(d),
    note: d.note,
    createdAt: d.createdAt,
    client: clientDto(d.client),
    lignes: d.lignes.map(ligneDto),
    facture: d.facture,
  };
}

export type DevisCorridorDto = ReturnType<typeof serializeDevis>;

export async function getDevis(code: CorridorCode, id: string): Promise<DevisComplet> {
  const devis = await prisma.corridorDevis.findFirst({
    where: { id, corridor: code, deletedAt: null },
    include: devisInclude,
  });
  if (!devis) throw new CorridorError('Devis introuvable.', 404);
  return devis;
}

export async function listDevis(
  code: CorridorCode,
  params: { q?: string; statut?: string; transport?: ModeTransport },
) {
  const where: Prisma.CorridorDevisWhereInput = {
    corridor: code,
    deletedAt: null,
    ...(params.transport ? { transport: params.transport } : {}),
  };
  const q = params.q?.trim();
  if (q) {
    where.OR = [
      { numero: { contains: q.replace(/^PF-/i, 'DEV-'), mode: 'insensitive' } },
      { client: { fullName: { contains: q, mode: 'insensitive' } } },
      { client: { clientCode: { contains: q, mode: 'insensitive' } } },
    ];
  }
  const now = new Date();
  if (params.statut === 'EXPIRE') {
    where.status = { in: ['BROUILLON', 'ENVOYE'] };
    where.validUntil = { lt: now };
  } else if (params.statut && ['BROUILLON', 'ENVOYE', 'ACCEPTE', 'REFUSE'].includes(params.statut)) {
    where.status = params.statut as DevisStatus;
    if (params.statut === 'BROUILLON' || params.statut === 'ENVOYE') where.validUntil = { gte: now };
  }
  const devis = await prisma.corridorDevis.findMany({
    where,
    include: devisInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return devis.map(serializeDevis);
}

function dateValidite(validUntil?: Date): Date {
  if (validUntil) return validUntil;
  const d = new Date();
  d.setDate(d.getDate() + VALIDITE_JOURS);
  d.setHours(23, 59, 59, 0);
  return d;
}

export async function createDevis(code: CorridorCode, input: DevisCorridorInput, userId: string) {
  verifierVoie(code, input.transport);
  const [profil, tarifs] = await Promise.all([getProfil(code), getTarifs(code), verifierClient(input.clientId)]);
  const { lignes, totaux, tauxTva } = chiffrer(input, tarifs, profil, input.transport);
  const devis = await prisma.$transaction(async (tx) => {
    const numero = await nextSequenceNumber(tx, `DEVIS_${code}` as SequenceType, `DEV-${code}`);
    return tx.corridorDevis.create({
      data: {
        numero,
        corridor: code,
        transport: input.transport,
        devise: profil.devise,
        clientId: input.clientId,
        validUntil: dateValidite(input.validUntil),
        tauxTva,
        ...totaux,
        note: input.note || null,
        createdById: userId,
        lignes: { create: lignesData(lignes) },
      },
      include: devisInclude,
    });
  });
  return serializeDevis(devis);
}

export async function updateDevis(code: CorridorCode, id: string, input: DevisCorridorInput) {
  const existant = await getDevis(code, id);
  if (existant.facture) throw new CorridorError('Ce devis a déjà été facturé : il ne peut plus être modifié.');
  if (!MODIFIABLE.includes(existant.status)) {
    throw new CorridorError('Ce devis a déjà reçu une réponse du client : il ne peut plus être modifié.');
  }
  const [profil, tarifs] = await Promise.all([getProfil(code), getTarifs(code), verifierClient(input.clientId)]);
  // La voie d'un devis ne change pas après sa création
  const { lignes, totaux, tauxTva } = chiffrer(input, tarifs, profil, existant.transport);
  const devis = await prisma.$transaction(async (tx) => {
    await tx.corridorDevisLigne.deleteMany({ where: { devisId: id } });
    return tx.corridorDevis.update({
      where: { id },
      data: {
        clientId: input.clientId,
        validUntil: dateValidite(input.validUntil),
        tauxTva,
        ...totaux,
        note: input.note || null,
        lignes: { create: lignesData(lignes) },
      },
      include: devisInclude,
    });
  });
  return serializeDevis(devis);
}

export async function setStatutDevis(code: CorridorCode, id: string, status: DevisStatus) {
  const devis = await getDevis(code, id);
  if (devis.facture && status !== 'ACCEPTE') {
    throw new CorridorError(`Ce devis a été facturé (${devis.facture.numero}) : il reste accepté.`);
  }
  const maj = await prisma.corridorDevis.update({ where: { id }, data: { status }, include: devisInclude });
  return serializeDevis(maj);
}

export async function deleteDevis(code: CorridorCode, id: string) {
  const devis = await getDevis(code, id);
  if (devis.status !== 'BROUILLON') {
    throw new CorridorError('Seul un brouillon peut être supprimé. Marquez plutôt le devis comme refusé.');
  }
  await prisma.corridorDevis.update({ where: { id }, data: { deletedAt: new Date() } });
}

// ─── Factures ─────────────────────────────────────────────────────────────

const factureInclude = {
  client: true,
  lignes: { orderBy: { ordre: 'asc' } },
  paiements: { orderBy: { datePaiement: 'asc' } },
  devis: { select: { id: true, numero: true } },
  modifications: { orderBy: { createdAt: 'asc' } },
  // Colis couverts (facture émise à l'arrivée d'un lot) : liens vers la fiche de chaque colis
  colis: { select: { id: true, trackingId: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.CorridorFactureInclude;

type FactureComplete = Prisma.CorridorFactureGetPayload<{ include: typeof factureInclude }>;
type PaiementEnBase = Prisma.CorridorPaiementGetPayload<object>;

function paiementDto(p: PaiementEnBase) {
  return {
    id: p.id,
    numero: p.numero,
    montant: n(p.montant),
    devise: p.devise,
    methode: p.methode,
    reference: p.reference,
    datePaiement: p.datePaiement,
    commentaire: p.commentaire,
    createdAt: p.createdAt,
  };
}

export function serializeFacture(f: FactureComplete) {
  const paye = auCentime(f.paiements.reduce((s, p) => s + n(p.montant), 0));
  return {
    id: f.id,
    corridor: f.corridor,
    transport: f.transport,
    devise: f.devise,
    numero: f.numero,
    status: f.status,
    dateEcheance: f.dateEcheance,
    ...totauxDto(f),
    paye,
    reste: f.status === 'ANNULEE' ? 0 : resteAPayer(n(f.totalTtc), paye),
    note: f.note,
    motifAnnulation: f.motifAnnulation,
    annuleeAt: f.annuleeAt,
    createdAt: f.createdAt,
    client: clientDto(f.client),
    devis: f.devis,
    lignes: f.lignes.map(ligneDto),
    paiements: f.paiements.map(paiementDto),
    colis: f.colis.map((c) => ({ id: c.id, trackingId: c.trackingId })),
    modifications: f.modifications.map((m) => ({
      id: m.id,
      motif: m.motif,
      auteur: m.auteur,
      createdAt: m.createdAt,
      avant: m.avant as unknown as EtatFacture,
      apres: m.apres as unknown as EtatFacture,
    })),
  };
}

export type FactureCorridorDto = ReturnType<typeof serializeFacture>;

export async function getFacture(code: CorridorCode, id: string): Promise<FactureComplete> {
  const facture = await prisma.corridorFacture.findFirst({ where: { id, corridor: code }, include: factureInclude });
  if (!facture) throw new CorridorError('Facture introuvable.', 404);
  return facture;
}

export async function listFactures(
  code: CorridorCode,
  params: { q?: string; statut?: string; transport?: ModeTransport },
) {
  const where: Prisma.CorridorFactureWhereInput = { corridor: code, ...facturesDeLaVoie(params.transport) };
  const q = params.q?.trim();
  if (q) {
    where.OR = [
      { numero: { contains: q, mode: 'insensitive' } },
      { client: { fullName: { contains: q, mode: 'insensitive' } } },
      { client: { clientCode: { contains: q, mode: 'insensitive' } } },
    ];
  }
  if (params.statut === 'A_ENCAISSER') where.status = { in: ['IMPAYEE', 'PARTIELLE'] };
  else if (params.statut && ['IMPAYEE', 'PARTIELLE', 'PAYEE', 'ANNULEE'].includes(params.statut)) {
    where.status = params.statut as FactureComplete['status'];
  }
  const factures = await prisma.corridorFacture.findMany({
    where,
    include: factureInclude,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return factures.map(serializeFacture);
}

// Facture créée directement, ou depuis un devis accepté : dans ce cas les prix catalogue du devis
// sont repris (le client a accepté ces prix), seules les quantités peuvent changer (poids réel).
// `lien` : facture émise à l'arrivée d'un lot (voir facturationLot.ts) — lot et colis couverts
export async function createFacture(
  code: CorridorCode,
  input: FactureCorridorInput,
  userId: string,
  lien?: { lotId: string; colisIds: string[] },
) {
  const [profil, tarifsDuJour] = await Promise.all([getProfil(code), getTarifs(code), verifierClient(input.clientId)]);

  let tarifs: TarifsCorridor = tarifsDuJour;
  // Facture issue d'un devis : même voie que le devis
  let transport = input.transport;
  if (input.devisId) {
    const devis = await getDevis(code, input.devisId);
    transport = devis.transport;
    if (devis.facture) throw new CorridorError(`Ce devis a déjà été facturé (${devis.facture.numero}).`);
    if (devis.clientId !== input.clientId) {
      throw new CorridorError('La facture doit être établie au même client que le devis.');
    }
    if (devis.status === 'REFUSE') {
      throw new CorridorError('Ce devis a été refusé par le client : il ne peut pas être facturé.');
    }
    const prixDevis = (type: string) => {
      const l = devis.lignes.find((x) => x.type === type);
      return l ? n(l.prixUnitaire) : null;
    };
    tarifs = {
      standardKg: prixDevis('AERIEN_STANDARD') ?? tarifsDuJour.standardKg,
      sensibleKg: prixDevis('AERIEN_SENSIBLE') ?? tarifsDuJour.sensibleKg,
      maritimeM3: prixDevis('MARITIME') ?? tarifsDuJour.maritimeM3,
      dedouanementM3: prixDevis('DEDOUANEMENT') ?? tarifsDuJour.dedouanementM3,
    };
  }
  verifierVoie(code, transport);

  const { lignes, totaux, tauxTva } = chiffrer(input, tarifs, profil, transport);
  const facture = await prisma.$transaction(async (tx) => {
    if (input.devisId) {
      // Verrou : deux conversions simultanées du même devis donneraient deux factures
      await tx.$queryRaw`SELECT id FROM corridor_devis WHERE id = ${input.devisId} FOR UPDATE`;
      const deja = await tx.corridorFacture.findUnique({ where: { devisId: input.devisId } });
      if (deja) throw new CorridorError(`Ce devis a déjà été facturé (${deja.numero}).`);
      await tx.corridorDevis.update({ where: { id: input.devisId }, data: { status: 'ACCEPTE' } });
    }
    const numero = await nextSequenceNumber(tx, `FACTURE_${code}` as SequenceType, `FAC-${code}`);
    const f = await tx.corridorFacture.create({
      data: {
        numero,
        corridor: code,
        transport,
        devise: profil.devise,
        clientId: input.clientId,
        devisId: input.devisId ?? null,
        dateEcheance: input.dateEcheance ?? null,
        lotId: lien?.lotId ?? null,
        tauxTva,
        ...totaux,
        note: input.note || null,
        createdById: userId,
        lignes: { create: lignesData(lignes) },
      },
      include: factureInclude,
    });
    if (lien?.colisIds.length) {
      await tx.colis.updateMany({ where: { id: { in: lien.colisIds } }, data: { corridorFactureId: f.id } });
      // Acomptes versés depuis la réception : rattachés à la facture (même numéro de reçu), qui
      // passe alors à « Partiellement payée » ou « Payée »
      const acomptes = await tx.corridorPaiement.findMany({
        where: { colisId: { in: lien.colisIds }, factureId: null, corridor: code },
        select: { id: true, montant: true },
      });
      if (acomptes.length) {
        await tx.corridorPaiement.updateMany({
          where: { id: { in: acomptes.map((a) => a.id) } },
          data: { factureId: f.id },
        });
        const verse = acomptes.reduce((t, a) => t + n(a.montant), 0);
        await tx.corridorFacture.update({ where: { id: f.id }, data: { status: statutFacture(n(f.totalTtc), verse) } });
      }
    }
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:facture_emise',
        entityType: 'CorridorFacture',
        entityId: f.id,
        metadata: { numero, corridor: code, totalTtc: totaux.totalTtc, devisId: input.devisId ?? null },
      },
    });
    return f;
  });
  return serializeFacture(facture);
}

// ─── Modification tracée d'une facture émise ──────────────────────────────

// État d'une facture conservé dans l'historique (avant / après chaque modification)
export interface EtatFacture {
  client: { id: string; nom: string; code: string };
  lignes: { libelle: string; quantite: number; unite: string; prixUnitaire: number; montant: number }[];
  remise: number;
  totalHt: number;
  montantTva: number;
  totalTtc: number;
  dateEcheance: string | null;
  note: string | null;
}

type FacturePourEtat = Prisma.CorridorFactureGetPayload<{ include: { client: true; lignes: true } }>;

function etatFacture(f: FacturePourEtat): EtatFacture {
  return {
    client: { id: f.client.id, nom: f.client.fullName, code: f.client.clientCode },
    lignes: [...f.lignes]
      .sort((a, b) => a.ordre - b.ordre)
      .map((l) => ({
        libelle: l.libelle,
        quantite: n(l.quantite),
        unite: l.unite,
        prixUnitaire: n(l.prixUnitaire),
        montant: n(l.montant),
      })),
    remise: n(f.remise),
    totalHt: n(f.totalHt),
    montantTva: n(f.montantTva),
    totalTtc: n(f.totalTtc),
    dateEcheance: f.dateEcheance ? f.dateEcheance.toISOString() : null,
    note: f.note,
  };
}

// Modification d'une facture déjà émise : même numéro, motif obligatoire, état avant et après
// conservés. Les prix catalogue restent ceux de la facture (ceux du jour pour un type de ligne
// nouveau), le taux de taxe reste celui figé à l'émission. Le nouveau total ne peut pas être
// inférieur à ce qui a déjà été encaissé ; le statut est recalculé. Les reçus émis ne changent pas.
export async function modifierFacture(code: CorridorCode, id: string, input: ModificationFactureInput, userId: string) {
  const [profil, tarifsDuJour] = await Promise.all([getProfil(code), getTarifs(code), verifierClient(input.clientId)]);
  const auteur = (await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } }))?.fullName ?? '—';

  const facture = await prisma.$transaction(async (tx) => {
    // Verrou : une modification et un encaissement simultanés ne doivent pas se croiser
    await tx.$queryRaw`SELECT id FROM corridor_factures WHERE id = ${id} FOR UPDATE`;
    const f = await tx.corridorFacture.findFirst({
      where: { id, corridor: code },
      include: { client: true, lignes: true, paiements: true },
    });
    if (!f) throw new CorridorError('Facture introuvable.', 404);
    if (f.status === 'ANNULEE') throw new CorridorError('Cette facture est annulée : elle ne peut plus être modifiée.');

    const prixFacture = (type: string) => {
      const l = f.lignes.find((x) => x.type === type);
      return l ? n(l.prixUnitaire) : null;
    };
    const tarifs: TarifsCorridor = {
      standardKg: prixFacture('AERIEN_STANDARD') ?? tarifsDuJour.standardKg,
      sensibleKg: prixFacture('AERIEN_SENSIBLE') ?? tarifsDuJour.sensibleKg,
      maritimeM3: prixFacture('MARITIME') ?? tarifsDuJour.maritimeM3,
      dedouanementM3: prixFacture('DEDOUANEMENT') ?? tarifsDuJour.dedouanementM3,
    };
    const { lignes, totaux } = chiffrer(input, tarifs, profil, f.transport, n(f.tauxTva));

    const paye = auCentime(f.paiements.reduce((s, p) => s + n(p.montant), 0));
    if (totaux.totalTtc < paye) {
      throw new CorridorError(
        `Le nouveau total (${totaux.totalTtc.toFixed(2).replace('.', ',')} ${f.devise}) est inférieur à ce qui a déjà été encaissé (${paye.toFixed(2).replace('.', ',')} ${f.devise}).`,
      );
    }

    const avant = etatFacture(f);
    await tx.corridorFactureLigne.deleteMany({ where: { factureId: id } });
    const maj = await tx.corridorFacture.update({
      where: { id },
      data: {
        clientId: input.clientId,
        dateEcheance: input.dateEcheance ?? null,
        ...totaux,
        note: input.note || null,
        status: statutFacture(totaux.totalTtc, paye),
        lignes: { create: lignesData(lignes) },
      },
      include: { client: true, lignes: true },
    });
    const apres = etatFacture(maj);
    if (JSON.stringify(avant) === JSON.stringify(apres)) {
      throw new CorridorError('Aucune modification à enregistrer : la facture est identique.');
    }
    await tx.corridorFactureModification.create({
      data: {
        factureId: id,
        motif: input.motif,
        avant: avant as unknown as Prisma.InputJsonValue,
        apres: apres as unknown as Prisma.InputJsonValue,
        userId,
        auteur,
      },
    });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:facture_modifiee',
        entityType: 'CorridorFacture',
        entityId: id,
        reason: input.motif,
        metadata: { numero: f.numero, totalAvant: avant.totalTtc, totalApres: apres.totalTtc },
      },
    });
    return tx.corridorFacture.findUniqueOrThrow({ where: { id }, include: factureInclude });
  }, TRANSACTION_OPTIONS);
  return serializeFacture(facture);
}

// Une facture émise ne se supprime pas (son numéro reste dans la suite) : elle peut être
// modifiée avec un motif (ci-dessus), ou annulée avec un motif tant qu'aucun paiement n'y est
// rattaché.
export async function annulerFacture(code: CorridorCode, id: string, motif: string, userId: string) {
  const facture = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM corridor_factures WHERE id = ${id} FOR UPDATE`;
    const f = await tx.corridorFacture.findFirst({ where: { id, corridor: code }, include: { paiements: true } });
    if (!f) throw new CorridorError('Facture introuvable.', 404);
    if (f.status === 'ANNULEE') throw new CorridorError('Cette facture est déjà annulée.');
    if (f.paiements.length > 0) {
      throw new CorridorError('Cette facture a déjà reçu un paiement : elle ne peut pas être annulée.');
    }
    // Le devis d'origine redevient facturable (le lien reste tracé dans le journal d'audit)
    await tx.corridorFacture.update({
      where: { id },
      data: { status: 'ANNULEE', motifAnnulation: motif, annuleeAt: new Date(), annuleeParId: userId, devisId: null },
    });
    // Les colis couverts redeviennent facturables (nouvelle facture à établir)
    await tx.colis.updateMany({ where: { corridorFactureId: id }, data: { corridorFactureId: null } });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:facture_annulee',
        entityType: 'CorridorFacture',
        entityId: id,
        reason: motif,
        metadata: { numero: f.numero, devisId: f.devisId },
      },
    });
    return tx.corridorFacture.findUniqueOrThrow({ where: { id }, include: factureInclude });
  });
  return serializeFacture(facture);
}

// ─── Encaissements et reçus (caisse du corridor) ──────────────────────────

export async function createPaiement(
  code: CorridorCode,
  factureId: string,
  input: PaiementCorridorInput,
  userId: string,
) {
  const paiement = await prisma.$transaction(async (tx) => {
    // Verrou : deux encaissements simultanés passeraient sinon tous deux le contrôle du reste
    await tx.$queryRaw`SELECT id FROM corridor_factures WHERE id = ${factureId} FOR UPDATE`;
    const f = await tx.corridorFacture.findFirst({
      where: { id: factureId, corridor: code },
      include: { paiements: true },
    });
    if (!f) throw new CorridorError('Facture introuvable.', 404);
    if (f.status === 'ANNULEE') {
      throw new CorridorError('Cette facture est annulée : aucun paiement ne peut y être ajouté.');
    }
    if (f.status === 'PAYEE') throw new CorridorError('Cette facture est déjà soldée.', 409);

    const paye = f.paiements.reduce((s, p) => s + n(p.montant), 0);
    const reste = resteAPayer(n(f.totalTtc), paye);
    const montant = auCentime(input.montant);
    if (montant > reste) {
      throw new CorridorError(
        `Le montant dépasse le reste à payer (${reste.toFixed(2).replace('.', ',')} ${f.devise}).`,
      );
    }

    const numero = await nextSequenceNumber(tx, `RECU_${code}` as SequenceType, `REC-${code}`);
    const p = await tx.corridorPaiement.create({
      data: {
        numero,
        factureId,
        corridor: code,
        devise: f.devise,
        montant,
        methode: input.methode,
        reference: input.reference || null,
        datePaiement: input.datePaiement ?? new Date(),
        commentaire: input.commentaire || null,
        receivedById: userId,
      },
    });
    await tx.corridorFacture.update({
      where: { id: factureId },
      data: { status: statutFacture(n(f.totalTtc), paye + montant) },
    });
    return p;
  }, TRANSACTION_OPTIONS);
  return paiementDto(paiement);
}

// ─── Règlement d'un colis : acomptes dès la réception, puis facture à l'arrivée du lot ───

// Estimation de ce que coûtera le colis (fret fixé à la réception, dédouanement d'un colis maritime,
// forfait de livraison, taxe) : plafond des acomptes tant que la facture n'est pas émise
export function estimationColis(montantEstime: number, profil: Profil, dedouanement = 0) {
  const fret = auCentime(montantEstime);
  const dedouane = auCentime(dedouanement);
  const livraison = profil.fraisLivraison === null ? 0 : auCentime(n(profil.fraisLivraison));
  const taux = n(profil.tauxTva);
  const taxe = auCentime(((fret + dedouane + livraison) * taux) / 100);
  return {
    fret,
    dedouanement: dedouane,
    livraison,
    taxe,
    tauxTaxe: taux,
    libelleTaxe: profil.libelleTaxe,
    ttc: auCentime(fret + dedouane + livraison + taxe),
  };
}

// Dédouanement d'un colis maritime : volume facturé × tarif de dédouanement du corridor (Guinée) ;
// 0 pour un colis aérien ou sans tarif de dédouanement
export async function dedouanementColis(
  code: CorridorCode,
  colis: { transport: ModeTransport; volumeFactureM3: Prisma.Decimal | null },
) {
  if (colis.transport !== 'MARITIME' || colis.volumeFactureM3 === null) return 0;
  const { dedouanementM3 } = await getTarifs(code);
  return dedouanementM3 ? auCentime(n(colis.volumeFactureM3) * dedouanementM3) : 0;
}

// Situation de paiement d'un colis du corridor : facture (si émise) ou estimation, versements, reste.
// Les colis aériens de la Guinée se règlent dans la caisse Guinée (GNF), jamais par ici ; ses colis
// maritimes (USD) si.
function refuserColisGuinee(code: CorridorCode, colis: { transport: ModeTransport }) {
  if (code === 'GN' && colis.transport !== 'MARITIME') {
    throw new CorridorError('Les colis aériens de la Guinée se règlent dans la caisse Guinée.');
  }
}

export async function getReglementColis(code: CorridorCode, colisId: string) {
  const [profil, colis] = await Promise.all([
    getProfil(code),
    prisma.colis.findFirst({
      where: { id: colisId, corridor: code, deletedAt: null },
      include: {
        client: true,
        corridorFacture: { include: { paiements: { orderBy: { datePaiement: 'asc' } } } },
        acomptesCorridor: { orderBy: { datePaiement: 'asc' } },
      },
    }),
  ]);
  if (!colis) throw new CorridorError('Colis introuvable.', 404);
  refuserColisGuinee(code, colis);
  const estimation = estimationColis(n(colis.montantEstime), profil, await dedouanementColis(code, colis));
  const f = colis.corridorFacture && colis.corridorFacture.status !== 'ANNULEE' ? colis.corridorFacture : null;
  const versements = f ? f.paiements : colis.acomptesCorridor.filter((a) => a.factureId === null);
  const paye = auCentime(versements.reduce((t, v) => t + n(v.montant), 0));
  const total = f ? n(f.totalTtc) : estimation.ttc;
  return {
    colis: { id: colis.id, trackingId: colis.trackingId, transport: colis.transport, client: clientDto(colis.client) },
    devise: profil.devise,
    estimation,
    facture: f
      ? { id: f.id, numero: f.numero, status: f.status, totalTtc: n(f.totalTtc), paye, reste: resteAPayer(total, paye) }
      : null,
    versements: versements.map((v) => ({ ...paiementDto(v), acompte: v.colisId !== null })),
    paye,
    reste: resteAPayer(total, paye),
  };
}

// Acompte sur un colis pas encore facturé (dès sa réception à Guangzhou) : reçu numéroté comme les
// autres encaissements, rattaché à la facture émise à l'arrivée du lot. Plafonné à l'estimation.
export async function createAcompte(code: CorridorCode, colisId: string, input: PaiementCorridorInput, userId: string) {
  const profil = await getProfil(code);
  const paiement = await prisma.$transaction(async (tx) => {
    // Verrou : deux acomptes simultanés passeraient sinon tous deux le contrôle du plafond
    await tx.$queryRaw`SELECT id FROM colis WHERE id = ${colisId} FOR UPDATE`;
    const colis = await tx.colis.findFirst({
      where: { id: colisId, corridor: code, deletedAt: null },
      include: { corridorFacture: { select: { numero: true, status: true } }, acomptesCorridor: true },
    });
    if (!colis) throw new CorridorError('Colis introuvable.', 404);
    refuserColisGuinee(code, colis);
    if (colis.corridorFacture && colis.corridorFacture.status !== 'ANNULEE') {
      throw new CorridorError(
        `Ce colis est déjà facturé (${colis.corridorFacture.numero}) : encaissez le paiement sur la facture.`,
        409,
      );
    }
    const estimation = estimationColis(n(colis.montantEstime), profil, await dedouanementColis(code, colis));
    const deja = colis.acomptesCorridor.filter((a) => a.factureId === null).reduce((t, a) => t + n(a.montant), 0);
    const reste = resteAPayer(estimation.ttc, deja);
    const montant = auCentime(input.montant);
    if (reste <= 0) throw new CorridorError('Ce colis est déjà entièrement réglé par acompte.', 409);
    if (montant > reste) {
      throw new CorridorError(
        `Le montant dépasse ce qui reste à payer sur ce colis (${reste.toFixed(2).replace('.', ',')} ${profil.devise}).`,
      );
    }
    const numero = await nextSequenceNumber(tx, `RECU_${code}` as SequenceType, `REC-${code}`);
    const p = await tx.corridorPaiement.create({
      data: {
        numero,
        factureId: null,
        colisId,
        corridor: code,
        devise: profil.devise,
        montant,
        methode: input.methode,
        reference: input.reference || null,
        datePaiement: input.datePaiement ?? new Date(),
        commentaire: input.commentaire || null,
        receivedById: userId,
      },
    });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:acompte',
        entityType: 'Colis',
        entityId: colisId,
        metadata: { numero, montant, trackingId: colis.trackingId },
      },
    });
    return p;
  }, TRANSACTION_OPTIONS);
  return paiementDto(paiement);
}

const paiementInclude = {
  facture: { include: { client: true, paiements: { orderBy: { datePaiement: 'asc' } } } },
  colis: { include: { client: true } },
} satisfies Prisma.CorridorPaiementInclude;

export async function getPaiement(code: CorridorCode, id: string) {
  const paiement = await prisma.corridorPaiement.findFirst({ where: { id, corridor: code }, include: paiementInclude });
  if (!paiement) throw new CorridorError('Paiement introuvable.', 404);
  const agent = paiement.receivedById ? await prisma.user.findUnique({ where: { id: paiement.receivedById } }) : null;
  return { paiement, agent };
}

export type PaiementPourRecu = Awaited<ReturnType<typeof getPaiement>>;

// Ce qui restait dû juste après ce paiement (reçu) : paiements antérieurs ou égaux inclus ; null pour
// un acompte pas encore rattaché à une facture
export function resteApres(p: PaiementPourRecu['paiement']): number | null {
  if (!p.facture) return null;
  const total = n(p.facture.totalTtc);
  const avant = p.facture.paiements
    .filter(
      (x) =>
        x.datePaiement < p.datePaiement ||
        (x.datePaiement.getTime() === p.datePaiement.getTime() && x.numero <= p.numero),
    )
    .reduce((s, x) => s + n(x.montant), 0);
  return resteAPayer(total, avant);
}

// Client d'un encaissement : celui de la facture, ou celui du colis pour un acompte
function clientDuPaiement(p: { facture: { client: ClientEnBase } | null; colis: { client: ClientEnBase } | null }) {
  return (p.facture?.client ?? p.colis?.client)!;
}

// Journal des encaissements du corridor : liste et totaux par moyen de paiement
export async function getJournal(code: CorridorCode, params: { du?: Date; au?: Date; transport?: ModeTransport }) {
  const where: Prisma.CorridorPaiementWhereInput = { corridor: code, ...paiementsDeLaVoie(params.transport) };
  if (params.du || params.au) where.datePaiement = { gte: params.du, lte: params.au };
  const paiements = await prisma.corridorPaiement.findMany({
    where,
    include: { facture: { include: { client: true } }, colis: { include: { client: true } } },
    orderBy: { datePaiement: 'desc' },
    take: 500,
  });
  const parMethode: Record<string, number> = {};
  for (const p of paiements) parMethode[p.methode] = auCentime((parMethode[p.methode] ?? 0) + n(p.montant));
  return {
    total: auCentime(paiements.reduce((s, p) => s + n(p.montant), 0)),
    parMethode,
    paiements: paiements.map((p) => ({
      ...paiementDto(p),
      facture: p.facture ? { id: p.facture.id, numero: p.facture.numero } : null,
      // Acompte versé avant la facture : colis concerné
      colis: p.colis ? { id: p.colis.id, trackingId: p.colis.trackingId } : null,
      client: clientDto(clientDuPaiement(p)),
    })),
  };
}

// Encours du corridor : ce que chaque client doit encore, dans la devise du corridor
export async function getEncours(code: CorridorCode, transport?: ModeTransport) {
  const factures = await prisma.corridorFacture.findMany({
    where: { corridor: code, status: { in: ['IMPAYEE', 'PARTIELLE'] }, ...facturesDeLaVoie(transport) },
    include: { client: true, paiements: true },
  });
  const parClient = new Map<string, { client: ReturnType<typeof clientDto>; factures: number; reste: number }>();
  for (const f of factures) {
    const reste = resteAPayer(
      n(f.totalTtc),
      f.paiements.reduce((s, p) => s + n(p.montant), 0),
    );
    const e = parClient.get(f.clientId) ?? { client: clientDto(f.client), factures: 0, reste: 0 };
    e.factures += 1;
    e.reste = auCentime(e.reste + reste);
    parClient.set(f.clientId, e);
  }
  const clients = [...parClient.values()].sort((a, b) => b.reste - a.reste);
  return { total: auCentime(clients.reduce((s, c) => s + c.reste, 0)), clients };
}

// ─── Clients du corridor (fichier client commun à tous les corridors) ──────

// Clients avec leur situation dans CE corridor (facturé, payé, reste), ceux qui ont une activité
// dans le corridor en premier. La création réutilise le fichier client commun (code DSL-…).
export async function listClientsCorridor(code: CorridorCode, q?: string) {
  const recherche = q?.trim();
  const clients = await prisma.client.findMany({
    where: {
      deletedAt: null,
      ...(recherche
        ? {
            OR: [
              { fullName: { contains: recherche, mode: 'insensitive' } },
              { clientCode: { contains: recherche, mode: 'insensitive' } },
              { phoneWhatsapp: { contains: recherche } },
              { phoneCn: { contains: recherche } },
              { phoneGn: { contains: recherche } },
            ],
          }
        : {}),
    },
    include: {
      corridorFactures: { where: { corridor: code, status: { not: 'ANNULEE' } }, include: { paiements: true } },
      _count: { select: { corridorDevis: { where: { corridor: code, deletedAt: null } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  return clients
    .map((c) => {
      const facture = auCentime(c.corridorFactures.reduce((s, f) => s + n(f.totalTtc), 0));
      const paye = auCentime(
        c.corridorFactures.reduce((s, f) => s + f.paiements.reduce((t, p) => t + n(p.montant), 0), 0),
      );
      return {
        ...clientDto(c),
        telephoneChine: c.phoneCn,
        devis: c._count.corridorDevis,
        factures: c.corridorFactures.length,
        facture,
        paye,
        reste: resteAPayer(facture, paye),
        createdAt: c.createdAt,
      };
    })
    .sort((a, b) => b.factures + b.devis - (a.factures + a.devis) || b.reste - a.reste);
}

// ─── Bilan financier du corridor (page d'accueil de l'espace) ──────────────

const MOIS_BILAN = 6;

// Mois « AAAA-MM » d'une date dans le fuseau du corridor (Paris, New York, Toronto)
function cleMois(d: Date, fuseau: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit' }).formatToParts(
    d,
  );
  return `${parts.find((p) => p.type === 'year')!.value}-${parts.find((p) => p.type === 'month')!.value}`;
}

// Période [du, au] (incluse) ; sans dates : depuis le début de l'activité
export async function getBilan(code: CorridorCode, params: { du?: Date; au?: Date; transport?: ModeTransport }) {
  const profil = await getProfil(code);
  const periode = params.du || params.au ? { gte: params.du, lte: params.au } : undefined;
  const voieFactures = facturesDeLaVoie(params.transport);
  const voiePaiements = paiementsDeLaVoie(params.transport);
  const voieDevis = params.transport ? { transport: params.transport } : {};

  const [factures, paiements, devis, encours, recentes, recus] = await Promise.all([
    prisma.corridorFacture.findMany({
      where: { corridor: code, ...voieFactures, ...(periode ? { createdAt: periode } : {}) },
      select: { status: true, totalHt: true, montantTva: true, totalTtc: true },
    }),
    prisma.corridorPaiement.findMany({
      where: { corridor: code, ...voiePaiements, ...(periode ? { datePaiement: periode } : {}) },
      select: { montant: true, methode: true },
    }),
    prisma.corridorDevis.findMany({
      where: { corridor: code, deletedAt: null, ...voieDevis, ...(periode ? { createdAt: periode } : {}) },
      select: { status: true, validUntil: true, totalTtc: true, facture: { select: { id: true } } },
    }),
    getEncours(code, params.transport),
    prisma.corridorFacture.findMany({
      where: { corridor: code, ...voieFactures },
      include: { client: true, paiements: true },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.corridorPaiement.findMany({
      where: { corridor: code, ...voiePaiements },
      include: { facture: { include: { client: true } }, colis: { include: { client: true } } },
      orderBy: { datePaiement: 'desc' },
      take: 5,
    }),
  ]);

  const emises = factures.filter((f) => f.status !== 'ANNULEE');
  const parMethode: Record<string, number> = {};
  for (const p of paiements) parMethode[p.methode] = auCentime((parMethode[p.methode] ?? 0) + n(p.montant));
  const enAttente = devis.filter(
    (d) => !d.facture && (d.status === 'BROUILLON' || d.status === 'ENVOYE') && !expire(d.status, d.validUntil),
  );
  const acceptes = devis.filter((d) => d.status === 'ACCEPTE' || d.facture);

  // Évolution sur les 6 derniers mois (indépendante de la période choisie)
  const debut = new Date();
  debut.setUTCMonth(debut.getUTCMonth() - (MOIS_BILAN - 1), 1);
  debut.setUTCHours(0, 0, 0, 0);
  const [facturesMois, paiementsMois] = await Promise.all([
    prisma.corridorFacture.findMany({
      where: { corridor: code, ...voieFactures, status: { not: 'ANNULEE' }, createdAt: { gte: debut } },
      select: { createdAt: true, totalTtc: true },
    }),
    prisma.corridorPaiement.findMany({
      where: { corridor: code, ...voiePaiements, datePaiement: { gte: debut } },
      select: { datePaiement: true, montant: true },
    }),
  ]);
  const mois: { mois: string; facture: number; encaisse: number }[] = [];
  for (let i = 0; i < MOIS_BILAN; i++) {
    const d = new Date(debut);
    d.setUTCMonth(debut.getUTCMonth() + i, 15);
    mois.push({ mois: cleMois(d, profil.fuseau), facture: 0, encaisse: 0 });
  }
  const parMois = new Map(mois.map((m) => [m.mois, m]));
  for (const f of facturesMois) {
    const m = parMois.get(cleMois(f.createdAt, profil.fuseau));
    if (m) m.facture = auCentime(m.facture + n(f.totalTtc));
  }
  for (const p of paiementsMois) {
    const m = parMois.get(cleMois(p.datePaiement, profil.fuseau));
    if (m) m.encaisse = auCentime(m.encaisse + n(p.montant));
  }

  return {
    devise: profil.devise,
    libelleTaxe: profil.libelleTaxe,
    periode: { du: params.du ?? null, au: params.au ?? null },
    facture: {
      nombre: emises.length,
      totalTtc: auCentime(emises.reduce((s, f) => s + n(f.totalTtc), 0)),
      totalHt: auCentime(emises.reduce((s, f) => s + n(f.totalHt), 0)),
      taxes: auCentime(emises.reduce((s, f) => s + n(f.montantTva), 0)),
      annulees: factures.length - emises.length,
      payees: emises.filter((f) => f.status === 'PAYEE').length,
    },
    encaisse: {
      total: auCentime(paiements.reduce((s, p) => s + n(p.montant), 0)),
      nombre: paiements.length,
      parMethode,
    },
    // Toujours à date (toutes périodes confondues) : ce que les clients doivent aujourd'hui
    aEncaisser: { total: encours.total, clients: encours.clients.length, top: encours.clients.slice(0, 5) },
    devis: {
      nombre: devis.length,
      enAttente: enAttente.length,
      montantEnAttente: auCentime(enAttente.reduce((s, d) => s + n(d.totalTtc), 0)),
      acceptes: acceptes.length,
      tauxTransformation: devis.length ? Math.round((acceptes.length / devis.length) * 100) : null,
    },
    mois,
    dernieresFactures: recentes.map((f) => ({
      id: f.id,
      numero: f.numero,
      status: f.status,
      totalTtc: n(f.totalTtc),
      reste:
        f.status === 'ANNULEE'
          ? 0
          : resteAPayer(
              n(f.totalTtc),
              f.paiements.reduce((s, p) => s + n(p.montant), 0),
            ),
      client: f.client.fullName,
      createdAt: f.createdAt,
    })),
    derniersRecus: recus.map((p) => ({
      id: p.id,
      numero: p.numero,
      montant: n(p.montant),
      methode: p.methode,
      client: clientDuPaiement(p).fullName,
      datePaiement: p.datePaiement,
    })),
  };
}
