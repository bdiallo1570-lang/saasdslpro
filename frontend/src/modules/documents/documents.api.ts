import { apiClient, ApiResponse } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';

// Factures et reçus partagés avec le client par un lien signé (voir backend lib/documentLinks.ts)

export type DocumentType = 'facture' | 'recu' | 'devis' | 'proforma';
// Documents des corridors Europe, États-Unis, Canada et des documents maritimes de la Guinée (module corridors)
export type CorridorDocumentType = 'cfacture' | 'crecu' | 'cdevis' | 'cproforma';
// Proforma des colis reçus et pas encore facturés d'un client, désignée par le n° de suivi d'un de ses colis
export type ProformaColisType = 'pcolis';
export type CorridorCodeDoc = 'GN' | 'EU' | 'US' | 'CA';

export interface DocumentSummary {
  type: DocumentType;
  numero: string;
  clientNom: string;
  clientTelephone: string | null;
  // Langue de la fiche client : message d'envoi et PDF
  langue?: string;
  date: string;
  montant: number;
  devise: string;
  reste: number;
  factureNumero: string;
  // Reçu d'un acompte versé avant la facture (factureNumero porte alors le colis concerné)
  acompte?: boolean;
  // Proforma des colis reçus : nombre de colis annoncés
  nombreColis?: number;
  // Devis / proforma uniquement
  validUntil?: string;
  expire?: boolean;
  // Corridors Europe, États-Unis et Canada : numéro WhatsApp du corridor
  whatsapp?: string | null;
}

interface ClientLink {
  token: string;
  url: string;
  summary: DocumentSummary;
}

// Espace agent : obtenir le lien à envoyer au client
export async function getClientLink(
  type: DocumentType | CorridorDocumentType | ProformaColisType,
  id: string,
  corridor?: CorridorCodeDoc,
  // Proforma des colis : voie du colis (sinon celle de l'onglet ouvert)
  voie?: 'AERIEN' | 'MARITIME',
): Promise<ClientLink> {
  if (type === 'pcolis') {
    const res = await apiClient.get<ApiResponse<ClientLink>>(`/colis/${id}/proforma/lien-client`, {
      headers: { 'X-Corridor': corridor, 'X-Transport': voie },
    });
    return res.data.data!;
  }
  if (type === 'cfacture' || type === 'crecu' || type === 'cdevis' || type === 'cproforma') {
    const chemin =
      type === 'cfacture'
        ? `factures/${id}/lien-client`
        : type === 'crecu'
          ? `paiements/${id}/lien-client`
          : `devis/${id}/lien-client?variante=${type === 'cproforma' ? 'proforma' : 'devis'}`;
    const res = await apiClient.get<ApiResponse<ClientLink>>(`/corridors/${corridor}/${chemin}`);
    return res.data.data!;
  }
  const path =
    type === 'facture'
      ? `/factures/${id}/lien-client`
      : type === 'recu'
        ? `/paiements/${id}/lien-client`
        : `/devis/${id}/lien-client?variante=${type}`;
  const res = await apiClient.get<ApiResponse<ClientLink>>(path);
  return res.data.data!;
}

// Page publique : résumé du document désigné par le lien
export async function getPublicDocument(token: string): Promise<DocumentSummary> {
  const res = await apiClient.get<ApiResponse<DocumentSummary>>(`/documents/${encodeURIComponent(token)}`);
  return res.data.data!;
}

export function publicPdfUrl(token: string, download: boolean): string {
  return `${apiClient.defaults.baseURL}/documents/${encodeURIComponent(token)}/pdf${download ? '?download=1' : ''}`;
}

// Lien de la page publique sur le site où l'agent travaille (le domaine que le client verra)
export function publicPageUrl(token: string): string {
  return `${window.location.origin}/document/${token}`;
}

// Devises affichées au centime (corridors) ; le franc guinéen reste entier
export const avecCentimes = (devise: string) => devise === 'EUR' || devise === 'USD' || devise === 'CAD';

export function montantDocument(v: number, devise: string): string {
  const options = avecCentimes(devise) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined;
  return `${formatNumber(v, options)} ${devise}`;
}

// wa.me exige le numéro au format international, chiffres seulement
export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}
