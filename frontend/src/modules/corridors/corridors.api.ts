import { tr } from '@/lib/i18n';
import { apiClient, ApiResponse } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';

// Documents financiers des corridors Chine → Europe (EUR), Chine → États-Unis (USD) et Chine →
// Canada (CAD) : devis et proformas, factures, encaissements et reçus (voir backend
// modules/corridors). Montants au centime. Les montants affichés pendant la saisie sont un
// aperçu : le serveur recalcule tout.

export type CorridorCode = 'EU' | 'US' | 'CA';
// Documents financiers : les trois corridors, plus la Guinée pour sa voie maritime (en USD)
export type CodeFinance = CorridorCode | 'GN';
// Voie d'un document : section « Finance aérienne » (au kilo) ou « Finance maritime » (au m³)
export type Transport = 'AERIEN' | 'MARITIME';
export type LigneType =
  'AERIEN_STANDARD' | 'AERIEN_SENSIBLE' | 'AERIEN_GROS_VOLUME' | 'MARITIME' | 'DEDOUANEMENT' | 'LIBRE';
export type DevisStatus = 'BROUILLON' | 'ENVOYE' | 'ACCEPTE' | 'REFUSE';
export type FactureStatut = 'IMPAYEE' | 'PARTIELLE' | 'PAYEE' | 'ANNULEE';
export type Methode = 'ESPECES' | 'VIREMENT' | 'CARTE' | 'CHEQUE' | 'INTERAC' | 'ZELLE' | 'MOBILE_MONEY' | 'AUTRE';
export type TarifType = 'AERIEN_STANDARD' | 'AERIEN_SENSIBLE' | 'MARITIME';

export const CORRIDORS: { code: CorridorCode; label: string; devise: string }[] = [
  { code: 'EU', label: tr('Chine → Europe'), devise: 'EUR' },
  { code: 'US', label: tr('Chine → États-Unis'), devise: 'USD' },
  { code: 'CA', label: tr('Chine → Canada'), devise: 'CAD' },
];

export const CORRIDORS_FINANCE: { code: CodeFinance; label: string; devise: string }[] = [
  { code: 'GN', label: tr('Chine → Guinée'), devise: 'USD' },
  ...CORRIDORS,
];

export const LIGNE_LABELS: Record<LigneType, string> = {
  AERIEN_STANDARD: tr('Avion · Cargo Standard'),
  AERIEN_SENSIBLE: tr('Avion · Cargo Sensible'),
  AERIEN_GROS_VOLUME: tr('Avion · Gros volume (prix négocié)'),
  MARITIME: tr('Bateau · fret, dédouanement inclus (au m³)'),
  DEDOUANEMENT: tr('Dédouanement (au m³)'),
  LIBRE: tr('Ligne libre (livraison, emballage…)'),
};

// Lignes proposées selon la voie (mêmes règles que le serveur, corridors.calcul.ts)
export const LIGNES_PAR_TRANSPORT: Record<Transport, LigneType[]> = {
  AERIEN: ['AERIEN_STANDARD', 'AERIEN_SENSIBLE', 'AERIEN_GROS_VOLUME', 'LIBRE'],
  MARITIME: ['MARITIME', 'LIBRE'],
};

export const DEVIS_STATUS_LABELS: Record<DevisStatus, string> = {
  BROUILLON: tr('Brouillon'),
  ENVOYE: tr('Envoyé'),
  ACCEPTE: tr('Accepté'),
  REFUSE: tr('Refusé'),
};

export const FACTURE_STATUT_LABELS: Record<FactureStatut, string> = {
  IMPAYEE: tr('Impayée'),
  PARTIELLE: tr('Partiellement payée'),
  PAYEE: tr('Payée'),
  ANNULEE: tr('Annulée'),
};

export const METHODE_LABELS: Record<Methode, string> = {
  VIREMENT: tr('Virement'),
  CARTE: tr('Carte bancaire'),
  ESPECES: tr('Espèces'),
  CHEQUE: tr('Chèque'),
  INTERAC: tr('Virement Interac'),
  ZELLE: 'Zelle',
  MOBILE_MONEY: tr('Mobile money (Orange, Wave…)'),
  AUTRE: 'Autre',
};

export const TARIF_LABELS: Record<TarifType, string> = {
  AERIEN_STANDARD: tr('Avion · Cargo Standard (par kg)'),
  AERIEN_SENSIBLE: tr('Avion · Cargo Sensible (par kg)'),
  MARITIME: tr('Bateau · dédouanement inclus (par m³)'),
};

// « 1 234,50 EUR »
export function montant(v: number, devise: string): string {
  return `${formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${devise}`;
}

export interface Ligne {
  type: LigneType;
  libelle: string;
  quantite: number;
  unite: string;
  prixUnitaire: number;
  montant: number;
}

export interface LigneSaisie {
  type: LigneType;
  quantite: number;
  libelle?: string;
  unite?: string;
  prixUnitaire?: number;
}

interface ClientResume {
  id: string;
  nom: string;
  code: string;
  telephone: string | null;
  adresse: string | null;
}

interface Totaux {
  tauxTva: number;
  sousTotal: number;
  remise: number;
  totalHt: number;
  montantTva: number;
  totalTtc: number;
}

export interface DevisCorridor extends Totaux {
  id: string;
  corridor: CodeFinance;
  transport: Transport;
  devise: string;
  numero: string;
  numeroProforma: string;
  status: DevisStatus;
  expire: boolean;
  validUntil: string;
  note: string | null;
  createdAt: string;
  client: ClientResume;
  lignes: Ligne[];
  facture: { id: string; numero: string } | null;
}

export interface Paiement {
  id: string;
  numero: string;
  montant: number;
  devise: string;
  methode: Methode;
  reference: string | null;
  datePaiement: string;
  commentaire: string | null;
  createdAt: string;
}

export interface FactureCorridor extends Totaux {
  id: string;
  corridor: CodeFinance;
  transport: Transport;
  devise: string;
  numero: string;
  status: FactureStatut;
  dateEcheance: string | null;
  paye: number;
  reste: number;
  note: string | null;
  motifAnnulation: string | null;
  createdAt: string;
  client: ClientResume;
  devis: { id: string; numero: string } | null;
  lignes: Ligne[];
  paiements: Paiement[];
  // Colis couverts par la facture (émise à l'arrivée d'un lot)
  colis?: { id: string; trackingId: string }[];
  modifications: ModificationFacture[];
}

// État d'une facture avant / après une modification (historique)
export interface EtatFacture {
  client: { id: string; nom: string; code: string };
  lignes: { libelle: string; quantite: number; unite: string; prixUnitaire: number; montant: number }[];
  remise: number;
  totalHt: number;
  montantTva: number;
  totalTtc: number;
  dateEcheance: string | null;
  note: string | null;
}

export interface ModificationFacture {
  id: string;
  motif: string;
  auteur: string;
  createdAt: string;
  avant: EtatFacture;
  apres: EtatFacture;
}

export interface Profil {
  code: CodeFinance;
  nom: string;
  devise: string;
  fuseau: string;
  raisonSociale: string;
  adresse: string | null;
  numeroEntreprise: string | null;
  numeroTva: string | null;
  tauxTva: number;
  libelleTaxe: string;
  mentionSansTva: string | null;
  coordonneesBancaires: string | null;
  conditionsPaiement: string | null;
  mentionsLegales: string | null;
  whatsapp: string | null;
  email: string | null;
  // Livraison à domicile : forfait par colis (devise du corridor) et transporteurs proposés
  fraisLivraison: number | null;
  transporteurs: string[];
  // Voie maritime : volume minimum facturé par colis (m³ ; vide = pas de minimum)
  minimumM3: number | null;
  // Page publique du corridor sur le site : pays couverts, délais annoncés, moyens de paiement acceptés
  couverture: string | null;
  delaiAerien: string | null;
  delaiMaritime: string | null;
  moyensPaiement: Methode[];
}

export type ProfilSaisie = Omit<
  Profil,
  | 'code'
  | 'nom'
  | 'devise'
  | 'fuseau'
  | 'fraisLivraison'
  | 'transporteurs'
  | 'minimumM3'
  | 'couverture'
  | 'delaiAerien'
  | 'delaiMaritime'
  | 'moyensPaiement'
>;

export interface PagePubliqueSaisie {
  couverture: string;
  delaiAerien: string;
  delaiMaritime: string;
  moyensPaiement: Methode[];
}

export interface Tarifs {
  standardKg: number | null;
  sensibleKg: number | null;
  maritimeM3: number | null;
  // Seulement repris d'un ancien document : le dédouanement est désormais inclus dans maritimeM3
  dedouanementM3?: number | null;
}

export interface Journal {
  total: number;
  parMethode: Partial<Record<Methode, number>>;
  // facture vide : acompte versé avant la facture (colis concerné)
  paiements: (Paiement & {
    facture: { id: string; numero: string } | null;
    colis: { id: string; trackingId: string } | null;
    client: ClientResume;
  })[];
}

// Règlement d'un colis : facture (si émise à l'arrivée du lot) ou estimation, versements, reste
export interface ReglementColis {
  colis: { id: string; trackingId: string; transport?: Transport; client: ClientResume };
  devise: string;
  // Colis maritime : le fret comprend le dédouanement
  estimation: {
    fret: number;
    livraison: number;
    taxe: number;
    tauxTaxe: number;
    libelleTaxe: string;
    ttc: number;
  };
  facture: { id: string; numero: string; status: FactureStatut; totalTtc: number; paye: number; reste: number } | null;
  versements: (Paiement & { acompte: boolean })[];
  paye: number;
  reste: number;
}

export interface Encours {
  total: number;
  clients: { client: ClientResume; factures: number; reste: number }[];
}

const base = (code: CodeFinance) => `/corridors/${code}`;
const data = <T>(p: Promise<{ data: ApiResponse<T> }>) => p.then((r) => r.data.data as T);

export const getProfil = (c: CodeFinance) => data<Profil>(apiClient.get(`${base(c)}/profil`));
export const saveProfil = (c: CodeFinance, p: ProfilSaisie) => data<Profil>(apiClient.put(`${base(c)}/profil`, p));
export const getTarifs = (c: CodeFinance) => data<Tarifs>(apiClient.get(`${base(c)}/tarifs`));
export const setTarif = (c: CodeFinance, type: TarifType, prix: number) =>
  data<Tarifs>(apiClient.put(`${base(c)}/tarifs`, { type, prix }));
// Voie maritime : volume minimum facturé par colis (Admin)
export const setMinimumM3 = (c: CodeFinance, minimumM3: number | null) =>
  data<Profil>(apiClient.put(`${base(c)}/minimum-m3`, { minimumM3 }));

export const listDevis = (c: CodeFinance, params: { q?: string; statut?: string; transport?: Transport }) =>
  data<DevisCorridor[]>(apiClient.get(`${base(c)}/devis`, { params }));
export const saveDevis = (
  c: CodeFinance,
  input: {
    clientId: string;
    validUntil: string;
    remise: number;
    note?: string;
    lignes: LigneSaisie[];
    transport?: Transport;
  },
  id?: string,
) =>
  data<DevisCorridor>(id ? apiClient.put(`${base(c)}/devis/${id}`, input) : apiClient.post(`${base(c)}/devis`, input));
export const setDevisStatus = (c: CodeFinance, id: string, status: DevisStatus) =>
  data<DevisCorridor>(apiClient.patch(`${base(c)}/devis/${id}/statut`, { status }));
export const deleteDevis = (c: CodeFinance, id: string) => apiClient.delete(`${base(c)}/devis/${id}`);

export const listFactures = (c: CodeFinance, params: { q?: string; statut?: string; transport?: Transport }) =>
  data<FactureCorridor[]>(apiClient.get(`${base(c)}/factures`, { params }));
export const createFacture = (
  c: CodeFinance,
  input: {
    clientId: string;
    devisId?: string;
    dateEcheance?: string;
    remise: number;
    note?: string;
    lignes: LigneSaisie[];
    transport?: Transport;
  },
) => data<FactureCorridor>(apiClient.post(`${base(c)}/factures`, input));
// Modification tracée d'une facture émise (motif obligatoire)
export const modifierFacture = (
  c: CodeFinance,
  id: string,
  input: {
    clientId: string;
    dateEcheance?: string;
    remise: number;
    note?: string;
    lignes: LigneSaisie[];
    motif: string;
  },
) => data<FactureCorridor>(apiClient.put(`${base(c)}/factures/${id}`, input));
export const annulerFacture = (c: CodeFinance, id: string, motif: string) =>
  data<FactureCorridor>(apiClient.post(`${base(c)}/factures/${id}/annuler`, { motif }));
export const encaisser = (
  c: CodeFinance,
  factureId: string,
  input: { montant: number; methode: Methode; reference?: string; datePaiement?: string; commentaire?: string },
) => data<Paiement>(apiClient.post(`${base(c)}/factures/${factureId}/paiements`, input));

// Situation de paiement d'un colis, et acompte avant la facture (dès la réception à Guangzhou)
export const getReglementColis = (c: CodeFinance, colisId: string) =>
  data<ReglementColis>(apiClient.get(`${base(c)}/colis/${colisId}/reglement`));
export const verserAcompte = (
  c: CodeFinance,
  colisId: string,
  input: { montant: number; methode: Methode; reference?: string; datePaiement?: string; commentaire?: string },
) => data<Paiement>(apiClient.post(`${base(c)}/colis/${colisId}/acomptes`, input));

export const getJournal = (c: CodeFinance, params: { du?: string; au?: string; transport?: Transport }) =>
  data<Journal>(apiClient.get(`${base(c)}/paiements`, { params }));
export const getEncours = (c: CodeFinance, transport?: Transport) =>
  data<Encours>(apiClient.get(`${base(c)}/encours`, { params: { transport } }));

// Téléchargement d'un PDF (même principe que les devis Guinée). `chemin` : « factures/:id/pdf »…
export async function telechargerPdf(c: CodeFinance, chemin: string, nomFichier: string): Promise<void> {
  const res = await apiClient.get(`${base(c)}/${chemin}`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = nomFichier;
  link.click();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

// Affichage d'un PDF dans un nouvel onglet, sans le télécharger (le lecteur PDF du navigateur
// permet ensuite de l'enregistrer ou de l'imprimer). L'onglet est ouvert tout de suite, pendant le
// clic : ouvert après l'attente du réseau, il serait bloqué par le navigateur.
export async function voirPdf(c: CodeFinance, chemin: string): Promise<void> {
  const onglet = window.open('', '_blank');
  try {
    const res = await apiClient.get(`${base(c)}/${chemin}`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    if (onglet) onglet.location.href = url;
    else window.open(url, '_blank');
    // Le document reste lisible dans l'onglet ; l'adresse temporaire est libérée plus tard
    setTimeout(() => window.URL.revokeObjectURL(url), 10 * 60 * 1000);
  } catch (err) {
    onglet?.close();
    throw err;
  }
}

// Lignes dont le prix unitaire est saisi par l'agent (et non lu dans les tarifs en base)
export const prixSaisi = (t: LigneType) => t === 'LIBRE' || t === 'AERIEN_GROS_VOLUME';

// Aperçu du prix unitaire pendant la saisie (le serveur fait foi)
export function prixApercu(l: LigneSaisie, tarifs: Tarifs | null): number | null {
  if (prixSaisi(l.type)) return l.prixUnitaire ?? null;
  if (!tarifs) return null;
  return l.type === 'AERIEN_STANDARD'
    ? tarifs.standardKg
    : l.type === 'AERIEN_SENSIBLE'
      ? tarifs.sensibleKg
      : l.type === 'MARITIME'
        ? tarifs.maritimeM3
        : (tarifs.dedouanementM3 ?? null);
}

// ─── Bilan financier et clients du corridor ──────────────────────────────

export interface Bilan {
  devise: string;
  libelleTaxe: string;
  facture: { nombre: number; totalTtc: number; totalHt: number; taxes: number; annulees: number; payees: number };
  encaisse: { total: number; nombre: number; parMethode: Partial<Record<Methode, number>> };
  aEncaisser: { total: number; clients: number; top: { client: ClientResume; factures: number; reste: number }[] };
  devis: {
    nombre: number;
    enAttente: number;
    montantEnAttente: number;
    acceptes: number;
    tauxTransformation: number | null;
  };
  mois: { mois: string; facture: number; encaisse: number }[];
  dernieresFactures: {
    id: string;
    numero: string;
    status: FactureStatut;
    totalTtc: number;
    reste: number;
    client: string;
    createdAt: string;
  }[];
  derniersRecus: {
    id: string;
    numero: string;
    montant: number;
    methode: Methode;
    client: string;
    datePaiement: string;
  }[];
}

export interface ClientCorridor extends ClientResume {
  telephoneChine: string | null;
  devis: number;
  factures: number;
  facture: number;
  paye: number;
  reste: number;
  createdAt: string;
}

export interface NouveauClient {
  fullName: string;
  phoneWhatsapp?: string;
  phoneCn?: string;
  address?: string;
  langue?: 'fr' | 'en';
}

export const getBilan = (c: CodeFinance, params: { du?: string; au?: string; transport?: Transport }) =>
  data<Bilan>(apiClient.get(`${base(c)}/bilan`, { params }));
export const listClientsCorridor = (c: CodeFinance, q?: string) =>
  data<ClientCorridor[]>(apiClient.get(`${base(c)}/clients`, { params: { q: q || undefined } }));
export const createClientCorridor = (c: CodeFinance, input: NouveauClient) =>
  data<{ id: string; code: string; nom: string }>(apiClient.post(`${base(c)}/clients`, input));

// Réglages de la livraison à domicile du corridor (Admin)
export const saveReglagesLivraison = (
  c: CodeFinance,
  input: { fraisLivraison: number | null; transporteurs: string[] },
) => data<Profil>(apiClient.put(`${base(c)}/livraison`, input));

// Page publique du corridor sur le site (dslcargo.com/europe…)
export const savePagePublique = (c: CodeFinance, input: PagePubliqueSaisie) =>
  data<Profil>(apiClient.put(`${base(c)}/page-publique`, input));

// Relance WhatsApp d'une facture impayée (reste à payer et lien de la facture)
export const relancerFacture = (c: CodeFinance, id: string) =>
  data<{ ok: boolean; reste: number }>(apiClient.post(`${base(c)}/factures/${id}/relance`));

// ─── Dépenses et rentabilité maritimes (par période) ─────────────────────

export type CategorieDepenseMaritime =
  'FRET_MARITIME' | 'DEDOUANEMENT' | 'TRANSPORT_PORT' | 'MANUTENTION' | 'STOCKAGE' | 'DOCUMENTATION' | 'DIVERS';

export const CATEGORIE_DEPENSE_LABELS: Record<CategorieDepenseMaritime, string> = {
  FRET_MARITIME: tr('Fret maritime (transitaire, conteneur)'),
  DEDOUANEMENT: tr('Dédouanement'),
  TRANSPORT_PORT: tr('Transport depuis le port'),
  MANUTENTION: 'Manutention',
  STOCKAGE: tr('Stockage'),
  DOCUMENTATION: tr('Documentation'),
  DIVERS: tr('Divers'),
};

export interface DepenseMaritime {
  id: string;
  categorie: CategorieDepenseMaritime;
  libelle: string;
  montant: number;
  devise: string;
  // Montant tel que saisi dans une autre devise (Guinée : GNF)
  montantSaisi: number | null;
  deviseSaisie: string | null;
  dateDepense: string;
  beneficiaire: string | null;
  referenceRecu: string | null;
  createdAt: string;
}

export interface RentabiliteMaritime {
  devise: string;
  factures: number;
  factureHt: number;
  encaisse: number;
  depenses: number;
  parCategorie: { categorie: CategorieDepenseMaritime; libelle: string; montant: number }[];
  marge: number;
  tauxMarge: number | null;
  tresorerie: number;
  volumeM3: number;
  prixMoyenM3: number | null;
  coutM3: number | null;
}

export interface DepenseMaritimeSaisie {
  categorie: CategorieDepenseMaritime;
  libelle: string;
  montant: number;
  enGnf?: boolean;
  dateDepense: string;
  beneficiaire?: string;
  referenceRecu?: string;
}

export const listDepensesMaritimes = (c: CodeFinance, params: { du?: string; au?: string }) =>
  data<{ total: number; depenses: DepenseMaritime[] }>(apiClient.get(`${base(c)}/maritime/depenses`, { params }));
export const createDepenseMaritime = (c: CodeFinance, input: DepenseMaritimeSaisie) =>
  data<DepenseMaritime>(apiClient.post(`${base(c)}/maritime/depenses`, input));
export const deleteDepenseMaritime = (c: CodeFinance, id: string) =>
  apiClient.delete(`${base(c)}/maritime/depenses/${id}`);
export const getRentabiliteMaritime = (c: CodeFinance, params: { du?: string; au?: string }) =>
  data<RentabiliteMaritime>(apiClient.get(`${base(c)}/maritime/rentabilite`, { params }));
