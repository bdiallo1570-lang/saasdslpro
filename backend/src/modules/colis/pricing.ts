import { Prisma, PricingCategory } from '@prisma/client';
import { prisma, TxClient } from '@/lib/prisma';
import { AppError } from '@/lib/errors';
import { corridorCourant } from '@/lib/corridorContexte';

export class PricingError extends AppError {}

// Retourne le tarif actif en vigueur pour une catégorie donnée (PERSONNALISE et GROS_VOLUME
// n'ont pas de tarif en base : leur prix est saisi à chaque colis).
// Les tarifs sont historisés (règle 3.5) : on prend le plus récent avec isActive=true.
export async function getActivePricingRule(
  categoryName: Exclude<PricingCategory, 'PERSONNALISE' | 'GROS_VOLUME'>,
  client: TxClient | typeof prisma = prisma,
) {
  // Corridor de la requête ; sans contexte (simulation publique du site), la Guinée — jamais le
  // dernier tarif saisi tous corridors confondus (11 EUR affichés comme 11 GNF)
  const rule = await client.pricingRule.findFirst({
    where: { categoryName, isActive: true, corridor: corridorCourant() ?? 'GN' },
    orderBy: { effectiveFrom: 'desc' },
  });

  if (!rule) {
    const corridor = corridorCourant();
    const nom = categoryName === 'STANDARD' ? 'Standard' : 'à risque';
    throw new PricingError(
      corridor && corridor !== 'GN'
        ? `Aucun tarif ${nom} pour cette destination : renseignez-le dans les Réglages du corridor.`
        : `Aucun tarif actif configuré pour la catégorie ${categoryName}.`,
    );
  }

  return rule;
}
