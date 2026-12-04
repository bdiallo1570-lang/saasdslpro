import { z } from 'zod';
import { Currency } from '@prisma/client';

const CATEGORIES = [
  'DEDOUANEMENT',
  'TRANSPORT_AEROPORT_MADINA',
  'MANUTENTION',
  'STOCKAGE',
  'DOCUMENTATION',
  'DIVERS',
  // Corridors hors Guinée : transporteurs de la livraison à domicile
  'LIVRAISON_DOMICILE',
] as const;

export const createDepenseSchema = z.object({
  categorie: z.enum(CATEGORIES),
  libelle: z.string().trim().min(2, 'Le libellé est requis.'),
  montant: z.coerce.number().positive('Le montant doit être supérieur à 0.'),
  // Devise du lot : GNF en Guinée, devise du corridor ailleurs (contrôlé par le service)
  currency: z.nativeEnum(Currency).default('GNF'),
  tauxVersGnf: z.coerce.number().positive().optional(),
  dateDepense: z.coerce.date(),
  beneficiaire: z.string().trim().optional(),
  referenceRecu: z.string().trim().optional(),
  justificatifUrl: z.string().trim().optional(),
});

export type CreateDepenseInput = z.infer<typeof createDepenseSchema>;

export const updateDepenseSchema = createDepenseSchema;

export const depenseFiltersSchema = z.object({
  categorie: z.enum(CATEGORIES).optional(),
  dateDebut: z.coerce.date().optional(),
  dateFin: z.coerce.date().optional(),
});
