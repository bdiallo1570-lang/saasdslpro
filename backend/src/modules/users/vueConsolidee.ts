import type { CorridorCode } from '@prisma/client';
import { prisma } from '@/lib/prisma';

// Vue consolidée des quatre corridors (Admin) : activité du mois en cours et reste à encaisser,
// corridor par corridor, chacun dans sa devise (aucune conversion : un total toutes devises
// confondues n'aurait pas de sens). À appeler sans filtre de corridor (en-tête X-Corridor « TOUS »).

const NOMS: Record<CorridorCode, string> = { GN: 'Guinée', EU: 'Europe', US: 'États-Unis', CA: 'Canada' };
const DEVISES: Record<CorridorCode, string> = { GN: 'GNF', EU: 'EUR', US: 'USD', CA: 'CAD' };
const ORDRE: CorridorCode[] = ['GN', 'EU', 'US', 'CA'];

export async function getVueConsolidee() {
  const maintenant = new Date();
  const debutMois = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1);

  const [colisMois, colisEnCours, facturesGn, paiementsGn, facturesCorridors, paiementsCorridors] = await Promise.all([
    prisma.colis.groupBy({
      by: ['corridor'],
      where: { deletedAt: null, createdAt: { gte: debutMois } },
      _count: { _all: true },
      _sum: { poidsReelKg: true },
    }),
    prisma.colis.groupBy({
      by: ['corridor'],
      where: { deletedAt: null, status: { not: 'LIVRE' } },
      _count: { _all: true },
    }),
    // Guinée : factures en GNF (montants des paiements ramenés en GNF par leur taux figé)
    prisma.facture.findMany({
      where: { deletedAt: null, corridor: 'GN' },
      select: {
        montantTotal: true,
        createdAt: true,
        paiements: { where: { deletedAt: null }, select: { montant: true, tauxVersGnf: true } },
      },
    }),
    prisma.paiement.findMany({
      where: { deletedAt: null, corridor: 'GN', createdAt: { gte: debutMois } },
      select: { montant: true, tauxVersGnf: true },
    }),
    prisma.corridorFacture.findMany({
      where: { status: { not: 'ANNULEE' } },
      select: { corridor: true, totalTtc: true, createdAt: true, paiements: { select: { montant: true } } },
    }),
    prisma.corridorPaiement.groupBy({
      by: ['corridor'],
      where: { datePaiement: { gte: debutMois } },
      _sum: { montant: true },
    }),
  ]);

  return ORDRE.map((code) => {
    const recus = colisMois.find((c) => c.corridor === code);
    const enCours = colisEnCours.find((c) => c.corridor === code);
    let factureMois = 0;
    let encaisseMois = 0;
    let resteAEncaisser = 0;
    if (code === 'GN') {
      for (const f of facturesGn) {
        const total = Number(f.montantTotal);
        const paye = f.paiements.reduce((s, p) => s + Number(p.montant) * Number(p.tauxVersGnf), 0);
        if (f.createdAt >= debutMois) factureMois += total;
        resteAEncaisser += Math.max(0, total - paye);
      }
      encaisseMois = paiementsGn.reduce((s, p) => s + Number(p.montant) * Number(p.tauxVersGnf), 0);
    } else {
      for (const f of facturesCorridors.filter((x) => x.corridor === code)) {
        const total = Number(f.totalTtc);
        const paye = f.paiements.reduce((s, p) => s + Number(p.montant), 0);
        if (f.createdAt >= debutMois) factureMois += total;
        resteAEncaisser += Math.max(0, total - paye);
      }
      encaisseMois = Number(paiementsCorridors.find((p) => p.corridor === code)?._sum.montant ?? 0);
    }
    return {
      code,
      nom: NOMS[code],
      devise: DEVISES[code],
      colisRecusMois: recus?._count._all ?? 0,
      poidsRecuMoisKg: Number(recus?._sum.poidsReelKg ?? 0),
      colisEnCours: enCours?._count._all ?? 0,
      factureMois,
      encaisseMois,
      resteAEncaisser,
    };
  });
}
