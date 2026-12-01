import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { ROLE_DASHBOARD_ROUTE, ROLE_NAMES } from '@/lib/roles';

// Espaces de travail : un par corridor. Chine → Guinée est l'application d'origine (colis, lots,
// caisse de Madina…) ; Europe, États-Unis et Canada n'ont que leurs documents financiers. Chaque
// espace a son propre menu : rien d'un corridor n'apparaît dans le menu d'un autre.

export type Espace = 'GN' | 'EU' | 'US' | 'CA';

export const ESPACES: { code: Espace; label: string; devise: string }[] = [
  { code: 'GN', label: 'Chine → Guinée', devise: 'GNF' },
  { code: 'EU', label: 'Chine → Europe', devise: 'EUR' },
  { code: 'US', label: 'Chine → États-Unis', devise: 'USD' },
  { code: 'CA', label: 'Chine → Canada', devise: 'CAD' },
];

export const espaceInfo = (code: Espace) => ESPACES.find((e) => e.code === code)!;

// Seuls l'Admin et l'Agent Chine travaillent pour plusieurs corridors ; les autres rôles restent
// dans l'espace Guinée, sans sélecteur
export const peutChangerEspace = (role?: string) => role === ROLE_NAMES.ADMIN || role === ROLE_NAMES.AGENT_CHINE;

// Espace déduit de l'adresse : /corridors/eu/… → Europe ; toute autre page appartient à la Guinée
export function espaceDeChemin(pathname: string): Espace {
  const m = pathname.match(/^\/corridors\/(eu|us|ca)(\/|$)/i);
  return m ? (m[1].toUpperCase() as Espace) : 'GN';
}

// Page d'accueil d'un corridor : son bilan financier
export const accueilCorridor = (code: Exclude<Espace, 'GN'>) => `/corridors/${code.toLowerCase()}/bilan`;

export function useEspace() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const multi = peutChangerEspace(user?.role);
  const espace: Espace = multi ? espaceDeChemin(pathname) : 'GN';

  const changer = useCallback(
    (code: Espace) => {
      navigate(code === 'GN' ? (ROLE_DASHBOARD_ROUTE[user?.role ?? ''] ?? '/') : accueilCorridor(code));
    },
    [navigate, user?.role],
  );

  return { espace, multi, changer };
}
