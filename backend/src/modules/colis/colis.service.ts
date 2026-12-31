import { Currency } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { nextSequenceNumber } from '@/lib/sequence';
import { getVolumetricDivisor, getBillingMode } from '@/lib/settings';
import { computeVolumetricWeightKg, computeTaxableWeightKg } from '@/lib/weight';
import { getActivePricingRule, PricingError } from './pricing';
import { CreateColisInput } from './colis.schema';
import { sendConfirmationReception } from '@/lib/whatsapp/notifications';
import { ensureFactureForColis } from '@/modules/factures/factures.service';
import { proformaPourMessage } from '@/modules/corridors/proformaColis';
import { factureParCorridor, facturerColis } from '@/modules/corridors/facturationLot';
import { corridorCourant, transportCourant } from '@/lib/corridorContexte';
import { getProfil, getTarifs } from '@/modules/corridors/corridors.service';
import { cbmDuColis, prixMaritime, refusTarifM3 } from './volumeMaritime';
import { compterPaiements, verrouillerPrix } from './verrouPrix';

export { PricingError };

export async function createColis(input: CreateColisInput, createdByUserId: string) {
  // Voie de l'onglet ouvert : un colis reçu dans l'onglet Maritime est un colis maritime
  const maritime = transportCourant() === 'MARITIME';
  if (maritime !== (input.categorieTarif === 'MARITIME')) {
    throw new PricingError(
      maritime
        ? 'Un colis de l’onglet Maritime est facturé au m³ : catégorie « Maritime » attendue.'
        : 'La catégorie « Maritime » est réservée à l’onglet Maritime.',
    );
  }
  const nombrePieces = maritime ? (input.nombrePieces ?? 1) : 1;
  const cbm = maritime ? cbmDuColis(input) : null;
  if (maritime && cbm === null) {
    throw new PricingError('Indiquez le CBM du colis, ou ses trois dimensions pour le calculer.');
  }
  if (!maritime && !input.poidsReelKg) {
    throw new PricingError('Le poids réel doit être supérieur à 0.');
  }
  // Maritime : le poids n'entre pas dans le prix, il est facultatif (0 = non pesé)
  const poidsReelKg = input.poidsReelKg ?? 0;
  const [divisor, billingMode] = await Promise.all([getVolumetricDivisor(), getBillingMode()]);

  const poidsVolumetriqueKg =
    input.longueurCm && input.largeurCm && input.hauteurCm
      ? computeVolumetricWeightKg(input.longueurCm, input.largeurCm, input.hauteurCm, divisor) * nombrePieces
      : 0;

  const poidsTaxableKg = computeTaxableWeightKg(poidsReelKg, poidsVolumetriqueKg);
  const poidsFactureKg = billingMode === 'poids_taxable' ? poidsTaxableKg : poidsReelKg;

  const colis = await prisma.$transaction(async (tx) => {
    const client = await tx.client.findFirst({ where: { id: input.clientId, deletedAt: null } });
    if (!client) {
      throw new PricingError('Client introuvable.', 404);
    }

    let pricePerKg = 0;
    let pricingRuleId: string | null = null;
    // Devise du tarif appliqué (GNF pour la Guinée) : type de la base, pas une liste recopiée
    let currency: Currency;
    let maritimePrix: { volume: number; volumeFacture: number; montant: number } | null = null;

    if (maritime) {
      const corridor = corridorCourant() ?? 'GN';
      const [profil, tarifs] = await Promise.all([getProfil(corridor), getTarifs(corridor)]);
      if (!tarifs.maritimeM3) {
        throw new PricingError('Aucun tarif maritime pour cette destination : renseignez-le dans les Réglages.');
      }
      const volume = cbm!;
      const minimum = profil.minimumM3 === null ? null : Number(profil.minimumM3);
      if (input.tarifM3) {
        const refus = refusTarifM3(input.tarifM3, tarifs.maritimeM3, profil.devise);
        if (refus) throw new PricingError(refus);
      }
      maritimePrix = { volume, ...prixMaritime(volume, minimum, input.tarifM3 ?? tarifs.maritimeM3) };
      currency = profil.devise;
    } else if (input.categorieTarif === 'PERSONNALISE') {
      if (!input.tarifManuelParKg || !input.motifTarifManuel) {
        throw new PricingError('Un tarif manuel et un motif sont requis pour la catégorie personnalisée.');
      }
      // Cas exceptionnel : on rattache tout de même au tarif STANDARD en vigueur pour la
      // traçabilité de la ligne, mais le prix appliqué est le tarif manuel saisi.
      const standardRule = await getActivePricingRule('STANDARD', tx);
      pricingRuleId = standardRule.id;
      pricePerKg = input.tarifManuelParKg;
      currency = standardRule.currency;

      await tx.auditLog.create({
        data: {
          userId: createdByUserId,
          action: 'colis:tarif_manuel',
          entityType: 'Colis',
          reason: input.motifTarifManuel,
          metadata: { tarifManuelParKg: input.tarifManuelParKg },
        },
      });
    } else if (input.categorieTarif === 'GROS_VOLUME') {
      // Gros client : l'agent saisit le prix au kilo négocié. C'est une réduction, il ne peut
      // donc pas dépasser le tarif Standard en vigueur (auquel la ligne reste rattachée).
      if (!input.tarifManuelParKg) {
        throw new PricingError('Indiquez le prix négocié au kilo pour le tarif Gros volume.');
      }
      const standardRule = await getActivePricingRule('STANDARD', tx);
      if (input.tarifManuelParKg > Number(standardRule.pricePerKg)) {
        throw new PricingError(
          `Le prix Gros volume ne peut pas dépasser le tarif Standard (${Number(standardRule.pricePerKg)} ${standardRule.currency}/kg).`,
        );
      }
      pricingRuleId = standardRule.id;
      pricePerKg = input.tarifManuelParKg;
      currency = standardRule.currency;
    } else {
      const rule = await getActivePricingRule(input.categorieTarif, tx);
      pricingRuleId = rule.id;
      pricePerKg = Number(rule.pricePerKg);
      currency = rule.currency;
    }

    // Règle 3.1 : facturation selon mode_facturation (par défaut POIDS RÉEL, ou POIDS TAXABLE) ;
    // colis maritime : au m³
    const montantEstime = maritimePrix ? maritimePrix.montant : poidsFactureKg * pricePerKg;

    // Numérotation propre à chaque voie : DSL-… pour l'aérien, MAR-… pour le maritime
    const trackingId = maritime
      ? await nextSequenceNumber(tx, 'COLIS_MARITIME', 'MAR')
      : await nextSequenceNumber(tx, 'COLIS', 'DSL');

    const created = await tx.colis.create({
      data: {
        trackingId,
        clientId: input.clientId,
        description: input.description,
        poidsReelKg,
        longueurCm: input.longueurCm ?? null,
        largeurCm: input.largeurCm ?? null,
        hauteurCm: input.hauteurCm ?? null,
        nombrePieces,
        poidsVolumetriqueKg,
        poidsTaxableKg,
        categorieTarif: input.categorieTarif,
        pricingRuleId,
        ...(maritimePrix
          ? {
              transport: 'MARITIME' as const,
              volumeM3: maritimePrix.volume,
              volumeFactureM3: maritimePrix.volumeFacture,
            }
          : {}),
        montantEstime,
        currency,
        photos: input.photos ?? undefined,
        createdByUserId,
        dateReception: input.dateReception ?? null,
      },
      include: { client: true },
    });

    // Trace pour le fil d'actualité transversal (Admin/Agent Chine/Agent Guinée) — la
    // seule trace de création existante auparavant était limitée au cas tarif manuel.
    await tx.auditLog.create({
      data: {
        userId: createdByUserId,
        action: 'colis:cree',
        entityType: 'Colis',
        entityId: created.id,
        metadata: {
          trackingId: created.trackingId,
          ...(input.dateReception ? { dateReceptionManuelle: input.dateReception } : {}),
          // Prix négocié tracé au journal (qui l'a accordé, à quel prix)
          ...(input.categorieTarif === 'GROS_VOLUME' ? { tarifGrosVolumeParKg: pricePerKg } : {}),
          ...(maritime && input.tarifM3 ? { tarifAccordeM3: input.tarifM3 } : {}),
        },
      },
    });

    return created;
  });

  const phone = colis.client.phoneWhatsapp || colis.client.phoneGn;
  if (phone) {
    // Sans proforma (erreur imprévue), la confirmation part quand même
    proformaPourMessage(colis)
      .catch((err) => {
        console.error('Proforma indisponible pour', colis.trackingId, err);
        return undefined;
      })
      .then((proforma) =>
        sendConfirmationReception(
          colis.client.id,
          phone,
          colis.trackingId,
          Number(colis.montantEstime),
          colis.currency,
          proforma,
        ),
      )
      .catch((err) => console.error('Échec envoi confirmation WhatsApp :', err));
  }

  return colis;
}

export async function getColisByTrackingId(trackingId: string) {
  return prisma.colis.findFirst({
    where: { trackingId, deletedAt: null },
    include: {
      client: true,
      lot: true,
      facture: { include: { paiements: { where: { deletedAt: null } } } },
      // Corridors Europe, États-Unis, Canada : facture du corridor et acomptes (statut de paiement)
      corridorFacture: { select: { status: true, totalTtc: true, paiements: { select: { montant: true } } } },
      acomptesCorridor: { where: { factureId: null }, select: { montant: true } },
    },
  });
}

export async function listColis(params: { lotId?: string; clientId?: string; status?: string | string[] }) {
  const statusFilter = Array.isArray(params.status)
    ? { status: { in: params.status as never[] } }
    : params.status
      ? { status: params.status as never }
      : {};

  const colis = await prisma.colis.findMany({
    where: {
      deletedAt: null,
      ...(params.lotId ? { lotId: params.lotId } : {}),
      ...(params.clientId ? { clientId: params.clientId } : {}),
      ...statusFilter,
    },
    include: {
      client: true,
      facture: { include: { paiements: { where: { deletedAt: null } } } },
      // Corridors Europe, États-Unis, Canada : facture du corridor et acomptes (statut de paiement)
      corridorFacture: { select: { status: true, totalTtc: true, paiements: { select: { montant: true } } } },
      acomptesCorridor: { where: { factureId: null }, select: { montant: true } },
    },
  });

  // Tri par date de réception effective (dateReception si saisie manuellement, sinon createdAt)
  // — Prisma ne sait pas trier nativement sur un COALESCE de deux colonnes.
  return colis.sort((a, b) => dateReceptionEffective(b).getTime() - dateReceptionEffective(a).getTime());
}

function dateReceptionEffective(colis: { dateReception: Date | null; createdAt: Date }): Date {
  return colis.dateReception ?? colis.createdAt;
}

const STATUTS_MODIFIABLES_MANUELLEMENT = [
  'ENREGISTRE',
  'ASSIGNE_LOT',
  'ENVOLE',
  'ARRIVE',
  'EN_DEDOUANEMENT',
  'DISPONIBLE_ENTREPOT',
] as const;

// Mise à jour manuelle de statut depuis les pills du Dashboard Financier et depuis l'écran de
// contrôle Agent Guinée. LIVRE est exclu délibérément : la transition vers "livré" reste
// réservée au flux de scan/livraison dédié (marquerColisLivre) qui vérifie le verrou entrepôt
// lié au paiement (règle 3.4 GEMINI.md) — contourner ce contrôle via un simple update de statut
// casserait cette règle non négociable.
export async function updateColisStatus(trackingId: string, status: string, userId: string) {
  if (!(STATUTS_MODIFIABLES_MANUELLEMENT as readonly string[]).includes(status)) {
    throw new PricingError(
      'Ce statut ne peut pas être appliqué ici — utilisez le flux de scan/livraison pour marquer un colis livré.',
      400,
    );
  }

  const colis = await prisma.colis.findFirst({ where: { trackingId, deletedAt: null } });
  if (!colis) {
    throw new PricingError('Colis introuvable.', 404);
  }

  // Interdit tout retour en arrière ou saut : seule la progression vers l'étape suivante (ou
  // le statut déjà atteint, no-op) est autorisée. Évite qu'un colis déjà facturé/en entrepôt
  // soit accidentellement remis à un statut antérieur via un appel API direct.
  const currentIndex = STATUTS_MODIFIABLES_MANUELLEMENT.indexOf(
    colis.status as (typeof STATUTS_MODIFIABLES_MANUELLEMENT)[number],
  );
  const targetIndex = STATUTS_MODIFIABLES_MANUELLEMENT.indexOf(
    status as (typeof STATUTS_MODIFIABLES_MANUELLEMENT)[number],
  );
  if (currentIndex !== -1 && targetIndex < currentIndex) {
    throw new PricingError(`Impossible de revenir en arrière : le colis est déjà au statut « ${colis.status} ».`, 400);
  }

  // Colis réglé par les documents du corridor (hors Guinée, ou maritime) : disponible à l'entrepôt, il
  // doit avoir sa facture, sinon sa sortie serait bloquée même payée. Émise avant le changement de
  // statut : si elle est impossible, l'équipe voit pourquoi.
  if (status === 'DISPONIBLE_ENTREPOT' && factureParCorridor(colis) && !colis.corridorFactureId) {
    await facturerColis(colis.id, userId);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.colis.update({
      where: { id: colis.id },
      data: { status: status as never },
      include: { client: true },
    });

    await tx.auditLog.create({
      data: {
        userId,
        action: 'colis:statut_modifie',
        entityType: 'Colis',
        entityId: colis.id,
        metadata: { trackingId, ancienStatut: colis.status, nouveauStatut: status },
      },
    });

    // Facturation automatique 1 colis = 1 facture (module Agent Guinée) — dès que le colis
    // arrive à Conakry, il devient facturable/payable, indépendamment du dédouanement.
    // Guinée seulement : les factures des autres corridors (TVA, mentions légales) viennent ensuite.
    // Dès « arrivé » et au-delà : un colis passé directement à une étape suivante est facturé aussi.
    if (targetIndex >= STATUTS_MODIFIABLES_MANUELLEMENT.indexOf('ARRIVE') && !factureParCorridor(colis)) {
      await ensureFactureForColis(colis.id, tx);
    }

    return updated;
  });
}

// Modification du prix par l'Agent Chine (ou l'Admin), tracée dans AuditLog avec motif
// obligatoire. Verrouillé dès qu'un paiement a été enregistré sur le colis — le montant payé
// est figé au taux du moment, le modifier après coup rendrait le solde client incohérent sans
// logique de remboursement (hors scope). Resynchronise Facture.montantTotal et
// Client.outstandingBalance dans la même transaction si une facture existe déjà (colis ARRIVE),
// pour ne jamais laisser Colis/Facture/Client diverger (aucune de ces valeurs n'est recalculée
// automatiquement ailleurs dans le système).
export async function updateColisPrice(trackingId: string, nouveauMontant: number, motif: string, userId: string) {
  const colis = await prisma.colis.findFirst({
    where: { trackingId, deletedAt: null },
    include: {
      facture: { include: { paiements: { where: { deletedAt: null } } } },
      corridorFacture: { select: { paiements: { select: { id: true } } } },
      acomptesCorridor: { select: { id: true } },
    },
  });
  if (!colis) {
    throw new PricingError('Colis introuvable.', 404);
  }

  // Corridors : un acompte ou un paiement de la facture du corridor verrouille aussi le prix
  const payeCorridor = colis.acomptesCorridor.length > 0 || (colis.corridorFacture?.paiements.length ?? 0) > 0;
  if ((colis.facture && colis.facture.paiements.length > 0) || payeCorridor) {
    throw new PricingError('Impossible de modifier le prix : un paiement a déjà été enregistré sur ce colis.', 409);
  }

  if (colis.corridorFactureId) {
    throw new PricingError('La facture de ce colis est déjà émise : corrigez le montant sur la facture.', 409);
  }

  const ancienMontant = Number(colis.montantEstime);
  const delta = nouveauMontant - ancienMontant;

  return prisma.$transaction(async (tx) => {
    await verrouillerPrix(tx, colis);
    if ((await compterPaiements(tx, colis)) > 0) {
      throw new PricingError('Impossible de modifier le prix : un paiement vient d’être enregistré sur ce colis.', 409);
    }
    await tx.colis.update({
      where: { id: colis.id },
      data: { montantEstime: nouveauMontant },
    });

    if (colis.factureId) {
      // La facture peut en théorie couvrir plusieurs colis (createFacture accepte un tableau) —
      // on ajuste son montantTotal du delta plutôt que de l'écraser avec le seul nouveau prix
      // de ce colis, pour ne pas effacer la contribution des autres colis de la même facture.
      await tx.facture.update({
        where: { id: colis.factureId },
        data: { montantTotal: { increment: delta } },
      });
      await tx.client.update({
        where: { id: colis.clientId },
        data: { outstandingBalance: { increment: delta } },
      });
    }

    await tx.auditLog.create({
      data: {
        userId,
        action: 'colis:prix_modifie',
        entityType: 'Colis',
        entityId: colis.id,
        reason: motif,
        metadata: { trackingId, ancienMontant, nouveauMontant, currency: colis.currency },
      },
    });

    // Recharge avec la facture+paiements à jour pour que presentColis puisse recalculer
    // montantDuGnf/resteAPayerGnf/statutPaiement dans la réponse immédiate (sinon le frontend
    // affiche des valeurs de paiement obsolètes jusqu'au prochain rafraîchissement).
    return tx.colis.findUniqueOrThrow({
      where: { id: colis.id },
      include: { client: true, facture: { include: { paiements: { where: { deletedAt: null } } } } },
    });
  });
}
