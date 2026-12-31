import { tr } from '@/lib/i18n';
import { ROLE_NAMES } from '@/lib/roles';
import type { Voie } from '@/lib/voie';
import { ESPACES, Menu } from './espaces';

export type NavGroup = string;

export interface NavItem {
  label: string;
  to: string;
  icon:
    | 'dashboard'
    | 'creances'
    | 'reception'
    | 'colis'
    | 'lots'
    | 'caisse'
    | 'client'
    | 'alert'
    | 'scale'
    | 'settings'
    | 'factures'
    | 'devis'
    | 'equipe';
  roles: string[];
  group: NavGroup;
  // Mots-clés supplémentaires pour la palette de commandes (⌘K)
  keywords?: string[];
  // Espace (corridor) auquel appartient l'entrée ; absent = Chine → Guinée ; « GLOBAL » = Vue
  // globale. Le menu n'affiche que les entrées de l'espace ouvert (voir espaces.ts).
  espace?: Menu;
  // Onglet de l'entrée : Aérien (par défaut), Maritime, ou les deux (pages communes : clients, caisse,
  // taux de change, équipe…). Voir lib/voie.ts.
  voie?: Voie | 'TOUS';
}

export const NAV_GROUPS: NavGroup[] = [tr('Pilotage'), tr('Opérations'), tr('Finance'), tr('Paramètres')];

const NAV_GUINEE: NavItem[] = [
  {
    label: tr('Dashboard financier'),
    to: '/dashboard/financier',
    icon: 'dashboard',
    roles: [ROLE_NAMES.ADMIN],
    group: tr('Pilotage'),
    keywords: ['accueil', 'chiffre', 'ca', 'statistiques'],
  },
  {
    label: tr('Créances & impayés'),
    to: '/creances',
    icon: 'creances',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE],
    group: tr('Pilotage'),
    keywords: ['dette', 'solde', 'relance'],
  },
  {
    label: tr('Alertes'),
    to: '/alertes',
    icon: 'alert',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE],
    group: tr('Pilotage'),
    keywords: ['notification', 'urgent'],
  },
  {
    label: tr('Réception (Chine)'),
    to: '/reception',
    icon: 'reception',
    roles: [ROLE_NAMES.AGENT_CHINE],
    group: tr('Opérations'),
    keywords: ['pesée', 'enregistrer', 'guangzhou'],
  },
  {
    label: tr('Lots / Manifeste'),
    to: '/lots',
    icon: 'lots',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_GUINEE],
    group: tr('Opérations'),
    keywords: ['groupage', 'lta', 'awb', 'vol'],
  },
  {
    label: tr('Clients'),
    to: '/clients',
    voie: 'TOUS',
    icon: 'client',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_GUINEE],
    group: tr('Opérations'),
    keywords: ['fiche', 'téléphone', 'whatsapp'],
  },
  {
    label: tr('Colis enregistrés'),
    to: '/reception/consultation',
    icon: 'colis',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE],
    group: tr('Opérations'),
    keywords: ['tracking', 'suivi', 'paquet'],
  },
  {
    label: tr('Colis'),
    to: '/colis',
    icon: 'colis',
    roles: [ROLE_NAMES.AGENT_GUINEE],
    group: tr('Opérations'),
    keywords: ['tracking', 'suivi', 'livraison', 'paquet'],
  },
  {
    label: tr('Caisse Madina'),
    to: '/caisse',
    voie: 'TOUS',
    icon: 'caisse',
    roles: [ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER],
    group: tr('Finance'),
    keywords: ['encaisser', 'paiement', 'reçu'],
  },
  {
    label: tr('Factures'),
    to: '/factures',
    icon: 'factures',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER],
    group: tr('Finance'),
    keywords: ['fac', 'pdf'],
  },
  {
    label: tr('Devis et proformas'),
    to: '/devis',
    icon: 'devis',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.AGENT_CHINE],
    group: tr('Finance'),
    keywords: ['devis', 'proforma', 'cotation', 'offre', 'prix'],
  },
  {
    label: tr('Caisse (consultation)'),
    to: '/caisse/consultation',
    voie: 'TOUS',
    icon: 'caisse',
    roles: [ROLE_NAMES.ADMIN],
    group: tr('Finance'),
    keywords: ['journal', 'encaissements'],
  },
  {
    label: tr('Écarts de poids'),
    to: '/ecarts-poids',
    icon: 'scale',
    roles: [ROLE_NAMES.ADMIN],
    group: tr('Paramètres'),
    keywords: ['pesée', 'différence', 'kg'],
  },
  {
    label: tr('Équipe'),
    to: '/equipe',
    voie: 'TOUS',
    icon: 'equipe',
    roles: [ROLE_NAMES.ADMIN],
    group: tr('Paramètres'),
    keywords: ['utilisateur', 'compte', 'agent', 'rôle', 'corridor', 'personnel'],
  },
  {
    label: tr('Taux de change'),
    to: '/parametres/taux-change',
    voie: 'TOUS',
    icon: 'settings',
    roles: [ROLE_NAMES.ADMIN],
    group: tr('Paramètres'),
    keywords: ['devise', 'usd', 'eur', 'cny', 'gnf'],
  },
  {
    label: tr('Espace Client'),
    to: '/portail-client',
    icon: 'client',
    roles: [ROLE_NAMES.CLIENT],
    group: tr('Pilotage'),
  },
];

// Menu des corridors Europe, États-Unis et Canada : documents financiers (Admin, Agent Chine et
// Agent destination de ce corridor ; réglages réservés à l'Admin). Le fichier client est commun à tous les corridors.
const NAV_CORRIDORS: NavItem[] = ESPACES.filter((e) => e.code !== 'GN').flatMap(({ code, label }) => {
  const base = `/corridors/${code.toLowerCase()}`;
  const tous = [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_DESTINATION];
  const mots = [label.toLowerCase(), code.toLowerCase(), 'corridor'];
  return [
    {
      label: tr('Bilan financier'),
      to: `${base}/bilan`,
      icon: 'dashboard',
      roles: tous,
      group: tr('Pilotage'),
      espace: code,
      keywords: [...mots, 'bilan', 'chiffre', 'tableau de bord'],
    },
    {
      label: tr('Encours clients'),
      to: `${base}/encours`,
      icon: 'creances',
      roles: tous,
      group: tr('Pilotage'),
      espace: code,
      keywords: [...mots, 'impayé', 'solde'],
    },
    {
      label: tr('Réception (Chine)'),
      to: `${base}/reception`,
      icon: 'reception',
      roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE],
      group: tr('Opérations'),
      espace: code,
      keywords: [...mots, 'pesée', 'enregistrer', 'nouveau colis', 'guangzhou'],
    },
    {
      label: tr('Clients'),
      to: `${base}/clients`,
      voie: 'TOUS',
      icon: 'client',
      roles: tous,
      group: tr('Opérations'),
      espace: code,
      keywords: [...mots, 'fiche'],
    },
    {
      label: tr('Colis enregistrés'),
      to: `${base}/colis`,
      icon: 'colis',
      roles: tous,
      group: tr('Opérations'),
      espace: code,
      keywords: [...mots, 'colis', 'tracking', 'suivi', 'paquet'],
    },
    {
      label: tr('Lots / Manifeste'),
      to: `${base}/lots`,
      icon: 'lots',
      roles: tous,
      group: tr('Opérations'),
      espace: code,
      keywords: [...mots, 'lot', 'manifeste', 'vol', 'lta'],
    },
    {
      label: tr('Livraisons'),
      to: `${base}/livraisons`,
      voie: 'TOUS',
      icon: 'colis',
      roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_DESTINATION],
      group: tr('Opérations'),
      espace: code,
      keywords: [...mots, 'livraison', 'domicile', 'transporteur', 'suivi'],
    },
    {
      label: tr('Devis et proformas'),
      to: `${base}/devis`,
      icon: 'devis',
      roles: tous,
      group: tr('Finance'),
      espace: code,
      keywords: [...mots, 'devis', 'proforma'],
    },
    {
      label: tr('Factures'),
      to: `${base}/factures`,
      icon: 'factures',
      roles: tous,
      group: tr('Finance'),
      espace: code,
      keywords: [...mots, 'facture'],
    },
    {
      label: tr('Reçus et encaissements'),
      to: `${base}/recus`,
      icon: 'caisse',
      roles: tous,
      group: tr('Finance'),
      espace: code,
      keywords: [...mots, 'reçu', 'paiement', 'caisse'],
    },
    {
      label: tr('Réglages'),
      to: `${base}/reglages`,
      voie: 'TOUS',
      icon: 'settings',
      roles: [ROLE_NAMES.ADMIN],
      group: tr('Paramètres'),
      espace: code,
      keywords: [...mots, 'tarif', 'taxe', 'tva'],
    },
  ] satisfies NavItem[];
});

// Vue globale (Admin) : états financiers de tous les corridors
const NAV_GLOBAL: NavItem[] = [
  {
    label: tr('Dashboard global'),
    to: '/vue-globale',
    icon: 'dashboard',
    roles: [ROLE_NAMES.ADMIN],
    group: tr('Pilotage'),
    espace: 'GLOBAL',
    keywords: ['global', 'consolidé', 'tous les corridors', 'états financiers', 'résultat', 'chiffre'],
  },
];

// Onglet Maritime de chaque espace (Guinée comprise) : bilan et encours, réception au m³ à Guangzhou,
// colis maritimes, conteneurs groupés, puis devis, factures, reçus (Guinée : en USD, dédouanement
// compris), dépenses et rentabilité. Mêmes rôles que l'aérien de l'espace : en Guinée l'Agent Guinée
// et le caissier (encaissements), l'Agent Chine pour la réception et le chiffrage.
const NAV_MARITIME: NavItem[] = ESPACES.flatMap(({ code, label }) => {
  const base = `/corridors/${code.toLowerCase()}/maritime`;
  const guinee = code === 'GN';
  const tous = guinee
    ? [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE]
    : [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_DESTINATION];
  const avecChine = guinee ? [...tous, ROLE_NAMES.AGENT_CHINE] : tous;
  const caisse = guinee ? [...tous, ROLE_NAMES.CAISSIER] : tous;
  const mots = [label.toLowerCase(), code.toLowerCase(), 'maritime', 'bateau', 'mer', 'm3', 'conteneur'];
  const entree = (e: Omit<NavItem, 'espace' | 'voie'>): NavItem => ({ ...e, espace: code, voie: 'MARITIME' });
  const items: NavItem[] = [
    entree({
      label: tr('Bilan maritime'),
      to: `${base}/bilan`,
      icon: 'dashboard',
      roles: tous,
      group: tr('Pilotage'),
      keywords: [...mots, 'bilan', 'chiffre'],
    }),
    entree({
      label: tr('Encours maritimes'),
      to: `${base}/encours`,
      icon: 'creances',
      roles: tous,
      group: tr('Pilotage'),
      keywords: [...mots, 'impayé', 'solde'],
    }),
    entree({
      label: tr('Réception (Chine)'),
      to: `${base}/reception`,
      icon: 'reception',
      roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE],
      group: tr('Opérations'),
      keywords: [...mots, 'réception', 'enregistrer', 'nouveau colis', 'volume', 'guangzhou'],
    }),
    entree({
      label: tr('Colis maritimes'),
      to: `${base}/colis`,
      icon: 'colis',
      roles: avecChine,
      group: tr('Opérations'),
      keywords: [...mots, 'colis', 'tracking', 'suivi', 'paquet'],
    }),
    entree({
      label: tr('Conteneurs'),
      to: `${base}/conteneurs`,
      icon: 'lots',
      roles: avecChine,
      group: tr('Opérations'),
      keywords: [...mots, 'lot', 'groupage', 'navire', 'bl', 'connaissement'],
    }),
    entree({
      label: tr('Devis maritimes'),
      to: `${base}/devis`,
      icon: 'devis',
      roles: avecChine,
      group: tr('Finance'),
      keywords: [...mots, 'devis', 'proforma', 'cotation'],
    }),
    entree({
      label: tr('Factures maritimes'),
      to: `${base}/factures`,
      icon: 'factures',
      roles: caisse,
      group: tr('Finance'),
      keywords: [...mots, 'facture', 'dédouanement'],
    }),
    entree({
      label: tr('Reçus maritimes'),
      to: `${base}/recus`,
      icon: 'caisse',
      roles: caisse,
      group: tr('Finance'),
      keywords: [...mots, 'reçu', 'paiement', 'encaissement'],
    }),
    entree({
      label: tr('Dépenses et rentabilité'),
      to: `${base}/depenses`,
      icon: 'scale',
      // Mêmes droits que les dépenses des lots (lecture et saisie)
      roles: guinee ? tous : [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_DESTINATION],
      group: tr('Finance'),
      keywords: [...mots, 'dépense', 'rentabilité', 'marge', 'coût'],
    }),
  ];
  // Guinée : tarif maritime (USD, dédouanement inclus) et minimum au m³. Ailleurs, les « Réglages »
  // du corridor sont communs aux deux onglets.
  if (guinee) {
    items.push(
      entree({
        label: tr('Réglages maritimes'),
        to: `${base}/reglages`,
        icon: 'settings',
        roles: [ROLE_NAMES.ADMIN],
        group: tr('Paramètres'),
        keywords: [...mots, 'tarif', 'dédouanement', 'usd', 'minimum'],
      }),
    );
  }
  return items;
});

export const NAV_ITEMS: NavItem[] = [...NAV_GLOBAL, ...NAV_GUINEE, ...NAV_CORRIDORS, ...NAV_MARITIME];

// Entrées visibles pour un rôle dans un espace donné et un onglet (Aérien ou Maritime) ; les pages
// communes aux deux voies sont dans les deux onglets. La Vue globale n'a pas d'onglets.
export const itemsDeLEspace = (role: string | undefined, espace: Menu, voie: Voie = 'AERIEN') =>
  NAV_ITEMS.filter(
    (i) =>
      role &&
      i.roles.includes(role) &&
      (i.espace ?? 'GN') === espace &&
      (espace === 'GLOBAL' || i.voie === 'TOUS' || (i.voie ?? 'AERIEN') === voie),
  );

// Entrées propres à un onglet (sans les pages communes) : l'onglet n'est proposé que s'il en a
export const itemsDeLaVoie = (role: string | undefined, espace: Menu, voie: Voie) =>
  itemsDeLEspace(role, espace, voie).filter((i) => i.voie !== 'TOUS');
