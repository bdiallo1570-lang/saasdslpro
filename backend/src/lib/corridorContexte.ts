import { AsyncLocalStorage } from 'node:async_hooks';
import type { CorridorCode, ModeTransport } from '@prisma/client';

// Corridor de la requête en cours (Guinée, Europe, États-Unis, Canada), posé par le middleware
// corridor (voir middleware/corridor.ts) et lu par le client Prisma (voir lib/prisma.ts) : toutes
// les lectures et créations sur les tables d'exploitation sont alors limitées à ce corridor.
// Sans corridor (pages publiques, tâches de fond), rien n'est filtré : comportement d'origine.

// La voie (aérien ou maritime) de l'onglet ouvert limite de même les colis et les lots : chaque
// voie a ses propres colis et conteneurs. Sans voie (pages communes : clients, caisse, portail),
// les deux voies sont lues.
export const contexteCorridor = new AsyncLocalStorage<{ corridor?: CorridorCode; transport?: ModeTransport }>();

export function corridorCourant(): CorridorCode | undefined {
  return contexteCorridor.getStore()?.corridor;
}

export function transportCourant(): ModeTransport | undefined {
  return contexteCorridor.getStore()?.transport;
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

// Tables qui portent une voie de transport (colis et lots ; les documents des corridors la portent
// aussi, mais leurs écrans la passent eux-mêmes)
export const MODELES_PAR_TRANSPORT = new Set(['Lot', 'Colis']);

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
  return avecChamp(operation, args, { corridor });
}

// Même règle pour la voie de transport : en lecture la voie de l'onglet l'emporte, en création une
// voie donnée explicitement est conservée
export function avecVoie(model: string, operation: string, args: Args, transport: ModeTransport | undefined): Args {
  if (!transport || !MODELES_PAR_TRANSPORT.has(model)) return args;
  return avecChamp(operation, args, { transport });
}

function avecChamp(operation: string, args: Args, champ: Record<string, unknown>): Args {
  const a: Args = { ...args };
  if (AVEC_FILTRE.has(operation)) a.where = { ...(a.where ?? {}), ...champ };
  if (operation === 'create' || operation === 'upsert') {
    const cle = operation === 'create' ? 'data' : 'create';
    a[cle] = { ...champ, ...((a[cle] as Record<string, unknown>) ?? {}) };
  }
  if (operation === 'createMany' || operation === 'createManyAndReturn') {
    a.data = Array.isArray(a.data)
      ? a.data.map((d) => ({ ...champ, ...(d as Record<string, unknown>) }))
      : { ...champ, ...((a.data as Record<string, unknown>) ?? {}) };
  }
  return a;
}
