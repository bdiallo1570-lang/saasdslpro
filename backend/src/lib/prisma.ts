import { PrismaClient } from '@prisma/client';
import type { ITXClientDenyList } from '@prisma/client/runtime/library';
import { env } from '@/config/env';
import { avecCorridor, avecVoie, corridorCourant, transportCourant } from './corridorContexte';

declare global {
  // eslint-disable-next-line no-var
  var __prismaBase: PrismaClient | undefined;
}

const base =
  global.__prismaBase ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  global.__prismaBase = base;
}

// Client partagé par tout le serveur. Quand une requête de l'équipe porte un corridor (voir
// lib/corridorContexte.ts), les lectures et créations sur les tables d'exploitation sont limitées
// à ce corridor, transactions comprises ; sans corridor, rien ne change. Les colis et les lots sont
// de plus limités à la voie (aérien ou maritime) de l'onglet ouvert, quand elle est donnée.
export const prisma = base.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const parCorridor = avecCorridor(model, operation, args as Record<string, unknown>, corridorCourant());
        return query(avecVoie(model, operation, parCorridor, transportCourant()) as typeof args);
      },
    },
  },
});

// Client de transaction du client étendu (à utiliser à la place de Prisma.TransactionClient)
export type TxClient = Omit<typeof prisma, ITXClientDenyList>;
