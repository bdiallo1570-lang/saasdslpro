import { z } from 'zod';

// Entrées de la livraison à domicile (Europe, États-Unis, Canada)

export const deblocageSchema = z.object({
  motif: z
    .string({ required_error: 'Indiquez le motif du déblocage.' })
    .trim()
    .min(5, 'Indiquez le motif du déblocage (5 caractères au moins).')
    .max(500),
});

export const departSchema = z.object({
  transporteur: z
    .string({ required_error: 'Indiquez le transporteur.' })
    .trim()
    .min(2, 'Indiquez le transporteur.')
    .max(80),
  numeroSuivi: z.string().trim().max(80).optional(),
  adresse: z
    .string({ required_error: 'Indiquez l’adresse de livraison.' })
    .trim()
    .min(5, 'Indiquez l’adresse de livraison.')
    .max(300),
  frais: z.coerce.number().min(0, 'Les frais ne peuvent pas être négatifs.').max(100_000).optional(),
});

export const livreSchema = z.object({
  // Pas de date future (un jour de marge pour les fuseaux horaires)
  dateLivraison: z.coerce
    .date()
    .refine((d) => d.getTime() <= Date.now() + 24 * 3600 * 1000, 'La date de livraison ne peut pas être dans le futur.')
    .optional(),
  note: z.string().trim().max(500).optional(),
});

export type DepartInput = z.infer<typeof departSchema>;
export type LivreInput = z.infer<typeof livreSchema>;
