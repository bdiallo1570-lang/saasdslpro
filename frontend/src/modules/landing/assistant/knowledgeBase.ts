import { langue, tr } from '@/lib/i18n';
// Base de connaissances de l'assistant virtuel — reprend le contenu déjà écrit sur la landing
// (FAQ, tarifs, produits interdits) sous forme d'intentions détectables par mots-clés. Pas
// d'appel réseau, pas de dépendance externe : réponses instantanées, gratuites, illimitées.
// Pour enrichir l'assistant, ajouter une entrée ici plutôt que dupliquer du contenu ailleurs.

import { MARITIME } from '../maritime/maritimeConfig';

export interface Intent {
  id: string;
  keywords: string[];
  // Peut contenir le repère {{tarifs}}, remplacé par les tarifs à jour (voir publicPricing.ts)
  answer: string;
  suggestions?: string[]; // questions de relance proposées après cette réponse
}

export const INTENTS: Intent[] = [
  {
    id: 'tarifs',
    keywords: ['prix', 'tarif', 'coût', 'cout', 'combien', 'kg', 'kilo', 'gnf', 'cher'],
    answer: tr(
      'Ça dépend du type de marchandise et du poids réel. {{tarifs}} Utilisez le calculateur plus haut sur cette page pour avoir le prix exact en quelques secondes.',
    ),
    suggestions: [tr('Combien de temps pour le transport ?'), tr('Comment vous calculez le poids ?')],
  },
  {
    id: 'delai',
    keywords: ['temps', 'délai', 'delai', 'durée', 'duree', 'jours', 'arrive', 'arriver', 'rapide', 'combien de temps'],
    answer: tr(
      "Dès que votre colis est enregistré à notre entrepôt de Guangzhou et casé dans un vol, on vous donne une estimation d'arrivée (ETA) à Conakry. Et dès qu'il est disponible à l'entrepôt de Madina, vous recevez un message WhatsApp automatique — pas besoin de nous relancer.",
    ),
    suggestions: [tr('Comment je suis mon colis ?'), tr('Où sont vos entrepôts ?')],
  },
  {
    id: 'maritime',
    keywords: [
      'bateau',
      'maritime',
      'conteneur',
      'container',
      'cbm',
      'm3',
      'm³',
      'mètre cube',
      'metre cube',
      'gros volume',
      'meuble',
    ],
    answer: tr(
      "Oui, on fait aussi le fret maritime pour les gros volumes (meubles, machines, stock…). C'est facturé {{maritime}}, avec un délai d'environ {0} jusqu'à Conakry. Le dédouanement est inclus dans ce prix. Utilisez le calculateur « Par bateau » dans la section Tarifs : il calcule vos m³ et prépare la demande de devis sur WhatsApp.",
      MARITIME.transitLabel,
    ),
    suggestions: [tr('Combien ça coûte en avion ?'), tr('Où sont vos entrepôts ?')],
  },
  {
    id: 'poids',
    keywords: ['poids', 'peser', 'pesée', 'pesee', 'kilo', 'volumétrique', 'volumetrique', 'écart', 'ecart'],
    answer: tr(
      "On facture au poids réel, celui pesé à la réception en Chine. Si vous nous donnez les dimensions, on calcule aussi un poids volumétrique à titre indicatif, mais c'est toujours le poids réel qui compte pour le montant final. Un écart constaté à l'arrivée est toujours vérifié et communiqué avant le moindre ajustement.",
    ),
    suggestions: [tr('Combien ça coûte ?'), tr('Comment je suis mon colis ?')],
  },
  {
    id: 'suivi',
    keywords: ['suivre', 'suivi', 'tracking', 'où est', 'ou est', 'statut', 'localiser', 'trouver mon colis'],
    answer: tr(
      'Chaque colis a un numéro de suivi unique dès son enregistrement (genre DSL-2026-00042). Vous recevez des notifications automatiques par WhatsApp à chaque étape importante. Le suivi en ligne sur le site arrive bientôt.',
    ),
    suggestions: [tr('Combien de temps pour le transport ?'), tr('Comment vous contacter ?')],
  },
  {
    id: 'interdits',
    keywords: [
      'interdit',
      'interdits',
      'interdite',
      'refusé',
      'refuse',
      'accepté',
      'accepte',
      'envoyer quoi',
      'batterie',
      'liquide',
      'médicament',
      'medicament',
      'arme',
      'contrefaçon',
      'contrefacon',
    ],
    answer: tr(
      "Certains produits sont strictement interdits (armes, drogues, matières dangereuses, contrefaçons…) et d'autres passent sous conditions (batteries, liquides, médicaments réglementés). On a détaillé tout ça dans la section « Produits interdits » un peu plus bas sur cette page. Un doute sur un article précis ? Demandez-nous avant d'envoyer.",
    ),
    suggestions: [tr('Comment bien emballer mon colis ?'), tr('Combien ça coûte ?')],
  },
  {
    id: 'emballage',
    keywords: ['emballer', 'emballage', 'carton', 'fragile', 'protéger', 'proteger', 'casse'],
    answer: tr(
      "Pour les objets fragiles : double emballage avec papier bulle, calage intérieur, marquage FRAGILE. Pour les liquides autorisés : contenant hermétique + sac plastique. Pour l'électronique : gardez l'emballage d'origine et une batterie toujours intégrée à l'appareil. Tous les détails sont dans la section « Produits interdits et conseils d'emballage » plus bas.",
    ),
    suggestions: [tr("Qu'est-ce qui est interdit ?"), tr('Combien ça coûte ?')],
  },
  {
    id: 'paiement',
    keywords: ['payer', 'paiement', 'orange money', 'virement', 'espèces', 'especes', 'régler', 'regler', 'solde'],
    answer: tr(
      'Vous payez au comptoir de Madina, à Conakry — en espèces, Orange Money ou virement. Vous pouvez régler en une fois ou en plusieurs fois, votre solde restant est toujours visible depuis votre espace client.',
    ),
    suggestions: [tr('Où sont vos entrepôts ?'), tr('Comment je suis mon colis ?')],
  },
  {
    id: 'entrepots',
    keywords: [
      'entrepôt',
      'entrepot',
      'adresse',
      'guangzhou',
      'madina',
      'conakry',
      'où êtes',
      'ou etes',
      'localisation',
    ],
    answer: tr(
      "À Guangzhou (Chine), deux entrepôts : l'un pour le fret aérien, l'autre pour le fret maritime (district de Baiyun), où vos colis sont réceptionnés et enregistrés. Et un à Madina, Conakry, pour la réception, le dédouanement et la remise de vos marchandises. Les adresses complètes sont dans la section « Entrepôts » plus haut sur cette page.",
    ),
    suggestions: [tr('Comment je suis mon colis ?'), tr('Comment vous contacter ?')],
  },
  {
    id: 'compte',
    keywords: ['compte', 'inscription', 'inscrire', 'sans compte', 'créer un compte', 'creer un compte'],
    answer: tr(
      "Chaque envoi est rattaché à une fiche client (nom, téléphone) pour qu'on puisse suivre et facturer correctement. C'est gratuit et ça prend deux minutes : il suffit de donner vos infos au dépôt de votre premier colis.",
    ),
    suggestions: [tr('Combien ça coûte ?'), tr('Comment vous contacter ?')],
  },
  {
    id: 'contact',
    keywords: [
      'contact',
      'contacter',
      'whatsapp',
      'joindre',
      'appeler',
      'téléphone',
      'telephone',
      'question',
      'aide',
      'humain',
      'agent',
    ],
    answer: tr(
      "Le plus rapide, c'est WhatsApp — vous trouverez le lien juste en dessous. Vous pouvez aussi passer directement à nos entrepôts de Guangzhou ou Madina. Pour une question sur un colis précis, gardez votre numéro de suivi sous la main.",
    ),
    suggestions: [tr('Combien ça coûte ?'), tr("Qu'est-ce qui est interdit ?")],
  },
  {
    id: 'salutation',
    keywords: ['bonjour', 'salut', 'bonsoir', 'hello', 'coucou', 'yo'],
    answer: tr(
      "Bonjour ! Moi c'est Oury, l'assistant DSL Air Cargo. Je peux vous renseigner sur les tarifs, les délais, les produits interdits ou le paiement. Qu'est-ce qui vous intéresse ?",
    ),
    suggestions: [tr('Combien ça coûte ?'), tr('Comment je suis mon colis ?'), tr("Qu'est-ce qui est interdit ?")],
  },
  {
    id: 'identite',
    keywords: ['ton nom', "tu t'appelles", 'qui es-tu', 'qui es tu', 'oury', "c'est qui", 'tu es qui'],
    answer: tr(
      "Je m'appelle Oury, l'assistant virtuel de DSL Air Cargo ! Je suis là pour répondre à vos questions sur les tarifs, les délais et tout ce qui concerne vos envois entre la Chine et la Guinée.",
    ),
    suggestions: [tr('Combien ça coûte ?'), tr('Comment je suis mon colis ?')],
  },
  {
    id: 'merci',
    keywords: ['merci', 'super', 'parfait', 'top', 'cool'],
    answer: tr('Avec plaisir ! Autre chose que je peux vous expliquer ?'),
    suggestions: [tr('Combien ça coûte ?'), tr('Comment je suis mon colis ?')],
  },
];

export const FALLBACK_ANSWER = tr(
  "Je n'ai pas de réponse toute prête pour cette question précise. Le plus sûr, c'est de nous écrire directement sur WhatsApp — on vous répond rapidement.",
);

export const WELCOME_MESSAGE = tr(
  "Bonjour ! Moi c'est Oury 👋 l'assistant DSL Air Cargo. Posez-moi une question sur les tarifs, les délais ou les produits interdits.",
);

export const STARTER_SUGGESTIONS = [
  tr('Combien ça coûte ?'),
  tr('Comment je suis mon colis ?'),
  tr("Qu'est-ce qui est interdit ?"),
  tr('Comment payer ?'),
];

// Mots-clés du visiteur anglophone, par intention (mots entiers : « hi » n'est pas dans « shipping »)
const MOTS_ANGLAIS: Record<string, string[]> = {
  tarifs: [
    'price',
    'prices',
    'pricing',
    'rate',
    'rates',
    'cost',
    'costs',
    'how much',
    'kg',
    'kilo',
    'expensive',
    'cheap',
  ],
  delai: ['time', 'delay', 'how long', 'days', 'arrive', 'arrives', 'arrival', 'fast', 'eta', 'when', 'transit'],
  maritime: ['sea', 'ship', 'boat', 'vessel', 'container', 'cbm', 'm3', 'cubic', 'furniture', 'bulky'],
  poids: ['weight', 'weigh', 'weighed', 'volumetric', 'discrepancy'],
  suivi: ['track', 'tracking', 'follow', 'status', 'locate', 'where is my parcel', 'where is my package'],
  interdits: [
    'prohibited',
    'forbidden',
    'banned',
    'allowed',
    'battery',
    'batteries',
    'liquid',
    'liquids',
    'medicine',
    'weapon',
    'counterfeit',
    'fake',
    'dangerous',
  ],
  emballage: ['pack', 'packing', 'packaging', 'box', 'fragile', 'protect', 'break', 'broken'],
  paiement: ['pay', 'payment', 'payments', 'orange money', 'transfer', 'cash', 'balance', 'deposit', 'invoice'],
  entrepots: ['warehouse', 'warehouses', 'address', 'guangzhou', 'madina', 'conakry', 'where are you', 'location'],
  compte: ['account', 'register', 'sign up', 'signup'],
  contact: ['contact', 'whatsapp', 'reach', 'call', 'phone', 'question', 'help', 'human', 'agent'],
  livraison: ['delivery', 'deliver', 'delivered', 'home', 'door', 'carrier', 'dhl', 'ups', 'fedex'],
  salutation: ['hello', 'hi', 'hey', 'good morning', 'good evening'],
  identite: ['your name', 'who are you', 'oury'],
  merci: ['thanks', 'thank you', 'great', 'perfect', 'cool'],
};

// Trouve l'intention correspondant le mieux au message — score simple par nombre de mots-clés
// trouvés (insensible à la casse/accents basique). Retourne null si rien ne dépasse le seuil.
export function matchIntent(message: string, intents: Intent[] = INTENTS): Intent | null {
  const normalized = message.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); // retire les accents pour un matching plus robuste

  let best: { intent: Intent; score: number } | null = null;

  for (const intent of intents) {
    const anglais = langue === 'en' ? MOTS_ANGLAIS[intent.id] : undefined;
    if (anglais) {
      const score = anglais.filter((mot) => new RegExp(`\\b${mot}\\b`).test(normalized)).length;
      if (score > 0 && (!best || score > best.score)) best = { intent, score };
      continue;
    }
    const score = intent.keywords.reduce((count, kw) => {
      const kwNormalized = kw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      return normalized.includes(kwNormalized) ? count + 1 : count;
    }, 0);
    if (score > 0 && (!best || score > best.score)) {
      best = { intent, score };
    }
  }

  return best?.intent ?? null;
}
