import { METHODE_LABELS, Methode } from '@/modules/corridors/corridors.api';
import { formatNumber } from '@/lib/format';
import { INTENTS, Intent } from '../assistant/knowledgeBase';
import type { BaseAssistant } from '../assistant/ChatAssistant';
import type { FaqItem } from '../sections/FAQ';
import {
  CorridorPublic,
  DESTINATIONS,
  DestinationCode,
  formatPrixDevise,
  lienContactWhatsApp,
  usePublicCorridors,
  whatsappDe,
} from '../network/destinations';
import type { LienNavbar } from '../sections/Navbar';
import { OffreAerienne, OffreMaritime } from './offre';

// Textes de la page d'un corridor (FAQ et assistant), écrits à partir des Réglages du corridor :
// prix, taxe, forfait de livraison, transporteurs, délais, moyens de paiement. Une information non
// renseignée n'est jamais inventée : la phrase renvoie alors vers WhatsApp ou le devis.

type CodeCorridor = CorridorPublic['code'];

// « en Europe », « aux États-Unis », « au Canada »
export const VERS: Record<CodeCorridor, string> = { EU: 'en Europe', US: 'aux États-Unis', CA: 'au Canada' };

const liste = (mots: string[]) =>
  mots.length <= 1 ? (mots[0] ?? '') : `${mots.slice(0, -1).join(', ')} ou ${mots[mots.length - 1]}`;

export function moyensDePaiement(c: CorridorPublic) {
  return c.moyensPaiement.filter((m): m is Methode => m in METHODE_LABELS).map((m) => METHODE_LABELS[m]);
}

function phraseTarifs(c: CorridorPublic) {
  const prix = (v: number | null) => (v === null ? null : `${formatPrixDevise(v, c.devise)}/kg`);
  const standard = prix(c.standardKg);
  const sensible = prix(c.sensibleKg);
  if (!standard && !sensible) {
    return 'Le tarif au kilo dépend de la catégorie, Cargo Standard ou Cargo Sensible : écrivez-nous sur WhatsApp, on vous répond avec le prix exact.';
  }
  const morceaux = [
    standard && `Cargo Standard (habits, chaussures, jouets, articles ménagers…) : ${standard}`,
    sensible && `Cargo Sensible (batteries, liquides, électronique, cosmétiques…) : ${sensible}`,
  ].filter(Boolean);
  return `${morceaux.join('. ')}.`;
}

function phraseSupplements(c: CorridorPublic) {
  const parts: string[] = [];
  if (c.fraisLivraison)
    parts.push(`la livraison à domicile (${formatPrixDevise(c.fraisLivraison, c.devise)} par colis)`);
  if (c.tauxTva > 0) parts.push(`la ${c.libelleTaxe} (${formatNumber(c.tauxTva)} %)`);
  return parts.length ? ` Le prix final ajoute ${parts.join(' et ')} : le calculateur les inclut déjà.` : '';
}

function phraseDelai(c: CorridorPublic) {
  const delai = c.delaiAerien
    ? `En avion, comptez environ ${c.delaiAerien} entre notre entrepôt de Guangzhou et votre porte.`
    : 'Dès que votre colis est casé dans un vol, on vous donne une estimation d’arrivée.';
  return `${delai} À l’arrivée du lot ${VERS[c.code]}, vous recevez un message WhatsApp avec votre facture.`;
}

function phraseLivraison(c: CorridorPublic) {
  const transporteurs = c.transporteurs.length ? ` par ${liste(c.transporteurs)}` : '';
  const forfait = c.fraisLivraison
    ? ` La livraison coûte ${formatPrixDevise(c.fraisLivraison, c.devise)} par colis.`
    : '';
  return `On vous livre chez vous. À l’arrivée du lot, vous recevez votre facture sur WhatsApp ; une fois réglée, votre colis part${transporteurs}, avec un numéro de suivi du transporteur.${forfait}`;
}

function phrasePaiement(c: CorridorPublic) {
  const moyens = moyensDePaiement(c);
  const comment = moyens.length
    ? `Vous payez par ${liste(moyens.map((m) => m.charAt(0).toLowerCase() + m.slice(1)))}.`
    : 'Les moyens de paiement vous sont indiqués avec votre facture.';
  return `${comment} La facture arrive sur WhatsApp à l’arrivée de votre colis, et la livraison part dès qu’elle est réglée. Votre solde reste visible dans votre espace client.`;
}

function phraseMaritime(c: CorridorPublic) {
  const prix = c.maritimeM3
    ? `facturé ${formatPrixDevise(c.maritimeM3, c.devise)} le m³`
    : 'facturé au mètre cube, sur devis';
  const delai = c.delaiMaritime ? `, avec un délai d’environ ${c.delaiMaritime}` : '';
  return `Oui, pour les gros volumes : meubles, machines, stock de boutique… Le fret maritime est ${prix}${delai}. Le calculateur de volume, dans la section Maritime, vous donne le nombre de m³ et prépare votre demande de devis sur WhatsApp.`;
}

function phraseContact(c: CorridorPublic) {
  const email = c.email ? ` ou par email à ${c.email}` : '';
  return `Le plus rapide, c’est WhatsApp : le bouton vert est toujours en bas de l’écran${email}. Pour une question sur un colis précis, gardez votre numéro de suivi sous la main.`;
}

const ENTREPOT =
  'Vos fournisseurs envoient vos colis à notre entrepôt de Guangzhou (Chine), où ils sont pesés et enregistrés à votre nom. Le bouton « Adresses d’expédition en Chine », dans la section Tarifs, donne l’adresse complète à leur transmettre.';

export function faqCorridor(c: CorridorPublic): FaqItem[] {
  return [
    {
      question: `Combien ça coûte d’envoyer un colis de Chine ${VERS[c.code]} ?`,
      answer: `Ça dépend du type de marchandise et du poids réel. ${phraseTarifs(c)}${phraseSupplements(c)}`,
    },
    { question: 'Le colis met combien de temps pour arriver ?', answer: phraseDelai(c) },
    { question: 'Comment se passe la livraison à domicile ?', answer: phraseLivraison(c) },
    { question: 'Comment et quand je paie ?', answer: phrasePaiement(c) },
    { question: 'Vous faites aussi le transport par bateau ?', answer: phraseMaritime(c) },
    {
      question: 'Comment vous calculez le poids pour la facturation ?',
      answer:
        'On facture au poids réel, celui pesé à la réception en Chine. Si vous nous donnez les dimensions, on calcule aussi un poids volumétrique à titre indicatif, mais c’est toujours le poids réel qui compte pour le montant final.',
    },
    {
      question: 'Comment je suis mon colis ?',
      answer:
        'Chaque colis a un numéro de suivi unique dès son enregistrement (genre DSL-2026-00042). On vous prévient par WhatsApp à chaque étape importante, et au départ en livraison vous recevez le numéro de suivi du transporteur.',
    },
    { question: 'Où mes fournisseurs doivent-ils envoyer mes colis ?', answer: ENTREPOT },
    {
      question: 'Y a-t-il des restrictions sur ce que je peux envoyer ?',
      answer:
        'Oui, certains produits sont interdits (armes, drogues, matières dangereuses, contrefaçons…) et d’autres passent sous conditions (batteries, liquides, médicaments). Tout est détaillé dans la section Produits interdits. Un doute sur un article ? Demandez-nous avant d’envoyer.',
    },
    { question: 'Comment je vous contacte si j’ai une question ?', answer: phraseContact(c) },
  ];
}

// Assistant de la page : les réponses générales de l'accueil (poids, produits interdits, emballage,
// compte…), et celles qui dépendent du corridor réécrites avec ses Réglages
export function assistantCorridor(c: CorridorPublic, whatsapp: string): BaseAssistant {
  const propres: Record<string, string> = {
    tarifs: `Ça dépend du type de marchandise et du poids réel. ${phraseTarifs(c)}${phraseSupplements(c)}`,
    delai: phraseDelai(c),
    maritime: phraseMaritime(c),
    suivi:
      'Chaque colis a un numéro de suivi unique dès son enregistrement (genre DSL-2026-00042). Vous êtes prévenu par WhatsApp à chaque étape, et au départ en livraison vous recevez le numéro de suivi du transporteur.',
    paiement: phrasePaiement(c),
    entrepots: ENTREPOT,
    contact: phraseContact(c),
    identite: `Je m’appelle Oury, l’assistant virtuel de DSL Air Cargo ! Je réponds à vos questions sur les tarifs, les délais et la livraison de vos envois de Chine ${VERS[c.code]}.`,
  };
  const intents: Intent[] = INTENTS.map((i) => (propres[i.id] ? { ...i, answer: propres[i.id] } : i));
  intents.push({
    id: 'livraison',
    keywords: ['livraison', 'livrer', 'domicile', 'chez moi', 'adresse', 'transporteur', 'colissimo', 'dhl', 'ups'],
    answer: phraseLivraison(c),
    suggestions: ['Comment payer ?', 'Combien ça coûte ?'],
  });
  return {
    intents,
    accueil: `Bonjour ! Moi c’est Oury 👋 l’assistant DSL Air Cargo pour vos envois de Chine ${VERS[c.code]}. Posez-moi une question sur les tarifs, les délais ou la livraison.`,
    suggestions: [
      'Combien ça coûte ?',
      'Comment se passe la livraison ?',
      'Comment payer ?',
      "Qu'est-ce qui est interdit ?",
    ],
    whatsapp,
  };
}

// ─── Landing d'un corridor : sections du menu, données affichées, titre de l'onglet ───

export const LIENS_CORRIDOR: LienNavbar[] = [
  { label: 'Tarifs', id: 'calculateur' },
  { label: 'Livraison', id: 'livraison' },
  { label: 'Maritime', id: 'maritime' },
  { label: 'Produits interdits', id: 'produits-interdits' },
  { label: 'FAQ', id: 'faq' },
];

// Corridor tant que la base n'a pas répondu (ou si elle ne répond pas) : rien n'est inventé
function corridorVide(code: CodeCorridor): CorridorPublic {
  const d = DESTINATIONS.find((x) => x.code === code)!;
  return {
    code,
    nom: d.nom,
    devise: code === 'EU' ? 'EUR' : code === 'US' ? 'USD' : 'CAD',
    whatsapp: null,
    email: null,
    standardKg: null,
    sensibleKg: null,
    maritimeM3: null,
    tauxTva: 0,
    libelleTaxe: 'TVA',
    fraisLivraison: null,
    transporteurs: [],
    couverture: d.couverture,
    delaiAerien: null,
    delaiMaritime: null,
    moyensPaiement: [],
  };
}

// Données affichées pour la destination de la landing (null pour la Guinée, présentée par l'accueil
// d'origine) : Réglages du corridor, offres lues par le calculateur et le maritime, FAQ, assistant
export function useCorridorAffiche(code: DestinationCode) {
  const etat = usePublicCorridors();
  if (code === 'GN') return null;
  const destination = DESTINATIONS.find((d) => d.code === code)!;
  const charge = etat.status === 'ready' ? etat.corridors.find((c) => c.code === code) : undefined;
  const c = charge ?? corridorVide(code);
  const whatsapp = whatsappDe(charge);
  const offreAir: OffreAerienne = {
    status: etat.status === 'ready' ? (charge ? 'ready' : 'error') : etat.status,
    prix: { STANDARD: c.standardKg, RISQUE: c.sensibleKg },
    devise: c.devise,
    fraisLivraison: c.fraisLivraison,
    tauxTaxe: c.tauxTva,
    libelleTaxe: c.libelleTaxe,
  };
  const offreMer: OffreMaritime = {
    prixM3: c.maritimeM3,
    devise: c.devise,
    delaiMaritime: c.delaiMaritime,
    delaiAerien: c.delaiAerien,
    destination: destination.nom,
    whatsapp,
  };
  return {
    c,
    nom: destination.nom,
    chargement: etat.status === 'loading',
    offreAir,
    offreMer,
    faq: faqCorridor(c),
    assistant: assistantCorridor(c, whatsapp),
    lienWhatsApp: lienContactWhatsApp(whatsapp, destination.nom),
  };
}

export type CorridorAffiche = NonNullable<ReturnType<typeof useCorridorAffiche>>;

// Titre et description de l'onglet pour une destination de la landing
export const metaCorridor = (code: CodeCorridor) => ({
  titre: `Envoi de colis de Chine ${VERS[code]}`,
  description: `Fret aérien et maritime de Chine ${VERS[code]} avec livraison à domicile : tarifs au kilo, calculateur de prix, délais et suivi WhatsApp.`,
  indexable: true,
});
