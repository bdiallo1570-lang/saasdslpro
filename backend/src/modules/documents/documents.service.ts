import { avecLangue } from '@/lib/langue';
import { AppError } from '@/lib/errors';
import { DocumentType, documentUrl, signDocumentToken } from '@/lib/documentLinks';
import { generateFacturePdf, FactureCompletePourPdf } from '@/lib/pdf/facturePdf';
import { generatePaymentReceiptPdf, regleAvant } from '@/lib/pdf/paymentReceipt';
import { getFactureById } from '@/modules/factures/factures.service';
import { getPaiementForReceipt } from '@/modules/paiements/paiements.service';
import { getDevis, serializeDevis } from '@/modules/devis/devis.service';
import { generateDevisPdf } from '@/lib/pdf/devisPdf';
import { getCorridorDocument } from '@/modules/corridors/corridors.documents';
import { getProformaColis } from '@/modules/corridors/proformaColis';

export class DocumentError extends AppError {}

// Résumé affiché sur la page publique de téléchargement (/document/:token) et utilisé pour
// rédiger le message WhatsApp envoyé au client.
export interface DocumentSummary {
  // Type affiché (facture, reçu, devis, proforma), aussi pour les documents des corridors
  type: 'facture' | 'recu' | 'devis' | 'proforma';
  numero: string;
  clientNom: string;
  clientTelephone: string | null;
  // Langue de la fiche client : PDF et message d'envoi
  langue: string;
  date: string;
  montant: number;
  devise: string;
  reste: number;
  factureNumero: string;
  // Devis / proforma uniquement : fin de validité et expiration
  validUntil?: string;
  expire?: boolean;
  // Corridors Europe, États-Unis et Canada : numéro WhatsApp du corridor (sinon celui de la Guinée)
  whatsapp?: string | null;
  // Reçu d'un acompte versé avant la facture (factureNumero porte alors le colis concerné)
  acompte?: boolean;
  // Proforma des colis reçus : nombre de colis annoncés
  nombreColis?: number;
}

export interface DocumentFile {
  buffer: Buffer;
  filename: string;
  summary: DocumentSummary;
}

async function factureDocument(id: string, withPdf: boolean): Promise<DocumentFile> {
  const facture = await getFactureById(id);
  if (!facture) throw new DocumentError('Facture introuvable.', 404);

  const paye = facture.paiements.reduce((s, p) => s + Number(p.montant) * Number(p.tauxVersGnf), 0);
  const summary: DocumentSummary = {
    type: 'facture',
    numero: facture.factureNumber,
    clientNom: facture.client.fullName,
    clientTelephone: facture.client.phoneWhatsapp || facture.client.phoneGn || null,
    langue: facture.client.langue,
    date: facture.createdAt.toISOString(),
    montant: Number(facture.montantTotal),
    devise: facture.currency,
    reste: Math.max(0, Number(facture.montantTotal) - paye),
    factureNumero: facture.factureNumber,
  };
  const buffer = withPdf
    ? await avecLangue(facture.client.langue, () =>
        generateFacturePdf(facture as FactureCompletePourPdf, { documentUrl: documentUrl('facture', id) }),
      )
    : Buffer.alloc(0);
  return { buffer, filename: `facture-${facture.factureNumber}.pdf`, summary };
}

async function recuDocument(id: string, withPdf: boolean): Promise<DocumentFile> {
  const { paiement, agent } = await getPaiementForReceipt(id);
  const { facture } = paiement;
  const numero = `R-${paiement.id.slice(0, 8).toUpperCase()}`;
  const montantGnf = Number(paiement.montant) * Number(paiement.tauxVersGnf);
  const reste = Math.max(0, Number(facture.montantTotal) - regleAvant(paiement, facture.paiements) - montantGnf);

  const summary: DocumentSummary = {
    type: 'recu',
    numero,
    clientNom: facture.client.fullName,
    clientTelephone: facture.client.phoneWhatsapp || facture.client.phoneGn || null,
    langue: facture.client.langue,
    date: (paiement.datePaiement ?? paiement.createdAt).toISOString(),
    montant: Number(paiement.montant),
    devise: paiement.currency,
    reste,
    factureNumero: facture.factureNumber,
  };
  const buffer = withPdf
    ? await avecLangue(facture.client.langue, () =>
        generatePaymentReceiptPdf({
          paiement,
          facture,
          client: facture.client,
          colis: facture.colis,
          agent,
          documentUrl: documentUrl('recu', id),
        }),
      )
    : Buffer.alloc(0);
  return { buffer, filename: `recu-${numero}.pdf`, summary };
}

// Devis ou proforma : même document, deux présentations (voir lib/pdf/devisPdf.ts)
async function devisDocument(variante: 'devis' | 'proforma', id: string, withPdf: boolean): Promise<DocumentFile> {
  const devis = serializeDevis(await getDevis(id));
  const numero = variante === 'proforma' ? devis.numeroProforma : devis.numero;
  const summary: DocumentSummary = {
    type: variante,
    numero,
    clientNom: devis.client.nom,
    clientTelephone: devis.client.telephone,
    langue: devis.client.langue,
    date: new Date(devis.createdAt).toISOString(),
    montant: devis.total,
    devise: 'GNF',
    reste: devis.total,
    factureNumero: devis.numero,
    validUntil: new Date(devis.validUntil).toISOString(),
    expire: devis.expire,
  };
  const buffer = withPdf
    ? await avecLangue(devis.client.langue, () =>
        generateDevisPdf(devis, variante, { documentUrl: documentUrl(variante, id) }),
      )
    : Buffer.alloc(0);
  return { buffer, filename: `${variante === 'proforma' ? 'proforma' : 'devis'}-${numero}.pdf`, summary };
}

export function getDocument(type: DocumentType, id: string, withPdf = true): Promise<DocumentFile> {
  if (type === 'cdevis' || type === 'cproforma' || type === 'cfacture' || type === 'crecu') {
    return getCorridorDocument(type, id, withPdf);
  }
  if (type === 'pcolis') return getProformaColis(id, withPdf);
  if (type === 'devis' || type === 'proforma') return devisDocument(type, id, withPdf);
  return type === 'facture' ? factureDocument(id, withPdf) : recuDocument(id, withPdf);
}

// Lien à envoyer au client (bouton « Envoyer au client » de l'espace agent)
export async function getClientLink(type: DocumentType, id: string) {
  const { summary } = await getDocument(type, id, false);
  return { token: signDocumentToken(type, id), url: documentUrl(type, id), summary };
}
