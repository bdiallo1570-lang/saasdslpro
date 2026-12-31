import { Currency, CashTransactionType, PaymentMethod, Prisma } from '@prisma/client';
import { prisma, TxClient } from '@/lib/prisma';
import { corridorCourant } from '@/lib/corridorContexte';
import { AppError } from '@/lib/errors';

export class CaisseError extends AppError {}

function startOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Ouvre la caisse du jour pour une devise donnée (une caisse par corridor, par jour et par devise —
// journal de caisse par jour et par devise, règle GEMINI.md §4 module Caisse).
export async function openClosure(currency: Currency, fondOuverture: number, userId: string, date?: Date) {
  const day = startOfDay(date ?? new Date());

  const existing = await prisma.cashRegisterClosure.findUnique({
    where: { corridor_date_currency: { corridor: corridorCourant() ?? 'GN', date: day, currency } },
  });
  if (existing) {
    throw new CaisseError(`Une caisse ${currency} est déjà ouverte ou clôturée pour cette date.`);
  }

  return prisma.cashRegisterClosure.create({
    data: { date: day, currency, fondOuverture, openedByUserId: userId },
  });
}

export async function getOpenClosure(currency: Currency, date?: Date) {
  const day = startOfDay(date ?? new Date());
  return prisma.cashRegisterClosure.findUnique({
    where: { corridor_date_currency: { corridor: corridorCourant() ?? 'GN', date: day, currency } },
    include: { transactions: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' } } },
  });
}

export async function listClosures(limit = 30) {
  return prisma.cashRegisterClosure.findMany({
    orderBy: { date: 'desc' },
    take: limit,
  });
}

export async function getClosureById(id: string) {
  return prisma.cashRegisterClosure.findUnique({
    where: { id },
    include: { transactions: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } } },
  });
}

// Verrou de ligne sur la caisse : une entrée enregistrée pendant la clôture serait sinon absente du
// solde théorique, et deux clôtures simultanées s'écraseraient
export const verrouillerCaisse = (tx: TxClient, id: string) =>
  tx.$queryRaw`SELECT id FROM cash_register_closures WHERE id = ${id} FOR UPDATE`;

export async function createTransaction(input: {
  closureId: string;
  type: CashTransactionType;
  category?: string;
  label: string;
  montant: number;
  currency: Currency;
  method?: PaymentMethod;
  createdByUserId: string;
}) {
  return prisma.$transaction(async (tx) => {
    await verrouillerCaisse(tx, input.closureId);
    const closure = await tx.cashRegisterClosure.findFirst({
      where: { id: input.closureId, status: 'OUVERTE' },
    });
    if (!closure) throw new CaisseError('Caisse introuvable ou déjà clôturée.', 404);

    if (closure.currency !== input.currency) {
      throw new CaisseError(
        `Cette caisse est en ${closure.currency} ; impossible d'y enregistrer une transaction en ${input.currency}.`,
      );
    }

    return tx.cashTransaction.create({
      data: {
        closureId: input.closureId,
        type: input.type,
        category: input.category || null,
        label: input.label,
        montant: input.montant,
        currency: input.currency,
        method: input.method,
        createdByUserId: input.createdByUserId,
      },
    });
  });
}

// Solde théorique = fond d'ouverture + entrées - dépenses.
export function computeSoldeTheorique(
  fondOuverture: number,
  transactions: { type: CashTransactionType; montant: Prisma.Decimal | number | string }[],
) {
  const entrees = transactions.filter((t) => t.type === 'ENTREE').reduce((sum, t) => sum + Number(t.montant), 0);
  const depenses = transactions.filter((t) => t.type === 'DEPENSE').reduce((sum, t) => sum + Number(t.montant), 0);
  return fondOuverture + entrees - depenses;
}

// Clôture de caisse quotidienne avec comptage physique et calcul de l'écart.
export async function closeClosure(closureId: string, comptagePhysique: number, userId: string) {
  return prisma.$transaction(async (tx) => {
    await verrouillerCaisse(tx, closureId);
    const closure = await tx.cashRegisterClosure.findFirst({
      where: { id: closureId, status: 'OUVERTE' },
      include: { transactions: { where: { deletedAt: null } } },
    });
    if (!closure) throw new CaisseError('Caisse introuvable ou déjà clôturée.', 404);

    const soldeTheorique = computeSoldeTheorique(Number(closure.fondOuverture), closure.transactions);
    const ecart = comptagePhysique - soldeTheorique;

    return tx.cashRegisterClosure.update({
      where: { id: closureId },
      data: {
        status: 'CLOTUREE',
        soldeTheorique,
        comptagePhysique,
        ecart,
        closedByUserId: userId,
        closedAt: new Date(),
      },
      include: { transactions: { where: { deletedAt: null } } },
    });
  });
}
