import { z } from 'zod';

// Validation des entrées des corridors Europe, États-Unis et Canada (montants au centime)

export const METHODES_PAIEMENT = [
  'ESPECES',
  'VIREMENT',
  'CARTE',
  'CHEQUE',
  'INTERAC',
  'ZELLE',
  'MOBILE_MONEY',
  'AUTRE',
] as const;

export const corridorCodeSchema = z
  .string()
  .transform((v) => v.toUpperCase())
  // GN : documents financiers maritimes de la Guinée (en USD) ; l'aérien Guinée garde ses propres tables
  .pipe(z.enum(['GN', 'EU', 'US', 'CA'], { errorMap: () => ({ message: 'Corridor inconnu.' }) }));

export const transportSchema = z.enum(['AERIEN', 'MARITIME']);

const ligneSchema = z.object({
  type: z.enum(['AERIEN_STANDARD', 'AERIEN_SENSIBLE', 'AERIEN_GROS_VOLUME', 'MARITIME', 'DEDOUANEMENT', 'LIBRE']),
  quantite: z.coerce.number().positive('La quantité doit être supérieure à 0.'),
  libelle: z.string().trim().max(200).optional(),
  unite: z.string().trim().max(20).optional(),
  prixUnitaire: z.coerce.number().min(0).optional(),
});

const base = {
  clientId: z.string().uuid('Client invalide.'),
  remise: z.coerce.number().min(0, 'La remise ne peut pas être négative.').default(0),
  note: z.string().trim().max(1000).optional(),
  lignes: z.array(ligneSchema).min(1, 'Ajoutez au moins une ligne.').max(50),
};

export const devisCorridorSchema = z.object({
  ...base,
  // Voie du document : aérien (au kilo) par défaut, maritime (au m³) depuis la section Maritime
  transport: transportSchema.default('AERIEN'),
  // Fin de validité ; 15 jours par défaut
  validUntil: z.coerce.date().optional(),
});

export const factureCorridorSchema = z.object({
  ...base,
  // Ignoré pour une facture issue d'un devis : elle reprend la voie du devis
  transport: transportSchema.default('AERIEN'),
  // Facture issue d'un devis accepté : reprend ses prix catalogue
  devisId: z.string().uuid().optional(),
  dateEcheance: z.coerce.date().optional(),
});

// Modification tracée d'une facture émise : tous les champs, plus un motif obligatoire
export const modificationFactureSchema = z.object({
  ...base,
  dateEcheance: z.coerce.date().optional(),
  motif: z
    .string({ required_error: 'Indiquez le motif de la modification.' })
    .trim()
    .min(5, 'Indiquez le motif de la modification (5 caractères au moins).')
    .max(500),
});

export const statutDevisSchema = z.object({
  status: z.enum(['BROUILLON', 'ENVOYE', 'ACCEPTE', 'REFUSE']),
});

export const annulationSchema = z.object({
  motif: z.string().trim().min(5, 'Indiquez le motif de l’annulation (5 caractères au moins).').max(500),
});

export const paiementCorridorSchema = z.object({
  montant: z.coerce.number().positive('Le montant doit être supérieur à 0.'),
  methode: z.enum(METHODES_PAIEMENT),
  reference: z.string().trim().max(100).optional(),
  // Pas de date future (contrôle à chaque requête, pas figé au démarrage du serveur ; un jour de
  // marge pour les fuseaux horaires de l'Europe et de l'Amérique du Nord)
  datePaiement: z.coerce
    .date()
    .refine((d) => d.getTime() <= Date.now() + 24 * 3600 * 1000, 'La date du paiement ne peut pas être dans le futur.')
    .optional(),
  commentaire: z.string().trim().max(500).optional(),
});

const texte = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

export const profilSchema = z.object({
  raisonSociale: z.string().trim().min(2, 'Indiquez la raison sociale.').max(150),
  adresse: texte(300),
  numeroEntreprise: texte(60),
  numeroTva: texte(60),
  tauxTva: z.coerce.number().min(0, 'Taux de taxe invalide.').max(100, 'Taux de taxe invalide.'),
  libelleTaxe: z.string().trim().min(2, 'Indiquez le nom de la taxe (ex. TVA).').max(30),
  mentionSansTva: texte(200),
  coordonneesBancaires: texte(300),
  conditionsPaiement: texte(600),
  mentionsLegales: texte(300),
  whatsapp: texte(30),
  email: z
    .string()
    .trim()
    .max(150)
    .optional()
    .transform((v) => v || null)
    .pipe(z.string().email('Adresse email invalide.').nullable()),
});

export const tarifSchema = z.object({
  // DEDOUANEMENT : au m³ ; pour la Guinée il est saisi en GNF et converti en USD au taux du jour
  type: z.enum(['AERIEN_STANDARD', 'AERIEN_SENSIBLE', 'MARITIME', 'DEDOUANEMENT']),
  prix: z.coerce.number().positive('Le prix doit être supérieur à 0.').max(1_000_000),
});

export type DevisCorridorInput = z.infer<typeof devisCorridorSchema>;
export type FactureCorridorInput = z.infer<typeof factureCorridorSchema>;
export type ModificationFactureInput = z.infer<typeof modificationFactureSchema>;
export type PaiementCorridorInput = z.infer<typeof paiementCorridorSchema>;
export type ProfilInput = z.infer<typeof profilSchema>;

// Livraison à domicile : forfait par colis (vide = aucun forfait) et transporteurs proposés
export const livraisonReglagesSchema = z.object({
  fraisLivraison: z.coerce.number().min(0, 'Le forfait ne peut pas être négatif.').max(100_000).nullable(),
  transporteurs: z.array(z.string().trim().min(2, 'Nom de transporteur trop court.').max(80)).max(30),
});
export type LivraisonReglagesInput = z.infer<typeof livraisonReglagesSchema>;

// Voie maritime : volume minimum facturé par colis (m³ ; vide = pas de minimum)
export const minimumM3Schema = z.object({
  minimumM3: z.coerce
    .number()
    .positive('Le minimum doit être supérieur à 0.')
    .max(10, 'Le minimum ne peut pas dépasser 10 m³.')
    .nullable(),
});

// Page publique du corridor : pays couverts, délais annoncés, moyens de paiement acceptés
export const pagePubliqueSchema = z.object({
  couverture: texte(120),
  delaiAerien: texte(60),
  delaiMaritime: texte(60),
  moyensPaiement: z.array(z.enum(METHODES_PAIEMENT)).max(METHODES_PAIEMENT.length),
});
export type PagePubliqueInput = z.infer<typeof pagePubliqueSchema>;

// Dépense de la voie maritime (par période, sans conteneur) ; `enGnf` : Guinée, montant payé en GNF
// et converti dans la devise des documents au taux du jour
export const depenseMaritimeSchema = z.object({
  categorie: z.enum([
    'FRET_MARITIME',
    'DEDOUANEMENT',
    'TRANSPORT_PORT',
    'MANUTENTION',
    'STOCKAGE',
    'DOCUMENTATION',
    'DIVERS',
  ]),
  libelle: z.string().trim().min(2, 'Indiquez le libellé de la dépense.').max(200),
  montant: z.coerce.number().positive('Le montant doit être supérieur à 0.').max(1_000_000_000),
  enGnf: z.boolean().optional(),
  dateDepense: z.coerce
    .date()
    .refine(
      (d) => d.getTime() <= Date.now() + 24 * 3600 * 1000,
      'La date de la dépense ne peut pas être dans le futur.',
    ),
  beneficiaire: z.string().trim().max(150).optional(),
  referenceRecu: z.string().trim().max(100).optional(),
});
export type DepenseMaritimeInput = z.infer<typeof depenseMaritimeSchema>;
