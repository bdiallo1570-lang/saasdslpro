import { tr } from '@/lib/i18n';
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
export const VERS: Record<CodeCorridor, string> = {
  EU: tr('en Europe'),
  US: tr('aux États-Unis'),
  CA: tr('au Canada'),
};

const liste = (mots: string[]) =>
  mots.length <= 1 ? (mots[0] ?? '') : tr('{0} ou {1}', mots.slice(0, -1).join(', '), mots[mots.length - 1]);

export function moyensDePaiement(c: CorridorPublic) {
  return c.moyensPaiement.filter((m): m is Methode => m in METHODE_LABELS).map((m) => METHODE_LABELS[m]);
}

function phraseTarifs(c: CorridorPublic) {
  const prix = (v: number | null) => (v === null ? null : `${formatPrixDevise(v, c.devise)}/kg`);
  const standard = prix(c.standardKg);
  const sensible = prix(c.sensibleKg);
  if (!standard && !sensible) {
    return tr(
      'Le tarif au kilo dépend de la catégorie, Cargo Standard ou Cargo Sensible : écrivez-nous sur WhatsApp, on vous répond avec le prix exact.',
    );
  }
  const morceaux = [
    standard && tr('Cargo Standard (habits, chaussures, jouets, articles ménagers…) : {0}', standard),
    sensible && tr('Cargo Sensible (batteries, liquides, électronique, cosmétiques…) : {0}', sensible),
  ].filter(Boolean);
  return `${morceaux.join('. ')}.`;
}

function phraseSupplements(c: CorridorPublic) {
  const parts: string[] = [];
  if (c.fraisLivraison)
    parts.push(tr('la livraison à domicile ({0} par colis)', formatPrixDevise(c.fraisLivraison, c.devise)));
  if (c.tauxTva > 0) parts.push(tr('la {0} ({1} %)', tr(c.libelleTaxe), formatNumber(c.tauxTva)));
  return parts.length ? ' ' + tr('Le prix final ajoute {0} : le calculateur les inclut déjà.', parts.join(' et ')) : '';
}

function phraseDelai(c: CorridorPublic) {
  const delai = c.delaiAerien
    ? tr('En avion, comptez environ {0} entre notre entrepôt de Guangzhou et votre porte.', c.delaiAerien)
    : tr('Dès que votre colis est casé dans un vol, on vous donne une estimation d’arrivée.');
  return tr('{0} À l’arrivée du lot {1}, vous recevez un message WhatsApp avec votre facture.', delai, VERS[c.code]);
}

function phraseLivraison(c: CorridorPublic) {
  const transporteurs = c.transporteurs.length ? ' ' + tr('par {0}', liste(c.transporteurs)) : '';
  const forfait = c.fraisLivraison
    ? ' ' + tr('La livraison coûte {0} par colis.', formatPrixDevise(c.fraisLivraison, c.devise))
    : '';
  return tr(
    'On vous livre chez vous. À l’arrivée du lot, vous recevez votre facture sur WhatsApp ; une fois réglée, votre colis part{0}, avec un numéro de suivi du transporteur.{1}',
    transporteurs,
    forfait,
  );
}

function phrasePaiement(c: CorridorPublic) {
  const moyens = moyensDePaiement(c);
  const comment = moyens.length
    ? tr('Vous payez par {0}.', liste(moyens.map((m) => m.charAt(0).toLowerCase() + m.slice(1))))
    : tr('Les moyens de paiement vous sont indiqués avec votre facture.');
  return tr(
    '{0} La facture arrive sur WhatsApp à l’arrivée de votre colis, et la livraison part dès qu’elle est réglée. Votre solde reste visible dans votre espace client.',
    comment,
  );
}

function phraseMaritime(c: CorridorPublic) {
  const prix = c.maritimeM3
    ? tr('facturé {0} le m³', formatPrixDevise(c.maritimeM3, c.devise))
    : tr('facturé au mètre cube, sur devis');
  const delai = c.delaiMaritime ? tr(', avec un délai d’environ {0}', c.delaiMaritime) : '';
  return tr(
    'Oui, pour les gros volumes : meubles, machines, stock de boutique… Le fret maritime est {0}{1}. Le calculateur « Par bateau », dans la section Tarifs, vous donne le nombre de m³ et prépare votre demande de devis sur WhatsApp.',
    prix,
    delai,
  );
}

function phraseContact(c: CorridorPublic) {
  const email = c.email ? ' ' + tr('ou par email à {0}', c.email) : '';
  return tr(
    'Le plus rapide, c’est WhatsApp : le bouton vert est toujours en bas de l’écran{0}. Pour une question sur un colis précis, gardez votre numéro de suivi sous la main.',
    email,
  );
}

const ENTREPOT = tr(
  'Vos fournisseurs envoient vos colis à notre entrepôt de Guangzhou (Chine), où ils sont pesés et enregistrés à votre nom. Le bouton « Adresses d’expédition en Chine », dans la section Tarifs, donne l’adresse complète à leur transmettre.',
);

export function faqCorridor(c: CorridorPublic): FaqItem[] {
  return [
    {
      question: tr('Combien ça coûte d’envoyer un colis de Chine {0} ?', VERS[c.code]),
      answer: tr('Ça dépend du type de marchandise et du poids réel. {0}{1}', phraseTarifs(c), phraseSupplements(c)),
    },
    { question: tr('Le colis met combien de temps pour arriver ?'), answer: phraseDelai(c) },
    { question: tr('Comment se passe la livraison à domicile ?'), answer: phraseLivraison(c) },
    { question: tr('Comment et quand je paie ?'), answer: phrasePaiement(c) },
    { question: tr('Vous faites aussi le transport par bateau ?'), answer: phraseMaritime(c) },
    {
      question: tr('Comment vous calculez le poids pour la facturation ?'),
      answer: tr(
        'On facture au poids réel, celui pesé à la réception en Chine. Si vous nous donnez les dimensions, on calcule aussi un poids volumétrique à titre indicatif, mais c’est toujours le poids réel qui compte pour le montant final.',
      ),
    },
    {
      question: tr('Comment je suis mon colis ?'),
      answer: tr(
        'Chaque colis a un numéro de suivi unique dès son enregistrement (genre DSL-2026-00042). On vous prévient par WhatsApp à chaque étape importante, et au départ en livraison vous recevez le numéro de suivi du transporteur.',
      ),
    },
    { question: tr('Où mes fournisseurs doivent-ils envoyer mes colis ?'), answer: ENTREPOT },
    {
      question: tr('Y a-t-il des restrictions sur ce que je peux envoyer ?'),
      answer: tr(
        'Oui, certains produits sont interdits (armes, drogues, matières dangereuses, contrefaçons…) et d’autres passent sous conditions (batteries, liquides, médicaments). Tout est détaillé dans la section Produits interdits. Un doute sur un article ? Demandez-nous avant d’envoyer.',
      ),
    },
    { question: tr('Comment je vous contacte si j’ai une question ?'), answer: phraseContact(c) },
  ];
}

// Assistant de la page : les réponses générales de l'accueil (poids, produits interdits, emballage,
// compte…), et celles qui dépendent du corridor réécrites avec ses Réglages
export function assistantCorridor(c: CorridorPublic, whatsapp: string): BaseAssistant {
  const propres: Record<string, string> = {
    tarifs: tr('Ça dépend du type de marchandise et du poids réel. {0}{1}', phraseTarifs(c), phraseSupplements(c)),
    delai: phraseDelai(c),
    maritime: phraseMaritime(c),
    suivi: tr(
      'Chaque colis a un numéro de suivi unique dès son enregistrement (genre DSL-2026-00042). Vous êtes prévenu par WhatsApp à chaque étape, et au départ en livraison vous recevez le numéro de suivi du transporteur.',
    ),
    paiement: phrasePaiement(c),
    entrepots: ENTREPOT,
    contact: phraseContact(c),
    identite: tr(
      'Je m’appelle Oury, l’assistant virtuel de DSL Air Cargo ! Je réponds à vos questions sur les tarifs, les délais et la livraison de vos envois de Chine {0}.',
      VERS[c.code],
    ),
  };
  const intents: Intent[] = INTENTS.map((i) => (propres[i.id] ? { ...i, answer: propres[i.id] } : i));
  intents.push({
    id: 'livraison',
    keywords: ['livraison', 'livrer', 'domicile', 'chez moi', 'adresse', 'transporteur', 'colissimo', 'dhl', 'ups'],
    answer: phraseLivraison(c),
    suggestions: [tr('Comment payer ?'), tr('Combien ça coûte ?')],
  });
  return {
    intents,
    accueil: tr(
      'Bonjour ! Moi c’est Oury 👋 l’assistant DSL Air Cargo pour vos envois de Chine {0}. Posez-moi une question sur les tarifs, les délais ou la livraison.',
      VERS[c.code],
    ),
    suggestions: [
      tr('Combien ça coûte ?'),
      tr('Comment se passe la livraison ?'),
      tr('Comment payer ?'),
      tr('Qu’est-ce qui est interdit ?'),
    ],
    whatsapp,
  };
}

// ─── Landing d'un corridor : sections du menu, données affichées, titre de l'onglet ───

export const LIENS_CORRIDOR: LienNavbar[] = [
  { label: tr('Tarifs'), id: 'calculateur' },
  { label: tr('Livraison'), id: 'livraison' },
  { label: tr('Maritime'), id: 'maritime' },
  { label: tr('Produits interdits'), id: 'produits-interdits' },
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
    libelleTaxe: tr('TVA'),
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
    libelleTaxe: tr(c.libelleTaxe),
  };
  const offreMer: OffreMaritime = {
    prixM3: c.maritimeM3,
    devise: c.devise,
    delaiMaritime: c.delaiMaritime,
    delaiAerien: c.delaiAerien,
    destination: destination.nom,
    whatsapp,
    fraisLivraison: c.fraisLivraison,
    tauxTaxe: c.tauxTva,
    libelleTaxe: tr(c.libelleTaxe),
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
  titre: tr('Envoi de colis de Chine {0}', VERS[code]),
  description: tr(
    'Fret aérien et maritime de Chine {0} avec livraison à domicile : tarifs au kilo, calculateur de prix, délais et suivi WhatsApp.',
    VERS[code],
  ),
  indexable: true,
});
