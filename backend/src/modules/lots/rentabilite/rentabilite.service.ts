import { prisma } from '@/lib/prisma';
import type { CorridorCode } from '@prisma/client';
import { getProfil } from '@/modules/corridors/corridors.service';
import { getSousTotauxParCategorie } from '../depenses/depenseLot.service';
import { partDeFacture } from '@/modules/colis/colis.presenter';
import { AppError } from '@/lib/errors';

export class RentabiliteError extends AppError {}

// Compte de résultat d'un lot pris indépendamment (règle structurante du module Agent Guinée :
// chaque lot est une unité économique autonome). Tous les montants sont convertis en GNF.
export async function getRentabiliteLot(lotId: string) {
  const lot = await prisma.lot.findFirst({ where: { id: lotId, deletedAt: null } });
  if (!lot) throw new RentabiliteError('Lot introuvable.', 404);
  // Conteneur de la Guinée : facturé en USD par les documents du corridor, comme les autres destinations
  if (lot.corridor !== 'GN' || lot.transport === 'MARITIME')
    return rentabiliteCorridor(lot.id, lot.lotNumber, lot.corridor);

  const colisDuLot = await prisma.colis.findMany({
    where: { lotId, deletedAt: null },
    include: {
      facture: {
        include: {
          paiements: { where: { deletedAt: null } },
          colis: { where: { deletedAt: null }, select: { id: true, montantEstime: true } },
        },
      },
    },
  });

  // CA facturé = somme des montants de facture (déjà en GNF si devise GNF, sinon convertis
  // au taux du premier paiement figé — cohérent avec computePaiementColis du presenter).
  let caFactureGnf = 0;
  let encaissementsGnf = 0;
  for (const c of colisDuLot) {
    if (!c.facture) continue;
    const referenceTaux = c.facture.paiements[0] ? Number(c.facture.paiements[0].tauxVersGnf) : 1;
    // Facture qui couvre plusieurs colis : chacun compte pour sa part, sinon elle serait comptée plusieurs fois
    const part = partDeFacture(c, c.facture.colis);
    const total = Number(c.facture.montantTotal) * (c.facture.currency === 'GNF' ? 1 : referenceTaux);
    const paye = c.facture.paiements.reduce((sum, p) => sum + Number(p.montant) * Number(p.tauxVersGnf), 0);
    caFactureGnf += total * part;
    encaissementsGnf += paye * part;
  }
  const creancesEnCoursGnf = Math.max(0, caFactureGnf - encaissementsGnf);

  const depensesParCategorie = await getSousTotauxParCategorie(lotId);
  const totalDepensesGnf = depensesParCategorie.reduce((sum, d) => sum + d.totalGnf, 0);

  const margeBruteGnf = caFactureGnf - totalDepensesGnf;
  const margeEncaisseeGnf = encaissementsGnf - totalDepensesGnf;
  const tauxMargePourcent = caFactureGnf > 0 ? (margeBruteGnf / caFactureGnf) * 100 : 0;

  const poidsTaxableTotalKg = colisDuLot.reduce((sum, c) => sum + Number(c.poidsTaxableKg), 0);
  const coutRevientParKgGnf = poidsTaxableTotalKg > 0 ? totalDepensesGnf / poidsTaxableTotalKg : 0;
  const margeParKgGnf = poidsTaxableTotalKg > 0 ? margeBruteGnf / poidsTaxableTotalKg : 0;

  return {
    devise: 'GNF' as string,
    lotNumber: lot.lotNumber,
    revenus: { caFactureGnf, encaissementsGnf, creancesEnCoursGnf },
    depenses: { parCategorie: depensesParCategorie, totalGnf: totalDepensesGnf },
    resultats: {
      margeBruteGnf,
      margeEncaisseeGnf,
      tauxMargePourcent,
      coutRevientParKgGnf,
      margeParKgGnf,
      poidsTaxableTotalKg,
    },
  };
}

export type RentabiliteLot = Awaited<ReturnType<typeof getRentabiliteLot>>;

// Lots des corridors Europe, États-Unis, Canada : même lecture que la Guinée, dans la devise du
// corridor et sans conversion. Les champs gardent leur nom « …Gnf » (mêmes écrans) ; `devise` dit
// dans quelle monnaie lire les montants. Facturé = hors taxes (la taxe n'est pas un revenu) ;
// encaissé = paiements reçus, ramenés hors taxes pour la marge encaissée.
async function rentabiliteCorridor(lotId: string, lotNumber: string, corridor: CorridorCode) {
  const [profil, factures, colisDuLot, depensesParCategorie] = await Promise.all([
    getProfil(corridor),
    prisma.corridorFacture.findMany({
      where: { lotId, status: { not: 'ANNULEE' } },
      include: { paiements: { select: { montant: true } } },
    }),
    prisma.colis.findMany({ where: { lotId, deletedAt: null }, select: { poidsTaxableKg: true } }),
    getSousTotauxParCategorie(lotId),
  ]);
  let caFactureGnf = 0;
  let encaissementsGnf = 0;
  let creancesEnCoursGnf = 0;
  let encaisseHt = 0;
  for (const f of factures) {
    const ht = Number(f.totalHt);
    const ttc = Number(f.totalTtc);
    const paye = f.paiements.reduce((s, p) => s + Number(p.montant), 0);
    caFactureGnf += ht;
    encaissementsGnf += paye;
    creancesEnCoursGnf += Math.max(0, ttc - paye);
    encaisseHt += ttc > 0 ? paye * (ht / ttc) : 0;
  }
  const totalDepensesGnf = depensesParCategorie.reduce((sum, d) => sum + d.totalGnf, 0);
  const margeBruteGnf = caFactureGnf - totalDepensesGnf;
  const poidsTaxableTotalKg = colisDuLot.reduce((sum, c) => sum + Number(c.poidsTaxableKg), 0);
  return {
    devise: profil.devise as string,
    lotNumber,
    revenus: { caFactureGnf, encaissementsGnf, creancesEnCoursGnf },
    depenses: { parCategorie: depensesParCategorie, totalGnf: totalDepensesGnf },
    resultats: {
      margeBruteGnf,
      margeEncaisseeGnf: encaisseHt - totalDepensesGnf,
      tauxMargePourcent: caFactureGnf > 0 ? (margeBruteGnf / caFactureGnf) * 100 : 0,
      coutRevientParKgGnf: poidsTaxableTotalKg > 0 ? totalDepensesGnf / poidsTaxableTotalKg : 0,
      margeParKgGnf: poidsTaxableTotalKg > 0 ? margeBruteGnf / poidsTaxableTotalKg : 0,
      poidsTaxableTotalKg,
    },
  };
}
