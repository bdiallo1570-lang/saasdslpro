import { tr } from '@/lib/langue';
import type { CorridorCode, Currency, ModeTransport } from '@prisma/client';
import { prisma } from '@/lib/prisma';

// Dashboard global (Admin, espace « Vue globale ») : états financiers et activité des quatre
// corridors, chacun dans sa devise, puis convertis dans la devise d'affichage choisie (GNF, EUR ou
// USD) avec les taux de change saisis par l'Admin (taux vers le GNF, jamais d'API externe).
// Appelé sans filtre de corridor (en-tête X-Corridor « TOUS »).
//
// Définitions (sur la période choisie, sauf le reste à encaisser, toujours à date) :
// - facturé : chiffre d'affaires hors taxe des factures émises (Guinée : montant des factures) ;
// - encaissé : paiements reçus, taxe comprise ; le résultat retient la part hors taxe ;
// - dépenses : dépenses des lots (fret, douane, livraison…), dépenses maritimes et sorties de caisse ;
// - voies : la même lecture séparée entre aérien et maritime (les sorties de caisse, frais généraux,
//   ne sont rattachées à aucune voie). Les documents maritimes de la Guinée sont en USD : convertis en GNF.
// - résultat : encaissé hors taxe − dépenses ; marge : résultat / encaissé hors taxe.

export type Periode = 'mois' | 'trimestre' | 'annee';
export type DeviseAffichage = 'GNF' | 'EUR' | 'USD';

const ORDRE: CorridorCode[] = ['GN', 'EU', 'US', 'CA'];
const NOMS: Record<CorridorCode, string> = { GN: 'Guinée', EU: 'Europe', US: 'États-Unis', CA: 'Canada' };
const DEVISES: Record<CorridorCode, Currency> = { GN: 'GNF', EU: 'EUR', US: 'USD', CA: 'CAD' };

const cleMois = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

function debutPeriode(periode: Periode, maintenant: Date) {
  if (periode === 'annee') return new Date(maintenant.getFullYear(), 0, 1);
  if (periode === 'trimestre') return new Date(maintenant.getFullYear(), Math.floor(maintenant.getMonth() / 3) * 3, 1);
  return new Date(maintenant.getFullYear(), maintenant.getMonth(), 1);
}

// Taux en vigueur vers le GNF de chaque devise (null : pas encore saisi)
async function tauxVersGnf(): Promise<Record<Currency, number | null>> {
  const devises: Currency[] = ['USD', 'EUR', 'CAD', 'CNY'];
  const lignes = await Promise.all(
    devises.map((d) =>
      prisma.exchangeRate.findFirst({
        where: { fromCurrency: d, toCurrency: 'GNF', effectiveFrom: { lte: new Date() } },
        orderBy: { effectiveFrom: 'desc' },
      }),
    ),
  );
  const taux = { GNF: 1 } as Record<Currency, number | null>;
  devises.forEach((d, i) => (taux[d] = lignes[i] ? Number(lignes[i]!.rate) : null));
  return taux;
}

export interface Etats {
  facture: number;
  encaisse: number;
  encaisseHt: number;
  reste: number;
  depensesLots: number;
  depensesCaisse: number;
  // Dépenses de la voie maritime (par période, sans lot)
  depensesMaritimes: number;
}

export const vide = (): Etats => ({
  facture: 0,
  encaisse: 0,
  encaisseHt: 0,
  reste: 0,
  depensesLots: 0,
  depensesCaisse: 0,
  depensesMaritimes: 0,
});

// Montants arrondis au centime (les conversions de devises laissent des décimales parasites)
const centime = (v: number) => Math.round(v * 100) / 100;

export function synthese(e: Etats) {
  const depenses = e.depensesLots + e.depensesCaisse + e.depensesMaritimes;
  const resultat = e.encaisseHt - depenses;
  return {
    facture: centime(e.facture),
    encaisse: centime(e.encaisse),
    reste: centime(e.reste),
    depensesLots: centime(e.depensesLots),
    depensesCaisse: centime(e.depensesCaisse),
    depensesMaritimes: centime(e.depensesMaritimes),
    depenses: centime(depenses),
    resultat: centime(resultat),
    marge: e.encaisseHt > 0 ? resultat / e.encaisseHt : null,
  };
}

// Montant d'une devise vers une autre en passant par les taux vers le GNF (null si un taux manque)
export function convertirDevise(
  montant: number,
  de: Currency,
  vers: Currency,
  taux: Partial<Record<Currency, number | null>>,
): number | null {
  if (de === vers) return montant;
  const a = de === 'GNF' ? 1 : taux[de];
  const b = vers === 'GNF' ? 1 : taux[vers];
  return a && b ? (montant * a) / b : null;
}

export async function getVueGlobale(periode: Periode, devise: DeviseAffichage) {
  const maintenant = new Date();
  const debut = debutPeriode(periode, maintenant);
  // Douze derniers mois (mois en cours compris) : couvrent toujours la période choisie
  const debut12 = new Date(maintenant.getFullYear(), maintenant.getMonth() - 11, 1);
  const mois = Array.from({ length: 12 }, (_, i) =>
    cleMois(new Date(debut12.getFullYear(), debut12.getMonth() + i, 1)),
  );

  const [
    taux,
    profils,
    facturesGn,
    paiementsGn,
    facturesCorridors,
    paiementsCorridors,
    depensesLots,
    sortiesCaisse,
    depensesMaritimes,
    colisRecus,
    colisEnRoute,
    lotsEnCours,
  ] = await Promise.all([
    tauxVersGnf(),
    prisma.corridorProfil.findMany({ select: { code: true, tauxTva: true } }),
    prisma.facture.findMany({
      where: { deletedAt: null, corridor: 'GN' },
      select: {
        montantTotal: true,
        currency: true,
        createdAt: true,
        paiements: { where: { deletedAt: null }, select: { montant: true, tauxVersGnf: true } },
      },
    }),
    prisma.paiement.findMany({
      where: {
        deletedAt: null,
        corridor: 'GN',
        OR: [{ datePaiement: { gte: debut12 } }, { datePaiement: null, createdAt: { gte: debut12 } }],
      },
      select: { montant: true, tauxVersGnf: true, datePaiement: true, createdAt: true },
    }),
    prisma.corridorFacture.findMany({
      where: { status: { not: 'ANNULEE' } },
      select: {
        corridor: true,
        transport: true,
        devise: true,
        totalHt: true,
        totalTtc: true,
        createdAt: true,
        paiements: { select: { montant: true } },
      },
    }),
    // Acomptes (sans facture) compris : l'argent est reçu dès la réception du colis
    prisma.corridorPaiement.findMany({
      where: {
        datePaiement: { gte: debut12 },
        OR: [{ factureId: null }, { facture: { status: { not: 'ANNULEE' } } }],
      },
      select: {
        corridor: true,
        devise: true,
        montant: true,
        datePaiement: true,
        facture: { select: { totalHt: true, totalTtc: true, transport: true } },
        colis: { select: { transport: true } },
      },
    }),
    prisma.depenseLot.findMany({
      where: { deletedAt: null, dateDepense: { gte: debut12 } },
      select: { corridor: true, montantGnf: true, dateDepense: true },
    }),
    prisma.cashTransaction.findMany({
      where: { deletedAt: null, type: 'DEPENSE', createdAt: { gte: debut12 } },
      select: { corridor: true, montant: true, currency: true, createdAt: true },
    }),
    prisma.corridorDepenseMaritime.findMany({
      where: { deletedAt: null, dateDepense: { gte: debut12 } },
      select: { corridor: true, montant: true, devise: true, dateDepense: true },
    }),
    prisma.colis.findMany({
      where: { deletedAt: null, createdAt: { gte: debut } },
      select: { corridor: true, poidsReelKg: true },
    }),
    prisma.colis.groupBy({
      by: ['corridor'],
      where: { deletedAt: null, status: { not: 'LIVRE' } },
      _count: { _all: true },
    }),
    prisma.lot.groupBy({
      by: ['corridor'],
      where: { deletedAt: null, status: { not: 'CLOTURE' } },
      _count: { _all: true },
    }),
  ]);

  const tauxTaxe = new Map(profils.map((p) => [p.code, Number(p.tauxTva)]));

  // Montant d'une devise vers une autre en passant par le GNF (null si un taux manque)
  const convertir = (montant: number, de: Currency, vers: Currency) => convertirDevise(montant, de, vers, taux);

  // États par corridor : sur la période, et mois par mois (devise du corridor)
  const periodeParCorridor = Object.fromEntries(ORDRE.map((c) => [c, vide()])) as Record<CorridorCode, Etats>;
  const parMois = Object.fromEntries(ORDRE.map((c) => [c, Object.fromEntries(mois.map((m) => [m, vide()]))])) as Record<
    CorridorCode,
    Record<string, Etats>
  >;

  // Même lecture séparée par voie, sur la période (devise du corridor)
  const parVoie = Object.fromEntries(ORDRE.map((c) => [c, { AERIEN: vide(), MARITIME: vide() }])) as Record<
    CorridorCode,
    Record<ModeTransport, Etats>
  >;

  // `voie` absente : montant rattaché à aucune voie (sorties de caisse, frais généraux)
  const ajouter = (corridor: CorridorCode, date: Date, cle: keyof Etats, montant: number, voie?: ModeTransport) => {
    if (date >= debut) {
      periodeParCorridor[corridor][cle] += montant;
      if (voie) parVoie[corridor][voie][cle] += montant;
    }
    const m = parMois[corridor][cleMois(date)];
    if (m) m[cle] += montant;
  };
  // Reste à encaisser : toujours à date
  const ajouterReste = (corridor: CorridorCode, montant: number, voie: ModeTransport) => {
    periodeParCorridor[corridor].reste += montant;
    parVoie[corridor][voie].reste += montant;
  };
  // Document d'un corridor dans la devise de ses états (Guinée maritime : USD → GNF ; null si le taux manque)
  const versCorridor = (montant: number, devise: string, corridor: CorridorCode) =>
    convertir(montant, devise as Currency, DEVISES[corridor]);

  for (const f of facturesGn) {
    const total = convertir(Number(f.montantTotal), f.currency, 'GNF') ?? 0;
    const paye = f.paiements.reduce((s, p) => s + Number(p.montant) * Number(p.tauxVersGnf), 0);
    ajouterReste('GN', Math.max(0, total - paye), 'AERIEN');
    if (f.createdAt >= debut12) ajouter('GN', f.createdAt, 'facture', total, 'AERIEN');
  }
  for (const p of paiementsGn) {
    const montant = Number(p.montant) * Number(p.tauxVersGnf);
    const date = p.datePaiement ?? p.createdAt;
    ajouter('GN', date, 'encaisse', montant, 'AERIEN');
    ajouter('GN', date, 'encaisseHt', montant, 'AERIEN');
  }
  for (const f of facturesCorridors) {
    const paye = f.paiements.reduce((s, p) => s + Number(p.montant), 0);
    const reste = versCorridor(Math.max(0, Number(f.totalTtc) - paye), f.devise, f.corridor);
    if (reste !== null) ajouterReste(f.corridor, reste, f.transport);
    const ht = versCorridor(Number(f.totalHt), f.devise, f.corridor);
    if (f.createdAt >= debut12 && ht !== null) ajouter(f.corridor, f.createdAt, 'facture', ht, f.transport);
  }
  for (const p of paiementsCorridors) {
    const montant = versCorridor(Number(p.montant), p.devise, p.corridor);
    if (montant === null) continue;
    // Un acompte (avant facture) suit la voie de son colis
    const voie = p.facture?.transport ?? p.colis?.transport ?? 'AERIEN';
    ajouter(p.corridor, p.datePaiement, 'encaisse', montant, voie);
    // Part hors taxe : celle de la facture ; pour un acompte, au taux de taxe du corridor
    const ttc = p.facture ? Number(p.facture.totalTtc) : 0;
    const ht = p.facture
      ? ttc > 0
        ? (montant * Number(p.facture.totalHt)) / ttc
        : montant
      : montant / (1 + (tauxTaxe.get(p.corridor) ?? 0) / 100);
    ajouter(p.corridor, p.datePaiement, 'encaisseHt', ht, voie);
  }
  // Dépenses des lots (aériens) : en GNF pour la Guinée, dans la devise du corridor ailleurs (taux 1)
  for (const d of depensesLots) ajouter(d.corridor, d.dateDepense, 'depensesLots', Number(d.montantGnf), 'AERIEN');
  for (const d of depensesMaritimes) {
    const montant = versCorridor(Number(d.montant), d.devise, d.corridor);
    if (montant !== null) ajouter(d.corridor, d.dateDepense, 'depensesMaritimes', montant, 'MARITIME');
  }
  for (const t of sortiesCaisse) {
    const montant = convertir(Number(t.montant), t.currency, DEVISES[t.corridor]);
    if (montant !== null) ajouter(t.corridor, t.createdAt, 'depensesCaisse', montant);
  }

  const tauxManquants = (['EUR', 'USD', 'CAD'] as Currency[]).filter((d) => taux[d] === null);
  const deviseOk = (d: Currency) => convertir(1, d, devise) !== null;

  // Conversion d'un jeu d'états vers la devise d'affichage (null si le taux manque)
  const enAffichage = (e: Etats, de: Currency): Etats | null => {
    if (!deviseOk(de)) return null;
    const k = (v: number) => convertir(v, de, devise)!;
    return {
      facture: k(e.facture),
      encaisse: k(e.encaisse),
      encaisseHt: k(e.encaisseHt),
      reste: k(e.reste),
      depensesLots: k(e.depensesLots),
      depensesCaisse: k(e.depensesCaisse),
      depensesMaritimes: k(e.depensesMaritimes),
    };
  };
  const additionner = (liste: Etats[]) =>
    liste.reduce((t, e) => {
      (Object.keys(t) as (keyof Etats)[]).forEach((k) => (t[k] += e[k]));
      return t;
    }, vide());

  const poids = new Map<CorridorCode, { nb: number; kg: number }>();
  for (const c of colisRecus) {
    const p = poids.get(c.corridor) ?? { nb: 0, kg: 0 };
    poids.set(c.corridor, { nb: p.nb + 1, kg: p.kg + Number(c.poidsReelKg) });
  }

  const corridors = ORDRE.map((code) => {
    const local = periodeParCorridor[code];
    const converti = enAffichage(local, DEVISES[code]);
    return {
      code,
      nom: tr(NOMS[code]),
      devise: DEVISES[code],
      etats: synthese(local),
      converti: converti ? synthese(converti) : null,
      // Aérien et maritime (sans les sorties de caisse), dans la devise du corridor et convertis
      voies: (['AERIEN', 'MARITIME'] as ModeTransport[]).map((voie) => {
        const e = parVoie[code][voie];
        const c = enAffichage(e, DEVISES[code]);
        return { voie, etats: synthese(e), converti: c ? synthese(c) : null };
      }),
      activite: {
        colisRecus: poids.get(code)?.nb ?? 0,
        poidsKg: Math.round((poids.get(code)?.kg ?? 0) * 10) / 10,
        colisEnRoute: colisEnRoute.find((g) => g.corridor === code)?._count._all ?? 0,
        lotsEnCours: lotsEnCours.find((g) => g.corridor === code)?._count._all ?? 0,
      },
    };
  });

  const convertis = ORDRE.map((c) => enAffichage(periodeParCorridor[c], DEVISES[c])).filter(
    (e): e is Etats => e !== null,
  );

  return {
    periode: { code: periode, debut, fin: maintenant },
    devise,
    taux,
    tauxManquants,
    // Total : corridors convertibles seulement (incomplet si un taux manque)
    total: { ...synthese(additionner(convertis)), complet: convertis.length === ORDRE.length },
    // Total par voie, dans la devise d'affichage (corridors convertibles seulement)
    totalParVoie: (['AERIEN', 'MARITIME'] as ModeTransport[]).map((voie) => ({
      voie,
      ...synthese(
        additionner(ORDRE.map((c) => enAffichage(parVoie[c][voie], DEVISES[c])).filter((e): e is Etats => e !== null)),
      ),
    })),
    activiteTotale: corridors.reduce(
      (t, c) => ({
        colisRecus: t.colisRecus + c.activite.colisRecus,
        poidsKg: Math.round((t.poidsKg + c.activite.poidsKg) * 10) / 10,
        colisEnRoute: t.colisEnRoute + c.activite.colisEnRoute,
        lotsEnCours: t.lotsEnCours + c.activite.lotsEnCours,
      }),
      { colisRecus: 0, poidsKg: 0, colisEnRoute: 0, lotsEnCours: 0 },
    ),
    corridors,
    // Évolution sur douze mois, dans la devise d'affichage (null : taux manquant pour ce corridor)
    evolution: mois.map((m) => {
      const parCorridor = Object.fromEntries(
        ORDRE.map((c) => {
          const e = enAffichage(parMois[c][m], DEVISES[c]);
          const s = e ? synthese(e) : null;
          return [c, s ? { facture: s.facture, resultat: s.resultat } : null];
        }),
      ) as Record<CorridorCode, { facture: number; resultat: number } | null>;
      return { mois: m, ...parCorridor };
    }),
  };
}
