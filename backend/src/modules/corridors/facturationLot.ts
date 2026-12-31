import type { Client, Colis, ColisStatus, CorridorCode, ModeTransport, Prisma } from '@prisma/client';
import { AppError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { formatDevise } from '@/lib/pdf/brand';
import { sendArriveeCorridor, sendArriveeCorridorRegle, sendRelanceCorridor } from '@/lib/whatsapp/notifications';
import { getClientLink } from '@/modules/documents/documents.service';
import type { PaiementCorridorInput } from './corridors.schema';
import { resteAPayer } from './corridors.calcul';
import { CorridorError, createAcompte, createFacture, estimationColis, getProfil } from './corridors.service';

// Facturation des colis réglés par les documents du corridor (Europe, États-Unis, Canada, et voie
// maritime, Guinée comprise). Un colis payé a TOUJOURS sa facture, sinon il ne pourrait pas sortir :
//  - à l'arrivée du lot ou du conteneur : une facture par client pour ses colis du lot ;
//  - dès qu'un colis est entièrement réglé par acomptes : sa propre facture, soldée tout de suite. Il
//    sort alors sans attendre le paiement des autres colis du client ;
//  - quand un colis est passé « disponible » à la main, ou reçoit un acompte après son arrivée (ex.
//    colis ajouté à un conteneur déjà arrivé).
// Une ligne de fret par colis (prix fixé à la réception ; en maritime, dédouanement
// inclus), le forfait de livraison à domicile, la taxe du corridor.
// Idempotent : seuls les colis sans facture sont facturés.

// Colis arrivés à l'entrepôt de destination (ou déjà sortis)
const STATUTS_ARRIVES: ColisStatus[] = ['DISPONIBLE_ENTREPOT', 'EN_LIVRAISON', 'LIVRE'];

const avecAcomptes = {
  client: true,
  acomptesCorridor: { where: { factureId: null }, select: { montant: true, receivedById: true } },
} satisfies Prisma.ColisInclude;
type ColisAFacturer = Prisma.ColisGetPayload<{ include: typeof avecAcomptes }>;

// Colis réglé par les documents du corridor : tous, sauf l'aérien de la Guinée (facture GNF du colis)
export function factureParCorridor(colis: { corridor: CorridorCode; transport: ModeTransport }) {
  return colis.corridor !== 'GN' || colis.transport === 'MARITIME';
}

const nomDestination = (profil: { nom: string }) => profil.nom.replace(/^Chine\s*-\s*/, '');

type ColisDeLigne = Pick<
  Colis,
  'transport' | 'trackingId' | 'volumeFactureM3' | 'nombrePieces' | 'description' | 'poidsReelKg' | 'montantEstime'
>;

// Lignes de ces colis (même corridor, même voie) : celles de la facture, et de la proforma qui l'annonce
export function lignesDesColis(liste: ColisDeLigne[], profil: { nom: string; fraisLivraison: unknown }) {
  const maritime = liste[0].transport === 'MARITIME';
  const destination = nomDestination(profil);
  const forfait = profil.fraisLivraison === null ? 0 : Number(profil.fraisLivraison);

  const lignes = liste.map((c) => ({
    type: 'LIBRE' as const,
    quantite: 1,
    unite: 'colis',
    libelle: (maritime
      ? `Fret maritime Chine → ${destination}, dédouanement inclus · ${c.trackingId} · ${volume(c.volumeFactureM3)} m³${c.nombrePieces > 1 ? ` · ${c.nombrePieces} pièces` : ''} · ${c.description}`
      : `Fret Chine → ${destination} · ${c.trackingId} · ${Number(c.poidsReelKg)} kg · ${c.description}`
    ).slice(0, 200),
    prixUnitaire: Number(c.montantEstime),
  }));
  if (forfait > 0) {
    lignes.push({
      type: 'LIBRE',
      quantite: liste.length,
      unite: 'colis',
      libelle: 'Livraison à domicile',
      prixUnitaire: forfait,
    });
  }
  return lignes;
}

// Facture d'un client pour ces colis (même corridor, même voie)
async function emettre(liste: ColisAFacturer[], lot: { id: string; lotNumber: string } | null, userId: string) {
  const { corridor, transport, clientId } = liste[0];
  const maritime = transport === 'MARITIME';
  const lignes = lignesDesColis(liste, await getProfil(corridor));
  return createFacture(
    corridor,
    // La facture appartient à la section de la voie des colis (Aérien ou Maritime)
    {
      clientId,
      lignes,
      remise: 0,
      note: lot ? `${maritime ? 'Conteneur' : 'Lot'} ${lot.lotNumber}` : undefined,
      transport,
    },
    userId,
    { lotId: lot?.id ?? null, colisIds: liste.map((c) => c.id) },
  );
}

const verse = (c: ColisAFacturer) => c.acomptesCorridor.reduce((t, a) => t + Number(a.montant), 0);

async function entierementRegle(c: ColisAFacturer) {
  if (c.acomptesCorridor.length === 0) return false;
  const profil = await getProfil(c.corridor);
  const { ttc } = estimationColis(Number(c.montantEstime), profil);
  return resteAPayer(ttc, verse(c)) <= 0;
}

// Arrivée d'un lot ou d'un conteneur. `arrivants` : colis qui viennent d'arriver (ceux déjà facturés
// et payés d'avance reçoivent aussi leur message d'arrivée). Renvoie les factures émises et les
// erreurs : une facture impossible n'empêche pas les autres, mais elle est signalée à l'équipe.
export async function facturerArriveeLot(lotId: string, arrivants: string[], userId: string) {
  const lot = await prisma.lot.findUniqueOrThrow({
    where: { id: lotId },
    select: { id: true, lotNumber: true, corridor: true },
  });
  const destination = nomDestination(await getProfil(lot.corridor));
  const [colis, dejaRegles] = await Promise.all([
    prisma.colis.findMany({
      where: { lotId, deletedAt: null, corridorFactureId: null },
      include: avecAcomptes,
      orderBy: { createdAt: 'asc' },
    }),
    prisma.colis.findMany({
      where: { id: { in: arrivants }, deletedAt: null, corridorFacture: { status: 'PAYEE' } },
      include: { client: true, corridorFacture: { select: { id: true, numero: true } } },
    }),
  ]);

  // Un colis entièrement réglé a sa propre facture ; les autres sont regroupés par client
  const groupes = new Map<string, ColisAFacturer[]>();
  for (const c of colis) {
    const cle = (await entierementRegle(c)) ? c.id : c.clientId;
    groupes.set(cle, [...(groupes.get(cle) ?? []), c]);
  }

  const emises: { numero: string; clientId: string }[] = [];
  const erreurs: string[] = [];
  for (const groupe of groupes.values()) {
    // Colis payé (donc facturé) pendant l'arrivée du lot : retiré du groupe
    const restants = await prisma.colis.findMany({
      where: { id: { in: groupe.map((c) => c.id) }, corridorFactureId: null },
      select: { id: true },
    });
    const liste = groupe.filter((c) => restants.some((r) => r.id === c.id));
    if (liste.length === 0) continue;
    const suivis = liste.map((c) => c.trackingId);
    try {
      const facture = await emettre(liste, lot, userId);
      emises.push({ numero: facture.numero, clientId: facture.client.id });
      const total = formatDevise(Number(facture.totalTtc), facture.devise);
      prevenir(liste[0].client, facture, (phone, url) =>
        facture.status === 'PAYEE'
          ? sendArriveeCorridorRegle(facture.client.id, phone, destination, suivis, facture.numero, url)
          : sendArriveeCorridor(facture.client.id, phone, destination, suivis, facture.numero, total, url),
      );
    } catch (err) {
      const sansFacture = await prisma.colis.count({
        where: { id: { in: liste.map((c) => c.id) }, corridorFactureId: null },
      });
      if (sansFacture === 0) continue; // facturés entre-temps par un paiement simultané
      console.error('Échec facturation à l’arrivée', lot.lotNumber, suivis, err);
      erreurs.push(`${suivis.join(', ')} : ${err instanceof AppError ? err.message : 'erreur inattendue'}`);
    }
  }
  for (const c of dejaRegles) {
    const f = c.corridorFacture!;
    prevenir(c.client, f, (phone, url) =>
      sendArriveeCorridorRegle(c.client.id, phone, destination, [c.trackingId], f.numero, url),
    );
  }
  return { emises, erreurs };
}

// Message WhatsApp avec le lien de la facture, sans bloquer la suite
function prevenir(client: Client, facture: { id: string }, envoyer: (phone: string, url: string) => Promise<unknown>) {
  const phone = client.phoneWhatsapp || client.phoneGn;
  if (!phone) return;
  getClientLink('cfacture', facture.id)
    .then(({ url }) => envoyer(phone, url))
    .catch((err) => console.error('Échec message WhatsApp d’arrivée (corridor) :', err));
}

// Facture d'un seul colis, s'il n'en a pas encore : passé « disponible » à la main
export async function facturerColis(colisId: string, userId: string) {
  const c = await prisma.colis.findFirst({
    where: { id: colisId, deletedAt: null, corridorFactureId: null },
    include: { ...avecAcomptes, lot: { select: { id: true, lotNumber: true } } },
  });
  return c && factureParCorridor(c) ? emettre([c], c.lot, userId) : null;
}

// Même facture, seulement si elle est due : colis entièrement réglé, ou arrivé avec un acompte
async function facturerSiDue(colisId: string, userId?: string) {
  const c = await prisma.colis.findFirst({
    where: { id: colisId, deletedAt: null, corridorFactureId: null },
    include: avecAcomptes,
  });
  if (!c || !factureParCorridor(c) || c.acomptesCorridor.length === 0) return null;
  if (!STATUTS_ARRIVES.includes(c.status) && !(await entierementRegle(c))) return null;
  // Rattrapage : facture au nom de la personne qui a encaissé
  const auteur = userId ?? c.acomptesCorridor.find((a) => a.receivedById)?.receivedById;
  return auteur ? facturerColis(colisId, auteur) : null;
}

// Acompte sur un colis, puis sa facture si elle est due. L'argent est déjà enregistré : si la facture
// échoue, l'encaissement reste acquis et le rattrapage ci-dessous la réessaiera.
export async function encaisserAcompte(
  corridor: CorridorCode,
  colisId: string,
  input: PaiementCorridorInput,
  userId: string,
) {
  const recu = await createAcompte(corridor, colisId, input, userId);
  await facturerSiDue(colisId, userId).catch((err) => console.error('Échec facture après acompte', colisId, err));
  return recu;
}

// Rattrapage (démarrage du serveur, puis chaque heure) : colis payés restés sans facture, donc bloqués
// à la sortie. Sans message au client.
export async function regulariserColisPayes() {
  const colis = await prisma.colis.findMany({
    where: { deletedAt: null, corridorFactureId: null, acomptesCorridor: { some: { factureId: null } } },
    select: { id: true, trackingId: true },
  });
  for (const c of colis) {
    try {
      const f = await facturerSiDue(c.id);
      if (f) console.log(`Facture ${f.numero} créée pour ${c.trackingId} (colis payé resté sans facture)`);
    } catch (err) {
      console.error('Échec régularisation', c.trackingId, err);
    }
  }
}

const volume = (v: unknown) => Number(v ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 3 });

// Relance WhatsApp d'une facture impayée (bouton de l'Admin ou de l'agent du corridor) : reste à
// payer et lien de la facture ; tracée dans le journal
export async function relancerFacture(corridor: CorridorCode, factureId: string, userId: string) {
  const facture = await prisma.corridorFacture.findFirst({
    where: { id: factureId, corridor },
    include: { client: true, paiements: { select: { montant: true } } },
  });
  if (!facture) throw new CorridorError('Facture introuvable.', 404);
  if (facture.status !== 'IMPAYEE' && facture.status !== 'PARTIELLE') {
    throw new CorridorError('Seule une facture impayée ou partiellement payée peut être relancée.');
  }
  const phone = facture.client.phoneWhatsapp || facture.client.phoneGn;
  if (!phone) throw new CorridorError('Ce client n’a pas de numéro WhatsApp : relance impossible.');
  const paye = facture.paiements.reduce((s, p) => s + Number(p.montant), 0);
  const reste = resteAPayer(Number(facture.totalTtc), paye);
  const { url } = await getClientLink('cfacture', facture.id);
  await sendRelanceCorridor(facture.client.id, phone, facture.numero, formatDevise(reste, facture.devise), url);
  await prisma.auditLog.create({
    data: {
      userId,
      corridor,
      action: 'corridor:relance',
      entityType: 'CorridorFacture',
      entityId: facture.id,
      metadata: { numero: facture.numero, reste },
    },
  });
  return { ok: true, reste };
}
