import { tr } from '@/lib/i18n';
import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { ROLE_DASHBOARD_ROUTE, ROLE_NAMES } from '@/lib/roles';
import { CLE_VOIE, estCheminCommun, voieDeChemin } from '@/lib/voie';

// Espaces de travail : un par corridor (Guinée, Europe, États-Unis, Canada). Chaque espace a son
// propre menu : rien d'un corridor n'apparaît dans le menu d'un autre. Chaque compte ne voit que les
// espaces de ses corridors (voir backend lib/corridorAcces.ts).

export type Espace = 'GN' | 'EU' | 'US' | 'CA';

export const ESPACES: { code: Espace; label: string; devise: string }[] = [
  { code: 'GN', label: tr('Chine → Guinée'), devise: 'GNF' },
  { code: 'EU', label: tr('Chine → Europe'), devise: 'EUR' },
  { code: 'US', label: tr('Chine → États-Unis'), devise: 'USD' },
  { code: 'CA', label: tr('Chine → Canada'), devise: 'CAD' },
];

export const espaceInfo = (code: Espace) => ESPACES.find((e) => e.code === code)!;

// Espace « Vue globale » (Admin) : le dashboard de tous les corridors, avec son propre menu
export const CHEMIN_VUE_GLOBALE = '/vue-globale';
export type Menu = Espace | 'GLOBAL';
export const estVueGlobale = (pathname: string) =>
  pathname === CHEMIN_VUE_GLOBALE || pathname.startsWith(`${CHEMIN_VUE_GLOBALE}/`);

// Accueil de l'espace Guinée : le Dashboard financier pour l'Admin (sa page d'arrivée est la Vue globale)
const accueilGuinee = (role?: string) =>
  role === ROLE_NAMES.ADMIN ? '/dashboard/financier' : (ROLE_DASHBOARD_ROUTE[role ?? ''] ?? '/');

// Corridors accessibles au compte (renvoyés par le serveur à la connexion). Une session ouverte avant
// le multi-corridors ne les a pas : Admin et Agent Chine voient alors tout, les autres la Guinée.
export function espacesDe(user?: { role?: string; corridors?: Espace[] } | null): Espace[] {
  if (user?.corridors?.length) return ESPACES.map((e) => e.code).filter((c) => user.corridors!.includes(c));
  const tous = user?.role === ROLE_NAMES.ADMIN || user?.role === ROLE_NAMES.AGENT_CHINE;
  return tous ? ESPACES.map((e) => e.code) : ['GN'];
}

// Espace déduit de l'adresse : /corridors/eu/… → Europe ; toute autre page appartient à la Guinée
export function espaceDeChemin(pathname: string): Espace {
  const m = pathname.match(/^\/corridors\/(eu|us|ca)(\/|$)/i);
  return m ? (m[1].toUpperCase() as Espace) : 'GN';
}

// Voie de transport (onglets Aérien / Maritime) : règles d'adresse dans lib/voie.ts
export type { Voie } from '@/lib/voie';
export { estCheminCommun, estCheminMaritime } from '@/lib/voie';

// Préfixe des pages maritimes d'un espace
export const prefixeMaritime = (code: Espace) => `/corridors/${code.toLowerCase()}/maritime`;

// Page d'accueil d'un corridor : son bilan financier
export const accueilCorridor = (code: Exclude<Espace, 'GN'>) => `/corridors/${code.toLowerCase()}/bilan`;

export function useEspace() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const espaces = espacesDe(user);
  const multi = espaces.length > 1;
  // Espace de l'adresse s'il est permis au compte, sinon son premier espace (ex. Agent destination)
  const duChemin = espaceDeChemin(pathname);
  const espace: Espace = espaces.includes(duChemin) ? duChemin : espaces[0];
  // Vue globale : Admin qui voit les quatre corridors
  const peutVueGlobale = user?.role === ROLE_NAMES.ADMIN && espaces.length === ESPACES.length;
  const vueGlobale = peutVueGlobale && estVueGlobale(pathname);
  // Menu affiché : celui de la Vue globale, sinon celui de l'espace (corridor) ouvert
  const menu: Menu = vueGlobale ? 'GLOBAL' : espace;
  // Onglet Aérien ou Maritime ; retenu pour les pages communes aux deux voies
  const voie = voieDeChemin(pathname);
  useEffect(() => {
    if (estCheminCommun(pathname)) return;
    try {
      sessionStorage.setItem(CLE_VOIE, voie);
    } catch {
      // Stockage indisponible : l'onglet des pages communes reviendra simplement à l'aérien
    }
  }, [pathname, voie]);

  const changer = useCallback(
    (code: Menu) => {
      navigate(
        code === 'GLOBAL' ? CHEMIN_VUE_GLOBALE : code === 'GN' ? accueilGuinee(user?.role) : accueilCorridor(code),
      );
    },
    [navigate, user?.role],
  );

  return { espace, espaces, multi, changer, menu, vueGlobale, peutVueGlobale, voie };
}

// Page d'arrivée des corridors pour ce compte : son premier corridor hors Guinée, sinon la page
// « accès refusé » (jamais de redirection en boucle vers un corridor non permis)
export function accueilCorridorsDuCompte(user?: { role?: string; corridors?: Espace[] } | null) {
  const c = espacesDe(user).find((e) => e !== 'GN');
  return c ? accueilCorridor(c) : '/acces-refuse';
}

// Adresse d'une page dans l'espace ouvert : /lots reste /lots en Guinée et devient
// /corridors/eu/lots en Europe (mêmes écrans, données du corridor de l'espace)
export function useCheminEspace() {
  const { espace } = useEspace();
  return useCallback(
    (chemin: string) => (espace === 'GN' ? chemin : `/corridors/${espace.toLowerCase()}${chemin}`),
    [espace],
  );
}
