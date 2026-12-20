import { describe, expect, it } from 'vitest';
import { avecCorridor, avecVoie } from '@/lib/corridorContexte';
import { prixMaritime, volumeM3 } from '@/modules/colis/volumeMaritime';
import { estimationColis } from '@/modules/corridors/corridors.service';

// Onglets Aérien / Maritime : filtre des colis et des lots par voie, prix au m³ avec minimum

describe('avecVoie (filtre des requêtes Prisma par voie)', () => {
  it('ne change rien sans voie (pages communes : clients, caisse, portail)', () => {
    const args = { where: { status: 'FERME' } };
    expect(avecVoie('Lot', 'findMany', args, undefined)).toBe(args);
  });

  it('ne filtre que les colis et les lots', () => {
    const args = { where: { id: 'f1' } };
    expect(avecVoie('Facture', 'findMany', args, 'MARITIME')).toBe(args);
    expect(avecVoie('Client', 'findMany', args, 'MARITIME')).toBe(args);
  });

  it('la voie de l’onglet l’emporte en lecture (aucun colis aérien dans l’onglet Maritime)', () => {
    expect(avecVoie('Colis', 'findMany', { where: { transport: 'AERIEN' } }, 'MARITIME').where).toEqual({
      transport: 'MARITIME',
    });
    expect(avecVoie('Lot', 'updateMany', { where: { id: 'l1' } }, 'AERIEN').where).toEqual({
      id: 'l1',
      transport: 'AERIEN',
    });
  });

  it('pose la voie à la création, sans écraser une voie donnée explicitement', () => {
    expect(avecVoie('Lot', 'create', { data: { lotNumber: 'CNT-1' } }, 'MARITIME').data).toEqual({
      transport: 'MARITIME',
      lotNumber: 'CNT-1',
    });
    expect(avecVoie('Colis', 'create', { data: { transport: 'MARITIME' } }, 'AERIEN').data).toEqual({
      transport: 'MARITIME',
    });
  });

  it('se combine au filtre par corridor', () => {
    const args = avecVoie(
      'Colis',
      'findFirst',
      avecCorridor('Colis', 'findFirst', { where: { id: 'c' } }, 'GN'),
      'MARITIME',
    );
    expect(args.where).toEqual({ id: 'c', corridor: 'GN', transport: 'MARITIME' });
  });
});

describe('Prix d’un colis maritime', () => {
  it('calcule le volume en m³ à partir des dimensions en cm', () => {
    expect(volumeM3(100, 50, 40)).toBe(0.2);
    expect(volumeM3(33, 27, 21)).toBe(0.0187);
  });

  it('facture au moins le minimum des Réglages', () => {
    expect(prixMaritime(0.0187, 0.1, 370)).toEqual({ volumeFacture: 0.1, montant: 37 });
  });

  it('facture le volume réel au-delà du minimum, ou sans minimum', () => {
    expect(prixMaritime(0.2, 0.1, 370)).toEqual({ volumeFacture: 0.2, montant: 74 });
    expect(prixMaritime(0.0187, null, 370)).toEqual({ volumeFacture: 0.0187, montant: 6.92 });
  });
});

describe('Estimation d’un colis (plafond des acomptes)', () => {
  const profil = { fraisLivraison: null, tauxTva: 0, libelleTaxe: 'TVA' } as unknown as Parameters<
    typeof estimationColis
  >[1];

  it('ajoute le dédouanement d’un colis maritime', () => {
    expect(estimationColis(37, profil, 2.42)).toMatchObject({ fret: 37, dedouanement: 2.42, ttc: 39.42 });
  });

  it('reste inchangée pour un colis aérien', () => {
    expect(estimationColis(37, profil)).toMatchObject({ fret: 37, dedouanement: 0, ttc: 37 });
  });
});
