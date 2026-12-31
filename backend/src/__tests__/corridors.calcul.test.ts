import { describe, expect, it } from 'vitest';
import {
  auCentime,
  calculerLignes,
  calculerTotaux,
  CorridorCalculError,
  resteAPayer,
  statutFacture,
  TarifsCorridor,
  verifierTransport,
} from '@/modules/corridors/corridors.calcul';
import { montantEnLettresCentimes } from '@/lib/montantEnLettres';

const TARIFS: TarifsCorridor = { standardKg: 9.5, sensibleKg: 12.9, maritimeM3: 310 };
const calc = (s: Parameters<typeof calculerLignes>[0], t = TARIFS) => calculerLignes(s, t, 'Chine - Europe', 'EUR');

describe('corridors : calcul des lignes', () => {
  it('chiffre les lignes catalogue au centime avec les tarifs du corridor', () => {
    const [std, sens, mar] = calc([
      { type: 'AERIEN_STANDARD', quantite: 12.5, libelle: 'chaussures' },
      { type: 'AERIEN_SENSIBLE', quantite: 3 },
      { type: 'MARITIME', quantite: 1.25 },
    ]);
    expect(std).toMatchObject({
      libelle: 'Fret aérien Chine - Europe, Cargo Standard (chaussures)',
      unite: 'kg',
      prixUnitaire: 9.5,
      montant: 118.75,
    });
    expect(sens.montant).toBe(38.7);
    expect(mar).toMatchObject({ unite: 'm³', prixUnitaire: 310, montant: 387.5 });
  });

  it('ignore un prix saisi sur une ligne catalogue (le tarif en base fait foi)', () => {
    const [l] = calc([{ type: 'AERIEN_STANDARD', quantite: 10, prixUnitaire: 1 }]);
    expect(l.prixUnitaire).toBe(9.5);
  });

  it('refuse une ligne catalogue sans tarif actif', () => {
    expect(() => calc([{ type: 'MARITIME', quantite: 1 }], { ...TARIFS, maritimeM3: null })).toThrow(
      CorridorCalculError,
    );
  });

  it('plafonne le prix Gros volume au tarif Standard', () => {
    expect(calc([{ type: 'AERIEN_GROS_VOLUME', quantite: 100, prixUnitaire: 8.25 }])[0].montant).toBe(825);
    expect(() => calc([{ type: 'AERIEN_GROS_VOLUME', quantite: 100, prixUnitaire: 9.51 }])).toThrow(/Standard/);
    expect(() => calc([{ type: 'AERIEN_GROS_VOLUME', quantite: 100 }])).toThrow(/négocié/);
  });

  it('exige désignation et prix pour une ligne libre (livraison, dédouanement…)', () => {
    const [l] = calc([{ type: 'LIBRE', quantite: 1, libelle: 'Livraison à domicile Bruxelles', prixUnitaire: 24.9 }]);
    expect(l).toMatchObject({ unite: 'forfait', montant: 24.9 });
    expect(() => calc([{ type: 'LIBRE', quantite: 1, prixUnitaire: 5 }])).toThrow(/désignation/);
    expect(() => calc([{ type: 'LIBRE', quantite: 1, libelle: 'x' }])).toThrow(/prix/);
  });

  it('refuse une quantité nulle et un document vide', () => {
    expect(() => calc([{ type: 'AERIEN_STANDARD', quantite: 0 }])).toThrow(/quantité/);
    expect(() => calc([])).toThrow(/au moins une ligne/);
  });
});

describe('corridors : totaux, taxe et statut', () => {
  const lignes = calc([
    { type: 'AERIEN_STANDARD', quantite: 10 },
    { type: 'LIBRE', quantite: 1, libelle: 'Livraison', prixUnitaire: 15.333 },
  ]);

  it('applique la remise avant la taxe, au centime', () => {
    expect(calculerTotaux(lignes, 10, 20)).toEqual({
      sousTotal: 110.33,
      remise: 10,
      totalHt: 100.33,
      montantTva: 20.07,
      totalTtc: 120.4,
    });
  });

  it('sans taxe, TTC = HT', () => {
    const t = calculerTotaux(lignes, 0, 0);
    expect(t.montantTva).toBe(0);
    expect(t.totalTtc).toBe(t.totalHt);
  });

  it('refuse une remise supérieure au sous-total ou négative', () => {
    expect(() => calculerTotaux(lignes, 200, 0)).toThrow(/dépasser/);
    expect(() => calculerTotaux(lignes, -1, 0)).toThrow(/négative/);
  });

  it('arrondit correctement les demi-centimes', () => {
    expect(auCentime(1.005)).toBe(1.01);
    expect(auCentime(0.1 + 0.2)).toBe(0.3);
  });

  it('détermine le statut et le reste à payer', () => {
    expect(statutFacture(120.4, 0)).toBe('IMPAYEE');
    expect(statutFacture(120.4, 50)).toBe('PARTIELLE');
    expect(statutFacture(120.4, 120.4)).toBe('PAYEE');
    expect(statutFacture(120.4, 0, 'ANNULEE')).toBe('ANNULEE');
    expect(resteAPayer(120.4, 70.1)).toBe(50.3);
    expect(resteAPayer(120.4, 130)).toBe(0);
  });

  it('écrit les montants en lettres avec les centimes, y compris en dollars canadiens', () => {
    expect(montantEnLettresCentimes(629.93, 'EUR')).toBe('Six cent vingt-neuf euros et quatre-vingt-treize centimes');
    expect(montantEnLettresCentimes(200, 'EUR')).toBe('Deux cents euros');
    expect(montantEnLettresCentimes(1.01, 'CAD')).toBe('Un dollar canadien et un cent');
    expect(montantEnLettresCentimes(45.5, 'USD')).toBe('Quarante-cinq dollars américains et cinquante cents');
  });
});

describe('corridors : voie maritime', () => {
  it('inclut le dédouanement dans le fret', () => {
    const [fret] = calc([{ type: 'MARITIME', quantite: 2 }]);
    expect(fret).toMatchObject({ montant: 620, libelle: 'Fret maritime Chine - Europe, dédouanement inclus' });
    expect(() => calc([{ type: 'DEDOUANEMENT', quantite: 1 }])).toThrow(/inclus/);
  });

  it('garde le dédouanement à part d’un ancien document', () => {
    const [fret, dedouanement] = calc(
      [
        { type: 'MARITIME', quantite: 2 },
        { type: 'DEDOUANEMENT', quantite: 2 },
      ],
      { ...TARIFS, dedouanementM3: 45.25 },
    );
    expect(fret).toMatchObject({ montant: 620, libelle: 'Fret maritime Chine - Europe' });
    expect(dedouanement).toMatchObject({ unite: 'm³', prixUnitaire: 45.25, montant: 90.5 });
    expect(dedouanement.libelle).toContain('Dédouanement');
  });

  it('sépare les lignes aériennes et maritimes selon la voie du document', () => {
    expect(() =>
      verifierTransport([{ type: 'MARITIME' }, { type: 'DEDOUANEMENT' }, { type: 'LIBRE' }], 'MARITIME'),
    ).not.toThrow();
    expect(() => verifierTransport([{ type: 'AERIEN_STANDARD' }, { type: 'LIBRE' }], 'AERIEN')).not.toThrow();
    expect(() => verifierTransport([{ type: 'AERIEN_STANDARD' }], 'MARITIME')).toThrow(CorridorCalculError);
    expect(() => verifierTransport([{ type: 'MARITIME' }], 'AERIEN')).toThrow(/section Maritime/);
  });
});
