// Doit rester synchronisé avec backend/src/config/roles.ts

export const ROLE_NAMES = {
  ADMIN: 'Admin',
  AGENT_CHINE: 'Agent Chine',
  AGENT_GUINEE: 'Agent Guinée',
  AGENT_DESTINATION: 'Agent destination',
  CAISSIER: 'Caissier',
  CLIENT: 'Client',
} as const;

export type RoleName = (typeof ROLE_NAMES)[keyof typeof ROLE_NAMES];

export const ROLE_DASHBOARD_ROUTE: Record<string, string> = {
  // Admin : la Vue globale (tous les corridors) ; le Dashboard financier est l'accueil de l'espace Guinée
  [ROLE_NAMES.ADMIN]: '/vue-globale',
  [ROLE_NAMES.AGENT_CHINE]: '/reception',
  [ROLE_NAMES.AGENT_GUINEE]: '/caisse',
  [ROLE_NAMES.AGENT_DESTINATION]: '/corridors',
  [ROLE_NAMES.CAISSIER]: '/caisse',
  [ROLE_NAMES.CLIENT]: '/portail-client',
};
