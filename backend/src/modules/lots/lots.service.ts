import { LotStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { nextSequenceNumber } from '@/lib/sequence';
import { sendArriveeLotNotification } from '@/lib/whatsapp/notifications';
import { getCurrentRateToGnf } from '@/lib/exchangeRate';
import { ensureFactureForColis } from '@/modules/factures/factures.service';
import { facturerArriveeLot } from '@/modules/corridors/facturationLot';
import { AppError } from '@/lib/errors';

export class LotError extends AppError {}

export async function createLot(flightNumber?: string) {
  return prisma.$transaction(async (tx) => {
    const lotNumber = await nextSequenceNumber(tx, 'LTA', 'LOT');
    return tx.lot.create({ data: { lotNumber, flightNumber: flightNumber || null } });
  });
}

export async function listLots() {
  return prisma.lot.findMany({
    where: { deletedAt: null },
    include: { _count: { select: { colis: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getLotById(id: string) {
  const lot = await prisma.lot.findFirst({
    where: { id, deletedAt: null },
    include: {
      colis: {
        include: {
          client: true,
          facture: { include: { paiements: { where: { deletedAt: null } } } },
        },
      },
    },
  });
  if (!lot) return lot;

  // Tri par date de réception effective (dateReception si saisie manuellement, sinon createdAt)
  // — Prisma ne sait pas trier nativement sur un COALESCE de deux colonnes.
  lot.colis.sort((a, b) => (b.dateReception ?? b.createdAt).getTime() - (a.dateReception ?? a.createdAt).getTime());
  return lot;
}

export async function assignColisToLot(lotId: string, colisIds: string[]) {
  const lot = await prisma.lot.findFirst({ where: { id: lotId, deletedAt: null } });
  if (!lot) throw new LotError('Lot introuvable.', 404);

  await prisma.$transaction(async (tx) => {
    await tx.colis.updateMany({
      where: { id: { in: colisIds }, deletedAt: null },
      data: { lotId, status: 'ASSIGNE_LOT' },
    });

    // Fige le taux de change du lot à la première assignation d'un colis en devise étrangère
    // (règle Phase 3 : facturation GNF au taux du lot, jamais le taux global du jour). Ne
    // s'applique qu'une seule fois par lot — les assignations suivantes ne recalculent rien.
    // Guinée seulement : les autres corridors facturent dans leur propre devise.
    if (lot.corridor === 'GN' && !lot.tauxVersGnfFige) {
      const colisAssignes = await tx.colis.findMany({
        where: { id: { in: colisIds }, deletedAt: null },
        select: { currency: true },
      });
      const deviseEtrangere = colisAssignes.find((c) => c.currency !== 'GNF')?.currency;
      if (deviseEtrangere) {
        const taux = await getCurrentRateToGnf(deviseEtrangere, tx);
        await tx.lot.update({
          where: { id: lotId },
          data: { tauxVersGnfFige: taux, tauxDeviseOrigine: deviseEtrangere },
        });
      }
    }
  });

  return getLotById(lotId);
}

// Saisie de la date d'embarquement + calcul automatique de l'ETA Conakry.
export async function setLotFlightInfo(
  lotId: string,
  flightNumber: string,
  departureDate: Date,
  transitDurationHours: number,
) {
  const lot = await prisma.lot.findFirst({ where: { id: lotId, deletedAt: null } });
  if (!lot) throw new LotError('Lot introuvable.', 404);

  const estimatedArrival = new Date(departureDate.getTime() + transitDurationHours * 60 * 60 * 1000);

  return prisma.lot.update({
    where: { id: lotId },
    data: {
      flightNumber,
      departureDate,
      estimatedArrival,
      status: 'ENVOLE',
    },
  });
}

export async function updateLotStatus(lotId: string, status: LotStatus, userId?: string) {
  const lot = await prisma.lot.findFirst({ where: { id: lotId, deletedAt: null } });
  if (!lot) throw new LotError('Lot introuvable.', 404);

  const updatedLot = await prisma.lot.update({ where: { id: lotId }, data: { status } });

  // Le passage du lot en entrepôt propage le statut "disponible" à ses colis
  // (utilisé par le scan QR Agent Guinée — module Arrivée Madina) et déclenche
  // une notification WhatsApp groupée par client concerné.
  if (status === 'EN_ENTREPOT') {
    await prisma.colis.updateMany({
      where: { lotId, deletedAt: null },
      data: { status: 'DISPONIBLE_ENTREPOT' },
    });

    // Hors Guinée : les colis sont prêts pour la livraison à domicile (module livraisons), sans
    // facture automatique ni message « arrivé à Madina » (circuit propre à l'entrepôt de Madina)
    if (lot.corridor !== 'GN') {
      // Facture par client à l'arrivée (une erreur, ex. Réglages incomplets, ne bloque pas le lot)
      if (userId) {
        await facturerArriveeLot(lotId, lot.corridor, userId).catch((err) =>
          console.error('Échec facturation à l’arrivée du lot', lot.lotNumber, err),
        );
      }
      return updatedLot;
    }

    const colisDuLot = await prisma.colis.findMany({
      where: { lotId, deletedAt: null },
      include: { client: true },
    });

    // Filet de sécurité facturation auto (module Agent Guinée) : garantit qu'aucun colis
    // arrivé en entrepôt n'échappe à la facturation même s'il a sauté l'étape ARRIVE explicite.
    for (const c of colisDuLot) {
      if (!c.factureId) {
        await prisma
          .$transaction((tx) => ensureFactureForColis(c.id, tx))
          .catch((err) => console.error('Échec facturation automatique colis', c.trackingId, err));
      }
    }

    const trackingIdsByClient = new Map<
      string,
      { client: (typeof colisDuLot)[number]['client']; trackingIds: string[] }
    >();
    for (const c of colisDuLot) {
      const entry = trackingIdsByClient.get(c.clientId);
      if (entry) {
        entry.trackingIds.push(c.trackingId);
      } else {
        trackingIdsByClient.set(c.clientId, { client: c.client, trackingIds: [c.trackingId] });
      }
    }

    for (const { client, trackingIds } of trackingIdsByClient.values()) {
      const phone = client.phoneWhatsapp || client.phoneGn;
      if (phone) {
        sendArriveeLotNotification(client.id, phone, updatedLot.lotNumber, trackingIds).catch((err) =>
          console.error('Échec notification arrivée lot WhatsApp :', err),
        );
      }
    }
  }

  return updatedLot;
}
