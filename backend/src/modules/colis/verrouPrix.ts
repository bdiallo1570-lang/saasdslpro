import { TxClient } from '@/lib/prisma';
import { PricingError } from './pricing';

// À appeler au début de la transaction qui change un colis. Les contrôles (« pas encore payé », « pas
// encore facturé ») sont faits avant ; un paiement ou une facture enregistrés entre-temps par un autre
// agent laisseraient sinon un montant qui ne correspond plus. Verrous : le colis (acomptes, émission
// de la facture), puis sa facture (paiements).
export async function verrouillerPrix(
  tx: TxClient,
  vu: { id: string; updatedAt: Date; factureId: string | null; corridorFactureId: string | null },
) {
  await tx.$queryRaw`SELECT id FROM colis WHERE id = ${vu.id} FOR UPDATE`;
  if (vu.factureId) await tx.$queryRaw`SELECT id FROM factures WHERE id = ${vu.factureId} FOR UPDATE`;
  const c = await tx.colis.findUniqueOrThrow({
    where: { id: vu.id },
    select: { updatedAt: true, factureId: true, corridorFactureId: true },
  });
  if (
    c.updatedAt.getTime() !== vu.updatedAt.getTime() ||
    c.factureId !== vu.factureId ||
    c.corridorFactureId !== vu.corridorFactureId
  ) {
    throw new PricingError('Ce colis vient d’être modifié par quelqu’un d’autre : actualisez la page.', 409);
  }
}

// Paiements enregistrés sur le colis (facture de la Guinée, acomptes et facture du corridor), sous verrou
export async function compterPaiements(
  tx: TxClient,
  c: { id: string; factureId: string | null; corridorFactureId: string | null },
) {
  const [guinee, corridor] = await Promise.all([
    c.factureId ? tx.paiement.count({ where: { factureId: c.factureId, deletedAt: null } }) : 0,
    tx.corridorPaiement.count({
      where: { OR: [{ colisId: c.id }, ...(c.corridorFactureId ? [{ factureId: c.corridorFactureId }] : [])] },
    }),
  ]);
  return guinee + corridor;
}
