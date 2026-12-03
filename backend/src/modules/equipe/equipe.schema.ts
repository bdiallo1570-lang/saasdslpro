import { z } from 'zod';
import { ROLE_NAMES } from '@/config/roles';
import { motDePasseSolide } from '@/modules/auth/auth.schema';

// Comptes de l'équipe gérés par l'Admin (page Équipe). Les comptes clients, eux, se créent depuis
// le fichier client (espace client).

export const ROLES_EQUIPE = [
  ROLE_NAMES.ADMIN,
  ROLE_NAMES.AGENT_CHINE,
  ROLE_NAMES.AGENT_GUINEE,
  ROLE_NAMES.AGENT_DESTINATION,
  ROLE_NAMES.CAISSIER,
] as const;

const corridor = z.enum(['GN', 'EU', 'US', 'CA'], { errorMap: () => ({ message: 'Corridor inconnu.' }) });
const role = z.enum(ROLES_EQUIPE, { errorMap: () => ({ message: 'Rôle inconnu.' }) });
// Même règle que le changement de mot de passe (10 caractères, une lettre, un chiffre)
const motDePasse = motDePasseSolide;

// Agent destination : au moins un corridor hors Guinée (la Guinée a son rôle, l'Agent Guinée)
const rattachementValide = (v: { roleName?: string; corridors?: string[] }) =>
  v.roleName !== ROLE_NAMES.AGENT_DESTINATION ||
  ((v.corridors?.length ?? 0) > 0 && !v.corridors!.includes('GN'));
const messageRattachement = {
  message: 'Choisissez au moins un corridor hors Guinée pour cet agent (en Guinée : rôle Agent Guinée).',
  path: ['corridors'],
};

export const nouveauMembreSchema = z
  .object({
    fullName: z
      .string({ required_error: 'Indiquez le nom complet.' })
      .trim()
      .min(2, 'Indiquez le nom complet.')
      .max(120),
    phoneNumber: z
      .string({ required_error: 'Indiquez le numéro de téléphone.' })
      .trim()
      .min(6, 'Numéro de téléphone invalide.')
      .max(30),
    email: z
      .string()
      .trim()
      .max(150)
      .optional()
      .transform((v) => v || undefined)
      .pipe(z.string().email('Adresse email invalide.').optional()),
    roleName: role,
    corridors: z.array(corridor).max(4).default([]),
    motDePasse,
  })
  .refine(rattachementValide, messageRattachement);

export const modificationMembreSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Indiquez le nom complet.').max(120).optional(),
    roleName: role.optional(),
    corridors: z.array(corridor).max(4).optional(),
    isActive: z.boolean().optional(),
    motDePasse: motDePasse.optional(),
  })
  .refine(rattachementValide, messageRattachement);

export type NouveauMembreInput = z.infer<typeof nouveauMembreSchema>;
export type ModificationMembreInput = z.infer<typeof modificationMembreSchema>;
