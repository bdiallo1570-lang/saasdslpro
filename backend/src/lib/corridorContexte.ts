import { AsyncLocalStorage } from 'node:async_hooks';
import type { CorridorCode } from '@prisma/client';

// Corridor de la requête en cours (Guinée, Europe, États-Unis, Canada), posé par le middleware
// corridor (voir middleware/corridor.ts) et lu par le client Prisma (voir lib/prisma.ts) : toutes
// les lectures et créations sur les tables d'exploitation sont alors limitées à ce corridor.
// Sans corridor (pages publiques, tâches de fond), rien n'est filtré : comportement d'origine.

export const contexteCorridor = new AsyncLocalStorage<{ corridor: CorridorCode }>();

export function corridorCourant(): CorridorCode | undefined {
  return contexteCorridor.getStore()?.corridor;
}

// Tables d'exploitation qui portent un corridor (les clients, eux, forment un fichier commun)
export const MODELES_PAR_CORRIDOR = new Set([
  'Lot',
  'Colis',
  'Facture',
  'Paiement',
  'DepenseLot',
  'CashTransaction',
  'CashRegisterClosure',
  'PricingRule',
  'WarehouseLocation',
  'Devis',
  'LivraisonDomicile',
  // Journal : chaque action porte son corridor (fil d'actualité et historique par espace)
  'AuditLog',
]);

const AVEC_FILTRE = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
  'upsert',
]);

type Args = Record<string, unknown> & {
  where?: Record<string, unknown>;
  data?: unknown;
  create?: Record<string, unknown>;
};

// Ajoute le corridor aux arguments d'une requête Prisma. En lecture, le corridor de la requête
// l'emporte toujours (aucune donnée d'un autre corridor ne peut fuiter) ; en création, un corridor
// donné explicitement est conservé (ex. l'Agent Chine qui enregistre un colis pour l'Europe).
export function avecCorridor(model: string, operation: string, args: Args, corridor: CorridorCode | undefined): Args {
  if (!corridor || !MODELES_PAR_CORRIDOR.has(model)) return args;
  const a: Args = { ...args };
  if (AVEC_FILTRE.has(operation)) a.where = { ...(a.where ?? {}), corridor };
  if (operation === 'create' || operation === 'upsert') {
    const cle = operation === 'create' ? 'data' : 'create';
    a[cle] = { corridor, ...((a[cle] as Record<string, unknown>) ?? {}) };
  }
  if (operation === 'createMany' || operation === 'createManyAndReturn') {
    a.data = Array.isArray(a.data)
      ? a.data.map((d) => ({ corridor, ...(d as Record<string, unknown>) }))
      : { corridor, ...((a.data as Record<string, unknown>) ?? {}) };
  }
  return a;
}
