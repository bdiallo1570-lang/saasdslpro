import { ROLE_NAMES } from '@/lib/roles';
import { ESPACES, Menu } from './espaces';

export type NavGroup = 'Pilotage' | 'Opérations' | 'Finance' | 'Paramètres';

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
}

export const NAV_GROUPS: NavGroup[] = ['Pilotage', 'Opérations', 'Finance', 'Paramètres'];

const NAV_GUINEE: NavItem[] = [
  {
    label: 'Dashboard financier',
    to: '/dashboard/financier',
    icon: 'dashboard',
    roles: [ROLE_NAMES.ADMIN],
    group: 'Pilotage',
    keywords: ['accueil', 'chiffre', 'ca', 'statistiques'],
  },
  {
    label: 'Créances & impayés',
    to: '/creances',
    icon: 'creances',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE],
    group: 'Pilotage',
    keywords: ['dette', 'solde', 'relance'],
  },
  {
    label: 'Alertes',
    to: '/alertes',
    icon: 'alert',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE],
    group: 'Pilotage',
    keywords: ['notification', 'urgent'],
  },
  {
    label: 'Réception (Chine)',
    to: '/reception',
    icon: 'reception',
    roles: [ROLE_NAMES.AGENT_CHINE],
    group: 'Opérations',
    keywords: ['pesée', 'enregistrer', 'guangzhou'],
  },
  {
    label: 'Lots / Manifeste',
    to: '/lots',
    icon: 'lots',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_GUINEE],
    group: 'Opérations',
    keywords: ['groupage', 'lta', 'awb', 'vol'],
  },
  {
    label: 'Clients',
    to: '/clients',
    icon: 'client',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_GUINEE],
    group: 'Opérations',
    keywords: ['fiche', 'téléphone', 'whatsapp'],
  },
  {
    label: 'Colis enregistrés',
    to: '/reception/consultation',
    icon: 'colis',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE],
    group: 'Opérations',
    keywords: ['tracking', 'suivi', 'paquet'],
  },
  {
    label: 'Colis',
    to: '/colis',
    icon: 'colis',
    roles: [ROLE_NAMES.AGENT_GUINEE],
    group: 'Opérations',
    keywords: ['tracking', 'suivi', 'livraison', 'paquet'],
  },
  {
    label: 'Caisse Madina',
    to: '/caisse',
    icon: 'caisse',
    roles: [ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER],
    group: 'Finance',
    keywords: ['encaisser', 'paiement', 'reçu'],
  },
  {
    label: 'Factures',
    to: '/factures',
    icon: 'factures',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER],
    group: 'Finance',
    keywords: ['fac', 'pdf'],
  },
  {
    label: 'Devis et proformas',
    to: '/devis',
    icon: 'devis',
    roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.AGENT_CHINE],
    group: 'Finance',
    keywords: ['devis', 'proforma', 'cotation', 'offre', 'prix'],
  },
  {
    label: 'Caisse (consultation)',
    to: '/caisse/consultation',
    icon: 'caisse',
    roles: [ROLE_NAMES.ADMIN],
    group: 'Finance',
    keywords: ['journal', 'encaissements'],
  },
  {
    label: 'Écarts de poids',
    to: '/ecarts-poids',
    icon: 'scale',
    roles: [ROLE_NAMES.ADMIN],
    group: 'Paramètres',
    keywords: ['pesée', 'différence', 'kg'],
  },
  {
    label: 'Équipe',
    to: '/equipe',
    icon: 'equipe',
    roles: [ROLE_NAMES.ADMIN],
    group: 'Paramètres',
    keywords: ['utilisateur', 'compte', 'agent', 'rôle', 'corridor', 'personnel'],
  },
  {
    label: 'Taux de change',
    to: '/parametres/taux-change',
    icon: 'settings',
    roles: [ROLE_NAMES.ADMIN],
    group: 'Paramètres',
    keywords: ['devise', 'usd', 'eur', 'cny', 'gnf'],
  },
  {
    label: 'Espace Client',
    to: '/portail-client',
    icon: 'client',
    roles: [ROLE_NAMES.CLIENT],
    group: 'Pilotage',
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
      label: 'Bilan financier',
      to: `${base}/bilan`,
      icon: 'dashboard',
      roles: tous,
      group: 'Pilotage',
      espace: code,
      keywords: [...mots, 'bilan', 'chiffre', 'tableau de bord'],
    },
    {
      label: 'Encours clients',
      to: `${base}/encours`,
      icon: 'creances',
      roles: tous,
      group: 'Pilotage',
      espace: code,
      keywords: [...mots, 'impayé', 'solde'],
    },
    {
      label: 'Réception (Chine)',
      to: `${base}/reception`,
      icon: 'reception',
      roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE],
      group: 'Opérations',
      espace: code,
      keywords: [...mots, 'pesée', 'enregistrer', 'nouveau colis', 'guangzhou'],
    },
    {
      label: 'Clients',
      to: `${base}/clients`,
      icon: 'client',
      roles: tous,
      group: 'Opérations',
      espace: code,
      keywords: [...mots, 'fiche'],
    },
    {
      label: 'Colis enregistrés',
      to: `${base}/colis`,
      icon: 'colis',
      roles: tous,
      group: 'Opérations',
      espace: code,
      keywords: [...mots, 'colis', 'tracking', 'suivi', 'paquet'],
    },
    {
      label: 'Lots / Manifeste',
      to: `${base}/lots`,
      icon: 'lots',
      roles: tous,
      group: 'Opérations',
      espace: code,
      keywords: [...mots, 'lot', 'manifeste', 'vol', 'lta'],
    },
    {
      label: 'Livraisons',
      to: `${base}/livraisons`,
      icon: 'colis',
      roles: [ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_DESTINATION],
      group: 'Opérations',
      espace: code,
      keywords: [...mots, 'livraison', 'domicile', 'transporteur', 'suivi'],
    },
    {
      label: 'Devis et proformas',
      to: `${base}/devis`,
      icon: 'devis',
      roles: tous,
      group: 'Finance',
      espace: code,
      keywords: [...mots, 'devis', 'proforma'],
    },
    {
      label: 'Factures',
      to: `${base}/factures`,
      icon: 'factures',
      roles: tous,
      group: 'Finance',
      espace: code,
      keywords: [...mots, 'facture'],
    },
    {
      label: 'Reçus et encaissements',
      to: `${base}/recus`,
      icon: 'caisse',
      roles: tous,
      group: 'Finance',
      espace: code,
      keywords: [...mots, 'reçu', 'paiement', 'caisse'],
    },
    {
      label: 'Réglages',
      to: `${base}/reglages`,
      icon: 'settings',
      roles: [ROLE_NAMES.ADMIN],
      group: 'Paramètres',
      espace: code,
      keywords: [...mots, 'tarif', 'taxe', 'tva'],
    },
  ] satisfies NavItem[];
});

// Vue globale (Admin) : états financiers de tous les corridors
const NAV_GLOBAL: NavItem[] = [
  {
    label: 'Dashboard global',
    to: '/vue-globale',
    icon: 'dashboard',
    roles: [ROLE_NAMES.ADMIN],
    group: 'Pilotage',
    espace: 'GLOBAL',
    keywords: ['global', 'consolidé', 'tous les corridors', 'états financiers', 'résultat', 'chiffre'],
  },
];

export const NAV_ITEMS: NavItem[] = [...NAV_GLOBAL, ...NAV_GUINEE, ...NAV_CORRIDORS];

// Entrées visibles pour un rôle dans un espace donné
export const itemsDeLEspace = (role: string | undefined, espace: Menu) =>
  NAV_ITEMS.filter((i) => role && i.roles.includes(role) && (i.espace ?? 'GN') === espace);
