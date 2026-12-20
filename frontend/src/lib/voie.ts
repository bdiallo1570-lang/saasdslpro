// ─── Voie de transport : chaque espace a deux onglets, Aérien et Maritime ───
// Le maritime vit sous /corridors/{gn|eu|us|ca}/maritime/… ; les pages communes aux deux voies
// (fichier clients, caisse de Madina, taux de change, équipe, réglages et livraisons des corridors)
// gardent l'onglet choisi en dernier. Le serveur limite les colis et les lots à la voie de l'onglet
// (en-tête X-Transport posé par lib/apiClient.ts).
export type Voie = 'AERIEN' | 'MARITIME';

const CHEMINS_COMMUNS = [
  /^\/clients(\/|$)/,
  /^\/caisse(\/|$)/,
  /^\/parametres(\/|$)/,
  /^\/equipe(\/|$)/,
  /^\/corridors\/(eu|us|ca)\/(clients|livraisons|reglages)(\/|$)/i,
];

export const estCheminMaritime = (pathname: string) => /^\/corridors\/(gn|eu|us|ca)\/maritime(\/|$)/i.test(pathname);
export const estCheminCommun = (pathname: string) => CHEMINS_COMMUNS.some((r) => r.test(pathname));

export const CLE_VOIE = 'dsl_voie';
function voieRetenue(): Voie {
  try {
    return sessionStorage.getItem(CLE_VOIE) === 'MARITIME' ? 'MARITIME' : 'AERIEN';
  } catch {
    return 'AERIEN';
  }
}

// Onglet de l'adresse : maritime, aérien, ou (page commune) le dernier onglet choisi
export function voieDeChemin(pathname: string): Voie {
  if (estCheminMaritime(pathname)) return 'MARITIME';
  return estCheminCommun(pathname) ? voieRetenue() : 'AERIEN';
}
