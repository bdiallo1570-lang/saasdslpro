import { apiClient, ApiResponse } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';

// Documents financiers des corridors Chine → Europe (EUR), Chine → États-Unis (USD) et Chine →
// Canada (CAD) : devis et proformas, factures, encaissements et reçus (voir backend
// modules/corridors). Montants au centime. Les montants affichés pendant la saisie sont un
// aperçu : le serveur recalcule tout.

export type CorridorCode = 'EU' | 'US' | 'CA';
export type LigneType = 'AERIEN_STANDARD' | 'AERIEN_SENSIBLE' | 'AERIEN_GROS_VOLUME' | 'MARITIME' | 'LIBRE';
export type DevisStatus = 'BROUILLON' | 'ENVOYE' | 'ACCEPTE' | 'REFUSE';
export type FactureStatut = 'IMPAYEE' | 'PARTIELLE' | 'PAYEE' | 'ANNULEE';
export type Methode = 'ESPECES' | 'VIREMENT' | 'CARTE' | 'CHEQUE' | 'INTERAC' | 'ZELLE' | 'MOBILE_MONEY' | 'AUTRE';
export type TarifType = 'AERIEN_STANDARD' | 'AERIEN_SENSIBLE' | 'MARITIME';

export const CORRIDORS: { code: CorridorCode; label: string; devise: string }[] = [
  { code: 'EU', label: 'Chine → Europe', devise: 'EUR' },
  { code: 'US', label: 'Chine → États-Unis', devise: 'USD' },
  { code: 'CA', label: 'Chine → Canada', devise: 'CAD' },
];

export const LIGNE_LABELS: Record<LigneType, string> = {
  AERIEN_STANDARD: 'Avion · Cargo Standard',
  AERIEN_SENSIBLE: 'Avion · Cargo Sensible',
  AERIEN_GROS_VOLUME: 'Avion · Gros volume (prix négocié)',
  MARITIME: 'Bateau (au m³)',
  LIBRE: 'Ligne libre (livraison, dédouanement…)',
};

export const DEVIS_STATUS_LABELS: Record<DevisStatus, string> = {
  BROUILLON: 'Brouillon',
  ENVOYE: 'Envoyé',
  ACCEPTE: 'Accepté',
  REFUSE: 'Refusé',
};

export const FACTURE_STATUT_LABELS: Record<FactureStatut, string> = {
  IMPAYEE: 'Impayée',
  PARTIELLE: 'Partiellement payée',
  PAYEE: 'Payée',
  ANNULEE: 'Annulée',
};

export const METHODE_LABELS: Record<Methode, string> = {
  VIREMENT: 'Virement',
  CARTE: 'Carte bancaire',
  ESPECES: 'Espèces',
  CHEQUE: 'Chèque',
  INTERAC: 'Virement Interac',
  ZELLE: 'Zelle',
  MOBILE_MONEY: 'Mobile money (Orange, Wave…)',
  AUTRE: 'Autre',
};

export const TARIF_LABELS: Record<TarifType, string> = {
  AERIEN_STANDARD: 'Avion · Cargo Standard (par kg)',
  AERIEN_SENSIBLE: 'Avion · Cargo Sensible (par kg)',
  MARITIME: 'Bateau (par m³)',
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
  corridor: CorridorCode;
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
  corridor: CorridorCode;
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
  code: CorridorCode;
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
  colis: { id: string; trackingId: string; client: ClientResume };
  devise: string;
  estimation: { fret: number; livraison: number; taxe: number; tauxTaxe: number; libelleTaxe: string; ttc: number };
  facture: { id: string; numero: string; status: FactureStatut; totalTtc: number; paye: number; reste: number } | null;
  versements: (Paiement & { acompte: boolean })[];
  paye: number;
  reste: number;
}

export interface Encours {
  total: number;
  clients: { client: ClientResume; factures: number; reste: number }[];
}

const base = (code: CorridorCode) => `/corridors/${code}`;
const data = <T>(p: Promise<{ data: ApiResponse<T> }>) => p.then((r) => r.data.data as T);

export const getProfil = (c: CorridorCode) => data<Profil>(apiClient.get(`${base(c)}/profil`));
export const saveProfil = (c: CorridorCode, p: ProfilSaisie) => data<Profil>(apiClient.put(`${base(c)}/profil`, p));
export const getTarifs = (c: CorridorCode) => data<Tarifs>(apiClient.get(`${base(c)}/tarifs`));
export const setTarif = (c: CorridorCode, type: TarifType, prix: number) =>
  data<Tarifs>(apiClient.put(`${base(c)}/tarifs`, { type, prix }));

export const listDevis = (c: CorridorCode, params: { q?: string; statut?: string }) =>
  data<DevisCorridor[]>(apiClient.get(`${base(c)}/devis`, { params }));
export const saveDevis = (
  c: CorridorCode,
  input: { clientId: string; validUntil: string; remise: number; note?: string; lignes: LigneSaisie[] },
  id?: string,
) =>
  data<DevisCorridor>(id ? apiClient.put(`${base(c)}/devis/${id}`, input) : apiClient.post(`${base(c)}/devis`, input));
export const setDevisStatus = (c: CorridorCode, id: string, status: DevisStatus) =>
  data<DevisCorridor>(apiClient.patch(`${base(c)}/devis/${id}/statut`, { status }));
export const deleteDevis = (c: CorridorCode, id: string) => apiClient.delete(`${base(c)}/devis/${id}`);

export const listFactures = (c: CorridorCode, params: { q?: string; statut?: string }) =>
  data<FactureCorridor[]>(apiClient.get(`${base(c)}/factures`, { params }));
export const createFacture = (
  c: CorridorCode,
  input: {
    clientId: string;
    devisId?: string;
    dateEcheance?: string;
    remise: number;
    note?: string;
    lignes: LigneSaisie[];
  },
) => data<FactureCorridor>(apiClient.post(`${base(c)}/factures`, input));
// Modification tracée d'une facture émise (motif obligatoire)
export const modifierFacture = (
  c: CorridorCode,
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
export const annulerFacture = (c: CorridorCode, id: string, motif: string) =>
  data<FactureCorridor>(apiClient.post(`${base(c)}/factures/${id}/annuler`, { motif }));
export const encaisser = (
  c: CorridorCode,
  factureId: string,
  input: { montant: number; methode: Methode; reference?: string; datePaiement?: string; commentaire?: string },
) => data<Paiement>(apiClient.post(`${base(c)}/factures/${factureId}/paiements`, input));

// Situation de paiement d'un colis, et acompte avant la facture (dès la réception à Guangzhou)
export const getReglementColis = (c: CorridorCode, colisId: string) =>
  data<ReglementColis>(apiClient.get(`${base(c)}/colis/${colisId}/reglement`));
export const verserAcompte = (
  c: CorridorCode,
  colisId: string,
  input: { montant: number; methode: Methode; reference?: string; datePaiement?: string; commentaire?: string },
) => data<Paiement>(apiClient.post(`${base(c)}/colis/${colisId}/acomptes`, input));

export const getJournal = (c: CorridorCode, params: { du?: string; au?: string }) =>
  data<Journal>(apiClient.get(`${base(c)}/paiements`, { params }));
export const getEncours = (c: CorridorCode) => data<Encours>(apiClient.get(`${base(c)}/encours`));

// Téléchargement d'un PDF (même principe que les devis Guinée). `chemin` : « factures/:id/pdf »…
export async function telechargerPdf(c: CorridorCode, chemin: string, nomFichier: string): Promise<void> {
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
export async function voirPdf(c: CorridorCode, chemin: string): Promise<void> {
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
      : tarifs.maritimeM3;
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
}

export const getBilan = (c: CorridorCode, params: { du?: string; au?: string }) =>
  data<Bilan>(apiClient.get(`${base(c)}/bilan`, { params }));
export const listClientsCorridor = (c: CorridorCode, q?: string) =>
  data<ClientCorridor[]>(apiClient.get(`${base(c)}/clients`, { params: { q: q || undefined } }));
export const createClientCorridor = (c: CorridorCode, input: NouveauClient) =>
  data<{ id: string; code: string; nom: string }>(apiClient.post(`${base(c)}/clients`, input));

// Réglages de la livraison à domicile du corridor (Admin)
export const saveReglagesLivraison = (
  c: CorridorCode,
  input: { fraisLivraison: number | null; transporteurs: string[] },
) => data<Profil>(apiClient.put(`${base(c)}/livraison`, input));

// Page publique du corridor sur le site (dslcargo.com/europe…)
export const savePagePublique = (c: CorridorCode, input: PagePubliqueSaisie) =>
  data<Profil>(apiClient.put(`${base(c)}/page-publique`, input));

// Relance WhatsApp d'une facture impayée (reste à payer et lien de la facture)
export const relancerFacture = (c: CorridorCode, id: string) =>
  data<{ ok: boolean; reste: number }>(apiClient.post(`${base(c)}/factures/${id}/relance`));
