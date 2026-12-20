import { describe, expect, it } from 'vitest';
import { convertirDevise, synthese, vide } from '@/modules/users/vueGlobale';
import { avecCorridor } from '@/lib/corridorContexte';
import { pagePubliqueSchema } from '@/modules/corridors/corridors.schema';

// Dashboard global, journal par corridor et page publique des corridors

describe('convertirDevise (totaux du dashboard global)', () => {
  const taux = { EUR: 11300, CAD: 7550, USD: 10350 };

  it('convertit en passant par le GNF', () => {
    expect(convertirDevise(15_200_000, 'GNF', 'EUR', taux)).toBeCloseTo(1345.13, 2);
    expect(convertirDevise(628, 'CAD', 'EUR', taux)).toBeCloseTo(419.59, 2);
    expect(convertirDevise(100, 'EUR', 'GNF', taux)).toBe(1_130_000);
  });

  it('même devise : montant inchangé, même sans taux', () => {
    expect(convertirDevise(42, 'EUR', 'EUR', {})).toBe(42);
  });

  it('taux manquant : pas de montant inventé', () => {
    expect(convertirDevise(628, 'CAD', 'EUR', { EUR: 11300 })).toBeNull();
    expect(convertirDevise(10, 'GNF', 'USD', { USD: null })).toBeNull();
  });
});

describe('synthese (résultat et marge)', () => {
  it('résultat = encaissé hors taxe − dépenses des lots et de la caisse', () => {
    const s = synthese({
      ...vide(),
      facture: 1000,
      encaisse: 1210,
      encaisseHt: 1000,
      depensesLots: 300,
      depensesCaisse: 100,
    });
    expect(s.depenses).toBe(400);
    expect(s.resultat).toBe(600);
    expect(s.marge).toBeCloseTo(0.6);
  });

  it('les dépenses maritimes entrent dans les dépenses et le résultat', () => {
    const s = synthese({ ...vide(), encaisseHt: 1000, depensesLots: 200, depensesMaritimes: 300 });
    expect(s.depensesMaritimes).toBe(300);
    expect(s.depenses).toBe(500);
    expect(s.resultat).toBe(500);
  });

  it('sans encaissement : pas de marge (évite la division par zéro)', () => {
    const s = synthese({ ...vide(), depensesLots: 50 });
    expect(s.resultat).toBe(-50);
    expect(s.marge).toBeNull();
  });
});

describe('journal par corridor', () => {
  it('une action reçoit le corridor de la requête, sans écraser un corridor explicite', () => {
    expect(avecCorridor('AuditLog', 'create', { data: { action: 'colis:cree' } }, 'EU').data).toEqual({
      action: 'colis:cree',
      corridor: 'EU',
    });
    expect(avecCorridor('AuditLog', 'create', { data: { corridor: 'CA' } }, 'GN').data).toEqual({ corridor: 'CA' });
  });

  it('le fil d’un espace ne lit que les actions de son corridor', () => {
    expect(avecCorridor('AuditLog', 'findMany', { take: 5 }, 'GN').where).toEqual({ corridor: 'GN' });
  });
});

describe('page publique d’un corridor (Réglages)', () => {
  it('champs vides enregistrés comme non renseignés, moyens dédoublonnables', () => {
    const r = pagePubliqueSchema.parse({
      couverture: '',
      delaiAerien: ' 7 à 12 jours ',
      delaiMaritime: '',
      moyensPaiement: ['INTERAC'],
    });
    expect(r.couverture).toBeNull();
    expect(r.delaiAerien).toBe('7 à 12 jours');
    expect(r.moyensPaiement).toEqual(['INTERAC']);
  });

  it('refuse un moyen de paiement inconnu', () => {
    expect(pagePubliqueSchema.safeParse({ moyensPaiement: ['BITCOIN'] }).success).toBe(false);
  });
});

describe('acompte sur un colis (corridors)', () => {
  it('plafond = fret + forfait de livraison + taxe, comme la facture émise à l’arrivée', async () => {
    const { estimationColis } = await import('@/modules/corridors/corridors.service');
    const profil = { fraisLivraison: 15, tauxTva: 21, libelleTaxe: 'TVA' } as unknown as Parameters<
      typeof estimationColis
    >[1];
    const e = estimationColis(49.5, profil);
    expect(e).toMatchObject({ fret: 49.5, livraison: 15, taxe: 13.55, ttc: 78.05 });
  });

  it('sans forfait ni taxe : le fret seul', async () => {
    const { estimationColis } = await import('@/modules/corridors/corridors.service');
    const profil = { fraisLivraison: null, tauxTva: 0, libelleTaxe: 'Sales tax' } as unknown as Parameters<
      typeof estimationColis
    >[1];
    expect(estimationColis(120, profil).ttc).toBe(120);
  });
});
