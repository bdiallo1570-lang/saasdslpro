import { Router } from 'express';
import { prisma } from '@/lib/prisma';
import { asyncHandler } from '@/lib/asyncHandler';
import { getPrixMaritimeUsdM3 } from '@/lib/settings';
import { getTarifs } from '@/modules/corridors/corridors.service';

import { consultationPubliqueLimiter } from '@/middleware/antiSpam';

export const pricingRouter = Router();

// Catégories publiées sur la landing (le tarif PERSONNALISE, négocié au cas par cas, ne l'est pas)
const PUBLIC_CATEGORIES = ['STANDARD', 'RISQUE'] as const;

// Public : la landing affiche le tarif au kilo avant toute connexion. On renvoie, pour chaque
// catégorie publique, le tarif actif le plus récent — le même que celui appliqué aux colis
// (voir getActivePricingRule dans colis/pricing.ts), pour que le site ne soit jamais en retard
// sur un changement de prix.
pricingRouter.get(
  '/',
  consultationPubliqueLimiter,
  asyncHandler(async (_req, res) => {
    const rules = await Promise.all(
      PUBLIC_CATEGORIES.map((categoryName) =>
        // Tarifs de la Guinée (en GNF) : les tarifs des autres corridors vivent dans la même table
        // et sont publiés par GET /pricing/corridors
        prisma.pricingRule.findFirst({
          where: { categoryName, isActive: true, corridor: 'GN' },
          orderBy: { effectiveFrom: 'desc' },
          select: { categoryName: true, label: true, pricePerKg: true, currency: true, effectiveFrom: true },
        }),
      ),
    );
    const data = rules
      .filter((rule): rule is NonNullable<typeof rule> => rule !== null)
      .map((rule) => ({ ...rule, pricePerKg: Number(rule.pricePerKg) }));
    // Prix maritime au m³ (USD) à côté de la liste, pour ne pas changer la forme de `data`
    // (tarifs au kilo) déjà lue par le site.
    const maritime = await getPrixMaritimeUsdM3();
    return res.status(200).json({ success: true, data, error: null, maritimeUsdM3: maritime });
  }),
);

// Public : destinations Europe, États-Unis et Canada présentées sur le site (cartes de l'accueil et
// page de chaque corridor), avec leurs prix lus dans les tarifs actifs de chaque corridor (null tant
// que l'Admin ne les a pas saisis : le site affiche alors « Sur devis »). Sont publiés : nom, devise,
// contacts, prix, taxe, forfait et transporteurs de livraison, pays couverts, délais et moyens de
// paiement ; l'identité légale et les coordonnées bancaires restent privées.
pricingRouter.get(
  '/corridors',
  consultationPubliqueLimiter,
  asyncHandler(async (_req, res) => {
    // La Guinée a son propre profil (documents maritimes en USD) mais sa page publique reste GET /pricing
    const profils = await prisma.corridorProfil.findMany({
      where: { code: { not: 'GN' } },
      select: {
        code: true,
        nom: true,
        devise: true,
        whatsapp: true,
        email: true,
        tauxTva: true,
        libelleTaxe: true,
        fraisLivraison: true,
        transporteurs: true,
        couverture: true,
        delaiAerien: true,
        delaiMaritime: true,
        moyensPaiement: true,
      },
      orderBy: { code: 'asc' },
    });
    const data = await Promise.all(
      profils.map(async (p) => ({
        ...p,
        tauxTva: Number(p.tauxTva),
        fraisLivraison: p.fraisLivraison === null ? null : Number(p.fraisLivraison),
        ...(await getTarifs(p.code)),
      })),
    );
    return res.status(200).json({ success: true, data, error: null });
  }),
);
