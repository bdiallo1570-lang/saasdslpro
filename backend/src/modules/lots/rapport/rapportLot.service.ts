import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/errors';
import { getProfil } from '@/modules/corridors/corridors.service';
import { presentColis } from '@/modules/colis/colis.presenter';
import { CATEGORIES_ORDONNEES } from '../depenses/depenseLot.service';

export class RapportLotError extends AppError {}

// Données du rapport PDF d'un lot (ou d'un conteneur maritime) : fiche, chiffres clés, synthèse par
// client, liste des colis et dépenses détaillées. Tout est dans la devise du lot, et les totaux
// suivent l'onglet Rentabilité :
// - lot aérien de la Guinée : facture par colis, en GNF
// - lots des corridors et conteneurs maritimes : facture par client émise à l'arrivée (TTC)
// - seul ce qui est réellement facturé compte dans le facturé et la marge ; les colis sans facture
//   sont totalisés à part (« à facturer », montant estimé), avec les acomptes déjà reçus
// - la marge se lit hors taxes (la taxe n'est pas un revenu)
// - conteneurs : les dépenses maritimes sont suivies par période (Maritime > Dépenses), jamais par
//   conteneur : le rapport n'affiche donc ni dépenses ni marge (`suiviDepenses` faux).

export const LIBELLES_CATEGORIE: Record<string, string> = {
  DEDOUANEMENT: 'Dédouanement',
  TRANSPORT_AEROPORT_MADINA: 'Transport aéroport - Madina',
  MANUTENTION: 'Manutention',
  STOCKAGE: 'Stockage',
  DOCUMENTATION: 'Documentation',
  DIVERS: 'Divers',
  LIVRAISON_DOMICILE: 'Livraison à domicile',
};

export type StatutClient = 'SOLDE' | 'PARTIEL' | 'IMPAYE' | 'NON_FACTURE';

export async function getRapportLot(lotId: string) {
  const lot = await prisma.lot.findFirst({
    where: { id: lotId, deletedAt: null },
    include: {
      colis: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
        include: {
          client: true,
          facture: { include: { paiements: { where: { deletedAt: null } } } },
          corridorFacture: { select: { status: true, totalTtc: true, paiements: { select: { montant: true } } } },
          acomptesCorridor: { select: { montant: true, factureId: true } },
        },
      },
      depenses: { where: { deletedAt: null }, orderBy: { dateDepense: 'asc' } },
    },
  });
  if (!lot) throw new RapportLotError('Lot introuvable.', 404);

  const maritime = lot.transport === 'MARITIME';
  const parColis = lot.corridor === 'GN' && !maritime;
  const devise = parColis ? 'GNF' : (lot.colis[0]?.currency ?? (await getProfil(lot.corridor)).devise);

  // ─── Colis ───────────────────────────────────────────────────────────
  const colis = lot.colis.map((c) => {
    const p = presentColis(
      { ...c, ...(parColis ? {} : { acomptesCorridor: c.acomptesCorridor.filter((a) => a.factureId === null) }) },
      'Admin',
    ) as { statutPaiement?: string; montantDuGnf?: number; montantPayeGnf?: number; resteAPayerGnf?: number };
    const facture = parColis
      ? c.facture !== null
      : c.corridorFacture !== null && c.corridorFacture.status !== 'ANNULEE';
    const acomptes = parColis
      ? 0
      : c.acomptesCorridor.filter((a) => a.factureId === null).reduce((t, a) => t + Number(a.montant), 0);
    // Statut du presenter, sauf sans facture ni acompte : « non facturé » plutôt qu'« impayé »
    const statutPaiement = !facture && acomptes <= 0 ? 'NON_FACTURE' : (p.statutPaiement ?? 'IMPAYE');
    return {
      trackingId: c.trackingId,
      clientId: c.clientId,
      client: c.client.fullName,
      clientCode: c.client.clientCode,
      description: c.description,
      statut: c.status as string,
      poidsKg: Number(c.poidsReelKg),
      volumeM3: c.volumeFactureM3 !== null ? Number(c.volumeFactureM3) : null,
      facture,
      montant: parColis && c.facture ? (p.montantDuGnf ?? 0) : Number(c.montantEstime),
      paye: p.montantPayeGnf ?? 0,
      reste: p.resteAPayerGnf ?? 0,
      acomptes,
      statutPaiement: statutPaiement as string,
    };
  });

  // ─── Clients ─────────────────────────────────────────────────────────
  const clients = new Map<
    string,
    {
      client: string;
      clientCode: string;
      nbColis: number;
      poidsKg: number;
      volumeM3: number;
      facture: number; // réellement facturé (TTC)
      factureHt: number;
      aFacturer: number; // colis sans facture, montant estimé
      acomptes: number; // versés avant la facture
      paye: number; // acomptes compris
      payeHt: number; // sur factures, ramené hors taxes
      reste: number; // sur factures
      facturee: boolean;
    }
  >();
  for (const c of colis) {
    const l = clients.get(c.clientId) ?? {
      client: c.client,
      clientCode: c.clientCode,
      nbColis: 0,
      poidsKg: 0,
      volumeM3: 0,
      facture: 0,
      factureHt: 0,
      aFacturer: 0,
      acomptes: 0,
      paye: 0,
      payeHt: 0,
      reste: 0,
      facturee: false,
    };
    l.nbColis += 1;
    l.poidsKg += c.poidsKg;
    l.volumeM3 += c.volumeM3 ?? 0;
    if (!c.facture) {
      l.aFacturer += c.montant;
      l.acomptes += c.acomptes;
      l.paye += c.acomptes;
    } else if (parColis) {
      l.facturee = true;
      l.facture += c.montant;
      l.factureHt += c.montant;
      l.paye += c.paye;
      l.payeHt += c.paye;
      l.reste += c.reste;
    }
    clients.set(c.clientId, l);
  }

  if (!parColis) {
    const factures = await prisma.corridorFacture.findMany({
      where: { lotId, status: { not: 'ANNULEE' } },
      include: { client: true, paiements: { select: { montant: true } } },
    });
    for (const f of factures) {
      // Facture dont les colis ont quitté le lot : le client reste listé, son montant compte toujours
      const l = clients.get(f.clientId) ?? {
        client: f.client.fullName,
        clientCode: f.client.clientCode,
        nbColis: 0,
        poidsKg: 0,
        volumeM3: 0,
        facture: 0,
        factureHt: 0,
        aFacturer: 0,
        acomptes: 0,
        paye: 0,
        payeHt: 0,
        reste: 0,
        facturee: false,
      };
      const ttc = Number(f.totalTtc);
      const ht = Number(f.totalHt);
      const paye = f.paiements.reduce((s, p) => s + Number(p.montant), 0);
      l.facturee = true;
      l.facture += ttc;
      l.factureHt += ht;
      l.paye += paye;
      l.payeHt += ttc > 0 ? paye * (ht / ttc) : 0;
      l.reste += Math.max(0, ttc - paye);
      clients.set(f.clientId, l);
    }
  }

  const lignesClients = [...clients.values()]
    .map((l) => {
      const statut: StatutClient = !l.facturee
        ? 'NON_FACTURE'
        : l.reste <= 0.005
          ? 'SOLDE'
          : l.paye - l.acomptes > 0
            ? 'PARTIEL'
            : 'IMPAYE';
      return { ...l, statut };
    })
    .sort((a, b) => b.reste - a.reste || b.facture - a.facture);

  // ─── Dépenses ────────────────────────────────────────────────────────
  // Une seule devise par lot ; en Guinée (aérien), le montant converti en GNF fait foi
  const depenses = (maritime ? [] : lot.depenses).map((d) => ({
    date: d.dateDepense,
    categorie: d.categorie as string,
    libelle: d.libelle,
    beneficiaire: d.beneficiaire,
    reference: d.referenceRecu,
    montant: devise === 'GNF' ? Number(d.montantGnf) : Number(d.montant),
  }));
  const totauxCategorie = new Map<string, number>();
  for (const d of depenses) totauxCategorie.set(d.categorie, (totauxCategorie.get(d.categorie) ?? 0) + d.montant);
  const ordre: string[] = [
    ...CATEGORIES_ORDONNEES,
    ...[...totauxCategorie.keys()].filter((k) => !(CATEGORIES_ORDONNEES as string[]).includes(k)),
  ];
  const depensesParCategorie = ordre
    .map((categorie) => ({ categorie, total: totauxCategorie.get(categorie) ?? 0 }))
    .filter((d) => d.total > 0);

  // ─── Totaux ──────────────────────────────────────────────────────────
  const somme = (k: 'facture' | 'factureHt' | 'aFacturer' | 'acomptes' | 'paye' | 'payeHt' | 'reste') =>
    lignesClients.reduce((s, l) => s + l[k], 0);
  const facture = somme('facture');
  const factureHt = somme('factureHt');
  const acomptes = somme('acomptes');
  const encaisse = somme('paye');
  const totalDepenses = depenses.reduce((s, d) => s + d.montant, 0);
  const poidsKg = colis.reduce((s, c) => s + c.poidsKg, 0);
  // Coût et marge au kilo : poids taxable, comme l'onglet Rentabilité
  const poidsTaxableKg = lot.colis.reduce((s, c) => s + Number(c.poidsTaxableKg), 0);
  const volumeM3 = colis.reduce((s, c) => s + (c.volumeM3 ?? 0), 0);
  const margeBrute = factureHt - totalDepenses;

  return {
    lot: {
      numero: lot.lotNumber,
      corridor: lot.corridor as string,
      transport: lot.transport as string,
      statut: lot.status as string,
      vol: lot.flightNumber,
      conteneur: lot.numeroConteneur,
      bl: lot.numeroBl,
      navire: lot.navire,
      depart: lot.departureDate,
      arrivee: lot.estimatedArrival,
      creeLe: lot.createdAt,
    },
    devise: devise as string,
    suiviDepenses: !maritime,
    avecTaxe: Math.abs(facture - factureHt) > 0.005,
    colis,
    clients: lignesClients,
    depenses,
    depensesParCategorie,
    totaux: {
      nbColis: colis.length,
      nbClients: lignesClients.length,
      poidsKg,
      volumeM3,
      facture,
      factureHt,
      aFacturer: somme('aFacturer'),
      nbAFacturer: colis.filter((c) => !c.facture).length,
      acomptes,
      encaisse,
      reste: somme('reste'),
      totalDepenses,
      margeBrute,
      margeEncaissee: somme('payeHt') - totalDepenses,
      tauxMarge: factureHt > 0 ? (margeBrute / factureHt) * 100 : 0,
      tauxEncaissement: facture > 0 ? Math.min(100, ((encaisse - acomptes) / facture) * 100) : 0,
      coutParKg: poidsTaxableKg > 0 ? totalDepenses / poidsTaxableKg : 0,
      margeParKg: poidsTaxableKg > 0 ? margeBrute / poidsTaxableKg : 0,
    },
  };
}

export type RapportLot = Awaited<ReturnType<typeof getRapportLot>>;
