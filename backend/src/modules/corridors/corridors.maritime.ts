import { tr } from '@/lib/langue';
import { CategorieDepenseMaritime, CorridorCode, Currency, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCurrentRateToGnf } from '@/lib/exchangeRate';
import { auCentime } from './corridors.calcul';
import { CorridorError, getProfil } from './corridors.service';
import { DepenseMaritimeInput } from './corridors.schema';

// Dépenses et rentabilité de la voie maritime d'un corridor, par période (aucun conteneur suivi) :
// facturé maritime hors taxes, encaissé, dépenses par catégorie, marge. Montants dans la devise des
// documents du corridor (Guinée : USD ; une dépense payée en GNF est convertie au taux du jour).

const n = (v: Prisma.Decimal | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));

export const CATEGORIES_DEPENSE_MARITIME: Record<CategorieDepenseMaritime, string> = {
  FRET_MARITIME: 'Fret maritime (transitaire, conteneur)',
  DEDOUANEMENT: 'Dédouanement',
  TRANSPORT_PORT: 'Transport depuis le port',
  MANUTENTION: 'Manutention',
  STOCKAGE: 'Stockage',
  DOCUMENTATION: 'Documentation',
  DIVERS: 'Divers',
};

type Periode = { du?: Date; au?: Date };
const filtrePeriode = ({ du, au }: Periode) => (du || au ? { gte: du, lte: au } : undefined);

function depenseDto(d: Prisma.CorridorDepenseMaritimeGetPayload<object>) {
  return {
    id: d.id,
    categorie: d.categorie,
    libelle: d.libelle,
    montant: n(d.montant),
    devise: d.devise,
    montantSaisi: d.montantSaisi === null ? null : n(d.montantSaisi),
    deviseSaisie: d.deviseSaisie,
    dateDepense: d.dateDepense,
    beneficiaire: d.beneficiaire,
    referenceRecu: d.referenceRecu,
    createdAt: d.createdAt,
  };
}

export async function listDepensesMaritimes(code: CorridorCode, periode: Periode) {
  const dates = filtrePeriode(periode);
  const where = { corridor: code, deletedAt: null, ...(dates ? { dateDepense: dates } : {}) };
  // La liste s'arrête à 500 lignes ; le total, lui, compte toutes les dépenses
  const [depenses, somme] = await Promise.all([
    prisma.corridorDepenseMaritime.findMany({ where, orderBy: { dateDepense: 'desc' }, take: 500 }),
    prisma.corridorDepenseMaritime.aggregate({ where, _sum: { montant: true } }),
  ]);
  return {
    total: auCentime(n(somme._sum.montant)),
    depenses: depenses.map(depenseDto),
  };
}

export async function createDepenseMaritime(code: CorridorCode, input: DepenseMaritimeInput, userId: string) {
  const profil = await getProfil(code);
  // Guinée : une dépense payée en GNF (dédouanement à Conakry…) est convertie dans la devise des
  // documents au taux du jour ; le montant saisi reste visible
  let montant = auCentime(input.montant);
  let saisie: { montantSaisi: number; deviseSaisie: string } | null = null;
  if (input.enGnf) {
    if (code !== 'GN') throw new CorridorError('La saisie en GNF est réservée à la Guinée.');
    const taux = await getCurrentRateToGnf(profil.devise as Currency).catch(() => null);
    if (!taux) {
      throw new CorridorError(`Aucun taux ${profil.devise} → GNF n’est saisi : renseignez-le dans « Taux de change ».`);
    }
    saisie = { montantSaisi: auCentime(input.montant), deviseSaisie: 'GNF' };
    montant = auCentime(input.montant / taux);
  }
  const depense = await prisma.$transaction(async (tx) => {
    const d = await tx.corridorDepenseMaritime.create({
      data: {
        corridor: code,
        categorie: input.categorie,
        libelle: input.libelle,
        montant,
        devise: profil.devise,
        montantSaisi: saisie?.montantSaisi ?? null,
        deviseSaisie: saisie?.deviseSaisie ?? null,
        dateDepense: input.dateDepense,
        beneficiaire: input.beneficiaire || null,
        referenceRecu: input.referenceRecu || null,
        createdById: userId,
      },
    });
    await tx.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:depense_maritime',
        entityType: 'CorridorDepenseMaritime',
        entityId: d.id,
        metadata: { categorie: input.categorie, montant, devise: profil.devise, ...(saisie ?? {}) },
      },
    });
    return d;
  });
  return depenseDto(depense);
}

// Suppression (Admin) : la dépense disparaît des totaux, la trace reste dans le journal d'audit
export async function deleteDepenseMaritime(code: CorridorCode, id: string, userId: string) {
  const d = await prisma.corridorDepenseMaritime.findFirst({ where: { id, corridor: code, deletedAt: null } });
  if (!d) throw new CorridorError('Dépense introuvable.', 404);
  await prisma.$transaction([
    prisma.corridorDepenseMaritime.update({ where: { id }, data: { deletedAt: new Date() } }),
    prisma.auditLog.create({
      data: {
        userId,
        corridor: code,
        action: 'corridor:depense_maritime_supprimee',
        entityType: 'CorridorDepenseMaritime',
        entityId: id,
        metadata: { categorie: d.categorie, montant: n(d.montant), libelle: d.libelle },
      },
    }),
  ]);
}

// Rentabilité maritime sur la période : le facturé hors taxes (la taxe n'est pas un revenu) moins
// les dépenses ; la trésorerie (encaissé moins dépenses) ; le volume facturé et le coût par m³
export async function getRentabiliteMaritime(code: CorridorCode, periode: Periode) {
  const profil = await getProfil(code);
  const dates = filtrePeriode(periode);
  const [factures, paiements, depenses] = await Promise.all([
    prisma.corridorFacture.findMany({
      where: {
        corridor: code,
        transport: 'MARITIME',
        status: { not: 'ANNULEE' },
        ...(dates ? { createdAt: dates } : {}),
      },
      select: {
        totalHt: true,
        lignes: { select: { type: true, quantite: true, montant: true } },
        // Factures émises à l'arrivée d'un conteneur : une ligne libre par colis, le volume est sur le colis
        colis: { select: { volumeFactureM3: true, montantEstime: true } },
      },
    }),
    prisma.corridorPaiement.findMany({
      where: {
        corridor: code,
        // Acomptes versés avant la facture compris (voie de leur colis), comme les reçus et le bilan
        OR: [{ facture: { transport: 'MARITIME' } }, { factureId: null, colis: { transport: 'MARITIME' } }],
        ...(dates ? { datePaiement: dates } : {}),
      },
      select: { montant: true },
    }),
    prisma.corridorDepenseMaritime.findMany({
      where: { corridor: code, deletedAt: null, ...(dates ? { dateDepense: dates } : {}) },
      select: { categorie: true, montant: true },
    }),
  ]);

  const factureHt = auCentime(factures.reduce((s, f) => s + n(f.totalHt), 0));
  const encaisse = auCentime(paiements.reduce((s, p) => s + n(p.montant), 0));
  const totalDepenses = auCentime(depenses.reduce((s, d) => s + n(d.montant), 0));
  const lignesFret = factures.flatMap((f) => f.lignes.filter((l) => l.type === 'MARITIME'));
  const colisFactures = factures.flatMap((f) => f.colis);
  const volumeM3 =
    Math.round(
      (lignesFret.reduce((s, l) => s + n(l.quantite), 0) +
        colisFactures.reduce((s, c) => s + n(c.volumeFactureM3), 0)) *
        1000,
    ) / 1000;
  const fret =
    lignesFret.reduce((s, l) => s + n(l.montant), 0) + colisFactures.reduce((s, c) => s + n(c.montantEstime), 0);
  const parCategorie = (Object.keys(CATEGORIES_DEPENSE_MARITIME) as CategorieDepenseMaritime[])
    .map((categorie) => ({
      categorie,
      libelle: tr(CATEGORIES_DEPENSE_MARITIME[categorie]),
      montant: auCentime(depenses.filter((d) => d.categorie === categorie).reduce((s, d) => s + n(d.montant), 0)),
    }))
    .filter((c) => c.montant > 0)
    .sort((a, b) => b.montant - a.montant);
  const marge = auCentime(factureHt - totalDepenses);

  return {
    devise: profil.devise,
    periode: { du: periode.du ?? null, au: periode.au ?? null },
    factures: factures.length,
    factureHt,
    encaisse,
    depenses: totalDepenses,
    parCategorie,
    marge,
    tauxMarge: factureHt > 0 ? Math.round((marge / factureHt) * 1000) / 10 : null,
    tresorerie: auCentime(encaisse - totalDepenses),
    volumeM3,
    prixMoyenM3: volumeM3 > 0 ? auCentime(fret / volumeM3) : null,
    coutM3: volumeM3 > 0 ? auCentime(totalDepenses / volumeM3) : null,
  };
}
