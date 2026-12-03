import { describe, expect, it } from 'vitest';
import { avecCorridor } from '@/lib/corridorContexte';
import { corridorsDuRole } from '@/lib/corridorAcces';

// Système multi-corridors : filtre automatique des requêtes et droits d'accès par rôle

describe('avecCorridor (filtre des requêtes Prisma)', () => {
  it('ne change rien sans corridor : comportement d’origine', () => {
    const args = { where: { status: 'FERME' } };
    expect(avecCorridor('Lot', 'findMany', args, undefined)).toBe(args);
  });

  it('ne touche pas les tables communes (clients, utilisateurs)', () => {
    const args = { where: { id: 'x' } };
    expect(avecCorridor('Client', 'findMany', args, 'EU')).toBe(args);
    expect(avecCorridor('User', 'findUnique', args, 'EU')).toBe(args);
  });

  it('ajoute le corridor aux lectures, mises à jour et suppressions', () => {
    const operations = ['findMany', 'findFirst', 'findUnique', 'count', 'aggregate', 'groupBy', 'update', 'updateMany'];
    for (const op of [...operations, 'delete', 'deleteMany']) {
      expect(avecCorridor('Colis', op, { where: { id: 'c1' } }, 'EU').where).toEqual({ id: 'c1', corridor: 'EU' });
    }
  });

  it('le corridor de la requête l’emporte sur un corridor demandé en lecture (aucune fuite)', () => {
    expect(avecCorridor('Facture', 'findMany', { where: { corridor: 'GN' } }, 'US').where).toEqual({ corridor: 'US' });
  });

  it('pose le corridor à la création, sans écraser un corridor donné explicitement', () => {
    expect(avecCorridor('Lot', 'create', { data: { lotNumber: 'L1' } }, 'CA').data).toEqual({
      lotNumber: 'L1',
      corridor: 'CA',
    });
    expect(avecCorridor('Colis', 'create', { data: { corridor: 'EU' } }, 'GN').data).toEqual({ corridor: 'EU' });
    const many = avecCorridor('Paiement', 'createMany', { data: [{ montant: 1 }, { montant: 2 }] }, 'US');
    expect(many.data).toEqual([
      { montant: 1, corridor: 'US' },
      { montant: 2, corridor: 'US' },
    ]);
  });

  it('upsert : filtre la recherche et pose le corridor à la création', () => {
    const a = avecCorridor('PricingRule', 'upsert', { where: { id: 'p' }, create: { label: 'x' }, update: {} }, 'EU');
    expect(a.where).toEqual({ id: 'p', corridor: 'EU' });
    expect(a.create).toEqual({ label: 'x', corridor: 'EU' });
  });

  it('ne modifie pas les arguments d’origine', () => {
    const args = { where: { id: 'l1' } };
    avecCorridor('Lot', 'findUnique', args, 'EU');
    expect(args).toEqual({ where: { id: 'l1' } });
  });
});

describe('corridorsDuRole (qui voit quel corridor)', () => {
  it('Admin, Agent Chine et Client voient les quatre corridors', () => {
    for (const r of ['Admin', 'Agent Chine', 'Client']) expect(corridorsDuRole(r, [])).toEqual(['GN', 'EU', 'US', 'CA']);
  });

  it('l’Agent Guinée reste en Guinée, même avec des rattachements', () => {
    expect(corridorsDuRole('Agent Guinée', ['EU'])).toEqual(['GN']);
  });

  it('l’Agent destination voit seulement ses corridors, aucun sans rattachement', () => {
    expect(corridorsDuRole('Agent destination', ['US', 'EU'])).toEqual(['EU', 'US']);
    expect(corridorsDuRole('Agent destination', [])).toEqual([]);
  });

  it('un caissier sans rattachement reste en Guinée (comptes existants)', () => {
    expect(corridorsDuRole('Caissier', [])).toEqual(['GN']);
    expect(corridorsDuRole('Caissier', ['CA'])).toEqual(['CA']);
  });

  it('un rôle inconnu ne voit rien', () => {
    expect(corridorsDuRole('Inconnu', [])).toEqual([]);
  });
});
