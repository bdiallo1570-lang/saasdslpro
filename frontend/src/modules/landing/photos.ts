import { tr } from '@/lib/i18n';
// Photos de la landing (public/images) et leur cadrage. Les photos sont surtout verticales : dans un
// cadre plus large, le navigateur n'en garde qu'une bande. `position` (object-position CSS) place
// cette bande sur le sujet — le haut de la tour Eiffel, la tête de la statue de la Liberté, le
// panneau « TORONTO »… — au lieu du centre par défaut.

export interface Photo {
  src: string;
  position: string;
  alt: string;
  // Nom du lieu, affiché en légende quand la photo sert de fond de haut de page
  lieu?: string;
}

const p = (src: string, position: string, alt: string, lieu?: string): Photo => ({ src, position, alt, lieu });

export const PHOTOS = {
  // Guinée (Conakry)
  gnPalais: p(
    '/images/corridors/gn-palais.webp',
    '50% 45%',
    tr('Un bâtiment officiel de Conakry et le drapeau guinéen'),
  ),
  // Haut de page Guinée : photos Wikimedia Commons recadrées. Leurs licences imposent de citer
  // l'auteur : voir CREDITS_PHOTOS, affichés dans les conditions générales.
  gnAeroport: p(
    '/images/corridors/gn-aeroport.webp',
    '50% 100%',
    tr('L’aéroport international Ahmed Sékou Touré de Conakry'),
    tr('Aéroport Ahmed Sékou Touré, Conakry'),
  ),
  gnPort: p(
    '/images/corridors/gn-port.webp',
    '40% 70%',
    tr('Un porte-conteneurs au port autonome de Conakry'),
    tr('Port autonome de Conakry'),
  ),
  gnTour: p(
    '/images/corridors/gn-aeroport-tour.webp',
    '30% 0%',
    tr('La tour de contrôle de l’aéroport international Ahmed Sékou Touré'),
    tr('Aéroport Ahmed Sékou Touré, Conakry'),
  ),
  gnGrues: p(
    '/images/corridors/gn-port-grues.webp',
    '40% 60%',
    tr('Les grues du port autonome de Conakry'),
    tr('Port autonome de Conakry'),
  ),
  gnMosquee: p(
    '/images/corridors/gn-mosquee.webp',
    '55% 50%',
    tr('La Grande Mosquée Fayçal de Conakry'),
    tr('Grande Mosquée Fayçal, Conakry'),
  ),
  gnNoom: p('/images/corridors/gn-noom.webp', '50% 40%', tr('Hôtel Noom à Conakry, au bord de l’océan')),
  gnKaloum: p('/images/corridors/gn-kaloum.webp', '50% 35%', tr('L’hôtel Kaloum, dans le centre de Conakry')),
  gnPlage: p(
    '/images/corridors/gn-plage.webp',
    '50% 55%',
    tr('Le mot « Guinée » en lettres rouges sur une plage de Conakry'),
  ),
  gnMonument: p('/images/corridors/gn-monument.webp', '50% 25%', tr('Un monument de Conakry')),
  // Europe
  euParis: p('/images/corridors/eu-paris.webp', '50% 55%', tr('La tour Eiffel à Paris')),
  euBruxelles: p('/images/corridors/eu-bruxelles.webp', '50% 35%', tr('L’Atomium à Bruxelles')),
  euSuisse: p('/images/corridors/eu-suisse.webp', '50% 50%', tr('Un train rouge dans les Alpes suisses')),
  // États-Unis
  usLiberte: p('/images/corridors/us-liberte.webp', '50% 28%', tr('La statue de la Liberté devant Manhattan')),
  usManhattan: p(
    '/images/corridors/us-manhattan.webp',
    '50% 35%',
    tr('L’Empire State Building et le drapeau américain'),
  ),
  usTimesSquare: p('/images/corridors/us-times-square.webp', '50% 40%', tr('Times Square à New York')),
  // Canada
  caToronto: p('/images/corridors/ca-toronto.webp', '50% 52%', tr('Le panneau TORONTO et les tours du centre-ville')),
  // Chine (départ)
  cnMuraille: p('/images/corridors/cn-muraille.webp', '50% 50%', tr('La Grande Muraille de Chine')),
  // Fret
  porteConteneurs: p(
    '/images/freight/porte-conteneurs.webp',
    '50% 58%',
    tr('Porte-conteneurs chargé à quai, sous les grues du port'),
  ),
  // Le métier, étape par étape. Photos Pexels (licence libre, usage commercial sans mention
  // obligatoire) ; page d'origine : https://www.pexels.com/photo/<numéro>/
  boutique: p(
    '/images/metier/boutique-guangzhou.webp',
    '35% 50%',
    tr('Boutique de gros dans une rue commerçante de Guangzhou'),
  ), // 35272164
  etiquetage: p('/images/metier/colis-etiquete.webp', '50% 45%', tr('Un colis étiqueté avec son numéro de suivi')), // 4440890
  chargementAvion: p(
    '/images/metier/chargement-avion.webp',
    '70% 60%',
    tr('Palettes de fret amenées au pied d’un avion'),
  ), // 41411380
  remise: p('/images/metier/remise-colis.webp', '30% 40%', tr('Remise d’un colis en main propre à une cliente')), // 6995138
  livreur: p('/images/metier/livreur-domicile.webp', '50% 40%', tr('Un livreur souriant tend un colis à la porte')), // 6995144
  telephone: p('/images/metier/suivi-telephone.webp', '75% 55%', tr('Suivi d’un colis sur un téléphone')), // 7362883
  entrepot: p('/images/metier/entrepot-allee.webp', '50% 60%', tr('Allée d’un entrepôt de marchandises')), // 4483774
  conteneur: p('/images/metier/conteneur-chargement.webp', '50% 60%', tr('Chargement d’une palette dans un conteneur')), // 18874291
  manutention: p(
    '/images/metier/manutention-cartons.webp',
    '50% 72%',
    tr('Un manutentionnaire souriant porte un carton'),
  ), // 8069548
} as const;

// Fond du haut de page de chaque destination
export const FONDS_DESTINATION = {
  GN: [PHOTOS.gnAeroport, PHOTOS.gnPort, PHOTOS.gnTour, PHOTOS.gnGrues, PHOTOS.gnMosquee],
  EU: [PHOTOS.euParis, PHOTOS.euBruxelles, PHOTOS.euSuisse],
  US: [PHOTOS.usLiberte, PHOTOS.usManhattan, PHOTOS.usTimesSquare],
  CA: [PHOTOS.caToronto],
} as const;

const COMMONS = 'https://commons.wikimedia.org/wiki/File:';
const BY_SA = { licence: 'CC BY-SA 4.0', lienLicence: 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr' };

// Auteurs à citer (obligation des licences Creative Commons)
export const CREDITS_PHOTOS = [
  {
    sujet: tr('Aéroport de Conakry, terminal'),
    auteur: 'Fawaz.tairou',
    source: `${COMMONS}A%C3%A9roport_international_de_Conakry_Gbessia_vu_de_l%27ext%C3%A9rieur_02.jpg`,
    ...BY_SA,
  },
  {
    sujet: tr('Aéroport de Conakry, tour de contrôle'),
    auteur: 'Aboubacarkhoraa',
    source: `${COMMONS}Tour_de_contr%C3%B4le_de_l%E2%80%99a%C3%A9roport_international_Ahmed_S%C3%A9kou_Tour%C3%A9_02.jpg`,
    ...BY_SA,
  },
  {
    sujet: tr('Port autonome de Conakry, porte-conteneurs'),
    auteur: 'Aboubacarkhoraa',
    source: `${COMMONS}Bateau_au_port_Autonome_de_Conakry.jpg`,
    ...BY_SA,
  },
  {
    sujet: tr('Port autonome de Conakry, grues'),
    auteur: 'Flucco',
    source: `${COMMONS}Port_autonome_de_Conakry.jpg`,
    ...BY_SA,
  },
  {
    sujet: tr('Grande Mosquée Fayçal de Conakry'),
    auteur: 'Mohamed Finando',
    source: `${COMMONS}Grande_Mosqu%C3%A9e_Fay%C3%A7al_de_Conakry_2.jpg`,
    licence: 'CC BY 4.0',
    lienLicence: 'https://creativecommons.org/licenses/by/4.0/deed.fr',
  },
] as const;
