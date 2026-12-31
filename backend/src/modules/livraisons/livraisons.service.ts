import type { CorridorCode, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { corridorCourant } from '@/lib/corridorContexte';
import { AppError } from '@/lib/errors';
import { sendDepartLivraison } from '@/lib/whatsapp/notifications';
import type { DepartInput, LivreInput } from './livraisons.schema';

// Livraison à domicile des corridors Europe, États-Unis et Canada (la Guinée garde le retrait à
// l'entrepôt de Madina). Parcours d'un colis : prêt à livrer (lot arrivé) → en livraison (remis à
// un transporteur, numéro de suivi, adresse, frais) → livré.
// Paiement avant livraison : un colis ne part que si sa facture (émise à l'arrivée du lot, voir
// corridors/facturationLot.ts) est soldée, ou si l'Admin a débloqué son départ (motif tracé).

export class LivraisonError extends AppError {}

const n = (v: Prisma.Decimal | number | null | undefined) => (v === null || v === undefined ? null : Number(v));

function corridorADomicile(): CorridorCode {
  const corridor = corridorCourant();
  if (!corridor || corridor === 'GN') {
    throw new LivraisonError('La livraison à domicile concerne l’Europe, les États-Unis et le Canada.');
  }
  return corridor;
}

// Départ autorisé : facture du colis soldée, ou déblocage manuel de l'Admin (motif tracé)
export function departAutorise(
  livraison: { debloqueeManuel: boolean } | null | undefined,
  facture: { status: string } | null | undefined,
) {
  return facture?.status === 'PAYEE' || !!livraison?.debloqueeManuel;
}

export const ETATS_LIVRAISON = {
  a_livrer: ['DISPONIBLE_ENTREPOT'],
  en_livraison: ['EN_LIVRAISON'],
  livre: ['LIVRE'],
} as const;
export type EtatLivraison = keyof typeof ETATS_LIVRAISON;

export async function listLivraisons(etat: EtatLivraison) {
  corridorADomicile();
  const colis = await prisma.colis.findMany({
    where: { deletedAt: null, status: { in: [...ETATS_LIVRAISON[etat]] } },
    include: {
      client: true,
      livraison: true,
      lot: { select: { lotNumber: true } },
      corridorFacture: {
        select: { id: true, numero: true, status: true, totalTtc: true, paiements: { select: { montant: true } } },
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 300,
  });
  return colis.map((c) => ({
    id: c.id,
    trackingId: c.trackingId,
    description: c.description,
    poidsReelKg: Number(c.poidsReelKg),
    montantEstime: Number(c.montantEstime),
    currency: c.currency,
    status: c.status,
    lotNumber: c.lot?.lotNumber ?? null,
    client: {
      id: c.client.id,
      fullName: c.client.fullName,
      clientCode: c.client.clientCode,
      telephone: c.client.phoneWhatsapp || c.client.phoneGn || c.client.phoneCn,
      adresse: c.client.address,
    },
    departAutorise: departAutorise(c.livraison, c.corridorFacture),
    facture: c.corridorFacture
      ? {
          id: c.corridorFacture.id,
          numero: c.corridorFacture.numero,
          status: c.corridorFacture.status,
          totalTtc: Number(c.corridorFacture.totalTtc),
          paye: c.corridorFacture.paiements.reduce((s, p) => s + Number(p.montant), 0),
        }
      : null,
    livraison: c.livraison
      ? {
          transporteur: c.livraison.transporteur,
          numeroSuivi: c.livraison.numeroSuivi,
          adresse: c.livraison.adresse,
          frais: n(c.livraison.frais),
          devise: c.livraison.devise,
          debloqueeManuel: c.livraison.debloqueeManuel,
          deblocageMotif: c.livraison.deblocageMotif,
          departAt: c.livraison.departAt,
          livreAt: c.livraison.livreAt,
          note: c.livraison.note,
        }
      : null,
  }));
}

// Forfait et transporteurs du corridor, proposés à l'agent au moment du départ
export async function reglagesLivraison() {
  const corridor = corridorADomicile();
  const p = await prisma.corridorProfil.findUniqueOrThrow({
    where: { code: corridor },
    select: { fraisLivraison: true, transporteurs: true, devise: true },
  });
  return { fraisLivraison: n(p.fraisLivraison), transporteurs: p.transporteurs, devise: p.devise };
}

async function colisDuCorridor(colisId: string) {
  const colis = await prisma.colis.findFirst({
    where: { id: colisId, deletedAt: null },
    include: { client: true, livraison: true, corridorFacture: { select: { status: true } } },
  });
  if (!colis) throw new LivraisonError('Colis introuvable.', 404);
  return colis;
}

export async function debloquer(colisId: string, motif: string, userId: string) {
  const corridor = corridorADomicile();
  const colis = await colisDuCorridor(colisId);
  if (colis.status === 'LIVRE') throw new LivraisonError('Ce colis a déjà été livré.');
  const maintenant = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.livraisonDomicile.upsert({
      where: { colisId },
      create: {
        colisId,
        corridor,
        debloqueeManuel: true,
        deblocageMotif: motif,
        deblocageParId: userId,
        deblocageAt: maintenant,
      },
      update: { debloqueeManuel: true, deblocageMotif: motif, deblocageParId: userId, deblocageAt: maintenant },
    });
    await tx.auditLog.create({
      data: {
        userId,
        action: 'livraison:deblocage',
        entityType: 'Colis',
        entityId: colisId,
        reason: motif,
        metadata: { trackingId: colis.trackingId },
      },
    });
  });
  return { ok: true };
}

export async function depart(colisId: string, input: DepartInput, userId: string) {
  const corridor = corridorADomicile();
  const colis = await colisDuCorridor(colisId);
  if (colis.status !== 'DISPONIBLE_ENTREPOT') {
    throw new LivraisonError(
      'Le colis doit être prêt à livrer (son lot doit être arrivé) avant de partir en livraison.',
    );
  }
  if (!departAutorise(colis.livraison, colis.corridorFacture)) {
    throw new LivraisonError(
      'Paiement requis avant la livraison : la facture doit être soldée, ou le départ débloqué par l’Admin.',
      403,
    );
  }
  const profil = await prisma.corridorProfil.findUniqueOrThrow({
    where: { code: corridor },
    select: { devise: true, transporteurs: true },
  });
  const transporteur = input.transporteur.trim();
  const connu = profil.transporteurs.some((t) => t.toLowerCase() === transporteur.toLowerCase());

  await prisma.$transaction(async (tx) => {
    // Fiche de livraison créée ici si le colis part sur facture payée (sans déblocage préalable)
    const depart = {
      transporteur,
      numeroSuivi: input.numeroSuivi || null,
      adresse: input.adresse,
      frais: input.frais ?? null,
      devise: profil.devise,
      departAt: new Date(),
      departParId: userId,
    };
    await tx.livraisonDomicile.upsert({
      where: { colisId },
      create: { colisId, corridor, ...depart },
      update: depart,
    });
    const { count } = await tx.colis.updateMany({ where: { id: colisId, status: 'DISPONIBLE_ENTREPOT' }, data: { status: 'EN_LIVRAISON' } });
    if (count === 0) throw new LivraisonError('Ce colis vient déjà d’être mis à jour : actualisez la page.', 409);
    // Nouveau transporteur : ajouté à la liste du corridor pour les prochains envois
    if (!connu) {
      await tx.corridorProfil.update({
        where: { code: corridor },
        data: { transporteurs: [...profil.transporteurs, transporteur] },
      });
    }
    await tx.auditLog.create({
      data: {
        userId,
        action: 'livraison:depart',
        entityType: 'Colis',
        entityId: colisId,
        metadata: {
          trackingId: colis.trackingId,
          transporteur,
          numeroSuivi: input.numeroSuivi || null,
          frais: input.frais ?? null,
        },
      },
    });
  });

  const phone = colis.client.phoneWhatsapp || colis.client.phoneGn;
  if (phone) {
    sendDepartLivraison(colis.client.id, phone, colis.trackingId, transporteur, input.numeroSuivi).catch((err) =>
      console.error('Échec message WhatsApp de départ en livraison :', err),
    );
  }
  return { ok: true };
}

export async function livrer(colisId: string, input: LivreInput, userId: string) {
  corridorADomicile();
  const colis = await colisDuCorridor(colisId);
  if (colis.status !== 'EN_LIVRAISON') {
    throw new LivraisonError('Seul un colis en cours de livraison peut être marqué livré.');
  }
  await prisma.$transaction(async (tx) => {
    await tx.livraisonDomicile.update({
      where: { colisId },
      data: { livreAt: input.dateLivraison ?? new Date(), livreParId: userId, note: input.note || null },
    });
    const { count } = await tx.colis.updateMany({ where: { id: colisId, status: 'EN_LIVRAISON' }, data: { status: 'LIVRE' } });
    if (count === 0) throw new LivraisonError('Ce colis vient déjà d’être mis à jour : actualisez la page.', 409);
    await tx.auditLog.create({
      data: {
        userId,
        action: 'livraison:livre',
        entityType: 'Colis',
        entityId: colisId,
        metadata: { trackingId: colis.trackingId },
      },
    });
  });
  return { ok: true };
}
