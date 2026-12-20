import { LotStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { nextSequenceNumber } from '@/lib/sequence';
import { sendArriveeLotNotification } from '@/lib/whatsapp/notifications';
import { getCurrentRateToGnf } from '@/lib/exchangeRate';
import { ensureFactureForColis } from '@/modules/factures/factures.service';
import { facturerArriveeLot } from '@/modules/corridors/facturationLot';
import { AppError } from '@/lib/errors';
import { transportCourant } from '@/lib/corridorContexte';

export class LotError extends AppError {}

// Lot aérien (LOT-2026-00001) ou, dans l'onglet Maritime, conteneur groupé (CNT-2026-00001) : la
// voie vient de l'onglet ouvert (contexte de la requête), aérien par défaut
export async function createLot(input: { flightNumber?: string; numeroConteneur?: string; navire?: string } = {}) {
  const maritime = transportCourant() === 'MARITIME';
  return prisma.$transaction(async (tx) => {
    const lotNumber = maritime
      ? await nextSequenceNumber(tx, 'CONTENEUR', 'CNT')
      : await nextSequenceNumber(tx, 'LTA', 'LOT');
    return tx.lot.create({
      data: maritime
        ? {
            lotNumber,
            transport: 'MARITIME',
            numeroConteneur: input.numeroConteneur || null,
            navire: input.navire || null,
          }
        : { lotNumber, flightNumber: input.flightNumber || null },
    });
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
    // Un colis ne rejoint qu'un lot de sa voie (pas de colis aérien dans un conteneur)
    const assignes = await tx.colis.updateMany({
      where: { id: { in: colisIds }, deletedAt: null, transport: lot.transport },
      data: { lotId, status: 'ASSIGNE_LOT' },
    });
    if (assignes.count !== colisIds.length) {
      throw new LotError(
        lot.transport === 'MARITIME'
          ? 'Seuls des colis maritimes peuvent être mis dans un conteneur.'
          : 'Seuls des colis aériens peuvent être mis dans un lot aérien.',
      );
    }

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

  if (lot.transport === 'MARITIME')
    throw new LotError('Ce lot est un conteneur : saisissez son embarquement maritime.');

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

// Embarquement d'un conteneur : navire, n° de conteneur et de connaissement (BL), date de départ et
// durée de traversée (en jours) → arrivée estimée ; le conteneur et ses colis passent « en mer »
export async function setEmbarquementMaritime(
  lotId: string,
  input: { navire: string; numeroConteneur: string; numeroBl?: string; departureDate: Date; transitJours: number },
) {
  const lot = await prisma.lot.findFirst({ where: { id: lotId, deletedAt: null } });
  if (!lot) throw new LotError('Conteneur introuvable.', 404);
  if (lot.transport !== 'MARITIME') throw new LotError('Ce lot est aérien : saisissez son vol.');

  const estimatedArrival = new Date(input.departureDate.getTime() + input.transitJours * 24 * 60 * 60 * 1000);
  return prisma.lot.update({
    where: { id: lotId },
    data: {
      navire: input.navire,
      numeroConteneur: input.numeroConteneur,
      numeroBl: input.numeroBl || null,
      departureDate: input.departureDate,
      estimatedArrival,
      status: 'ENVOLE',
    },
  });
}

// Statuts d'un colis avant son arrivée à l'entrepôt de destination (les seuls que l'arrivée du lot
// fait passer à « disponible »)
export const STATUTS_AVANT_ENTREPOT = ['ENREGISTRE', 'ASSIGNE_LOT', 'ENVOLE', 'ARRIVE', 'EN_DEDOUANEMENT'] as const;

export async function updateLotStatus(lotId: string, status: LotStatus, userId?: string) {
  const lot = await prisma.lot.findFirst({ where: { id: lotId, deletedAt: null } });
  if (!lot) throw new LotError('Lot introuvable.', 404);

  const updatedLot = await prisma.lot.update({ where: { id: lotId }, data: { status } });

  // Le passage du lot en entrepôt propage le statut "disponible" à ses colis
  // (utilisé par le scan QR Agent Guinée — module Arrivée Madina) et déclenche
  // une notification WhatsApp groupée par client concerné.
  if (status === 'EN_ENTREPOT') {
    // Seuls les colis pas encore arrivés en entrepôt : un lot repassé en entrepôt (correction de
    // statut) ne doit jamais ramener un colis livré ou en livraison à « disponible », ni
    // renvoyer le message d'arrivée aux clients déjà prévenus
    const arrivants = new Set(
      (
        await prisma.colis.findMany({
          where: { lotId, deletedAt: null, status: { in: [...STATUTS_AVANT_ENTREPOT] } },
          select: { id: true },
        })
      ).map((c) => c.id),
    );
    await prisma.colis.updateMany({
      where: { id: { in: [...arrivants] } },
      data: { status: 'DISPONIBLE_ENTREPOT' },
    });

    // Hors Guinée : les colis sont prêts pour la livraison à domicile (module livraisons), sans
    // facture automatique ni message « arrivé à Madina » (circuit propre à l'entrepôt de Madina)
    // Conteneurs (voie maritime, Guinée comprise) : même circuit, facture maritime du corridor
    if (lot.corridor !== 'GN' || lot.transport === 'MARITIME') {
      // Facture par client à l'arrivée (une erreur, ex. Réglages incomplets, ne bloque pas le lot)
      if (userId) {
        await facturerArriveeLot(lotId, lot.corridor, userId, lot.transport).catch((err) =>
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
    for (const c of colisDuLot.filter((x) => arrivants.has(x.id))) {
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
