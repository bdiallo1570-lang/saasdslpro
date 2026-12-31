import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { AppError, erreurConnue } from '@/lib/errors';
import { partDeFacture } from '@/modules/colis/colis.presenter';

const erreurPrisma = (code: string) => new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: 'test' });

describe('erreurs de la base', () => {
  it('traduit les erreurs attendues au lieu de répondre « erreur interne »', () => {
    expect(erreurConnue(erreurPrisma('P2002'))?.statusCode).toBe(409);
    expect(erreurConnue(erreurPrisma('P2025'))?.statusCode).toBe(404);
    expect(erreurConnue(erreurPrisma('P2034'))?.statusCode).toBe(503);
  });

  it('garde les erreurs métier telles quelles et laisse passer les vraies erreurs', () => {
    const metier = new AppError('Colis introuvable.', 404);
    expect(erreurConnue(metier)).toBe(metier);
    expect(erreurConnue(new Error('panne'))).toBeNull();
    expect(erreurConnue(erreurPrisma('P2010'))).toBeNull();
  });
});

describe('part d’un colis dans sa facture', () => {
  it('compte une facture de plusieurs colis une seule fois', () => {
    const colis = [{ montantEstime: 300 }, { montantEstime: 100 }];
    expect(colis.map((c) => partDeFacture(c, colis))).toEqual([0.75, 0.25]);
    expect(partDeFacture(colis[0], [colis[0]])).toBe(1);
  });

  it('partage à égalité quand les montants sont nuls', () => {
    const colis = [{ montantEstime: 0 }, { montantEstime: 0 }];
    expect(colis.map((c) => partDeFacture(c, colis))).toEqual([0.5, 0.5]);
  });
});
