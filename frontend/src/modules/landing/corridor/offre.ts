import { formatPrixDevise } from '../network/destinations';

// Offre d'un corridor telle que la lisent les sections du site (calculateur, maritime). Sans offre,
// ces sections présentent la Guinée (tarifs de GET /pricing, en GNF). Toutes les valeurs viennent
// de la base (Réglages du corridor), jamais du code.

export interface OffreAerienne {
  status: 'loading' | 'ready' | 'error';
  prix: { STANDARD: number | null; RISQUE: number | null };
  devise: string;
  // Forfait de livraison à domicile par colis (null = aucun) et taxe des factures (0 = aucune)
  fraisLivraison: number | null;
  tauxTaxe: number;
  libelleTaxe: string;
}

export interface OffreMaritime {
  prixM3: number | null;
  devise: string;
  delaiMaritime: string | null;
  delaiAerien: string | null;
  // Destination écrite dans le message de devis WhatsApp, et numéro qui le reçoit
  destination: string;
  whatsapp: string;
  // Forfait de livraison par colis et taxe, ajoutés par la facture comme en avion
  fraisLivraison: number | null;
  tauxTaxe: number;
  libelleTaxe: string;
}

// Montant d'un envoi d'un colis : fret (kilo × prix, ou m³ × prix), forfait de livraison, puis taxe sur le tout
// (comme la facture émise à l'arrivée du lot)
export function totalEnvoi(offre: Pick<OffreAerienne, 'fraisLivraison' | 'tauxTaxe'>, quantite: number, prix: number) {
  const fret = quantite * prix;
  const livraison = offre.fraisLivraison ?? 0;
  const ht = fret + livraison;
  const taxe = (ht * offre.tauxTaxe) / 100;
  return { fret, livraison, ht, taxe, ttc: ht + taxe };
}

export const formatMontant = (valeur: number, devise: string) => formatPrixDevise(valeur, devise);
