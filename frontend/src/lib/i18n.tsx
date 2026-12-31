import { Fragment, ReactNode } from 'react';

// Langue du site : français (d'origine) ou anglais. Le texte français reste écrit dans le code et sert
// de clé ; src/i18n/en.json donne l'anglais. Un texte absent du dictionnaire s'affiche en français.
//   tr('Il reste {0} colis', n)     → texte
//   <p>{trx('Voir {0}', valeur)}</p> → idem dans du JSX, où une valeur peut être un élément
// En anglais, {0|parcel|parcels} choisit le singulier ou le pluriel selon la valeur {0}.
// Changer de langue recharge la page : les textes définis au chargement des modules suivent aussi.

export type Langue = 'fr' | 'en';

const CLE_LANGUE = 'dsl_langue';

// Choix enregistré, sinon langue du téléphone ou de l'ordinateur (français si ce n'est pas l'anglais)
function langueInitiale(): Langue {
  try {
    const choisie = localStorage.getItem(CLE_LANGUE);
    if (choisie === 'fr' || choisie === 'en') return choisie;
  } catch {
    /* stockage bloqué : langue de l'appareil */
  }
  return navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'fr';
}

export let langue: Langue = langueInitiale();
// Format des nombres et des dates (jour/mois/année dans les deux langues)
export let LOCALE = langue === 'en' ? 'en-GB' : 'fr-FR';

let dictionnaire: Record<string, string> = {};

// À attendre avant de charger l'application (voir main.tsx)
export async function chargerLangue(): Promise<void> {
  if (langue === 'en') {
    try {
      dictionnaire = (await import('@/i18n/en.json')).default;
    } catch {
      // Dictionnaire injoignable : le site s'affiche en français plutôt que pas du tout
      langue = 'fr';
      LOCALE = 'fr-FR';
    }
  }
  document.documentElement.lang = langue;
}

export function changerLangue(nouvelle: Langue) {
  if (nouvelle === langue) return;
  try {
    localStorage.setItem(CLE_LANGUE, nouvelle);
  } catch {
    /* stockage bloqué : le choix ne peut pas être retenu */
  }
  window.location.reload();
}

const PARAMETRE = /\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g;

const enTexte = (v: unknown) => (v === null || v === undefined || typeof v === 'boolean' ? '' : String(v));

export function tr(texte: string, ...valeurs: unknown[]): string {
  const modele = dictionnaire[texte] ?? texte;
  if (!valeurs.length) return modele;
  return modele.replace(PARAMETRE, (_, i, singulier, pluriel) =>
    singulier === undefined ? enTexte(valeurs[+i]) : enTexte(valeurs[+i]) === '1' ? singulier : pluriel,
  );
}

export function trx(texte: string, ...valeurs: ReactNode[]): ReactNode {
  if (!valeurs.some((v) => v !== null && typeof v === 'object')) return tr(texte, ...valeurs);
  const modele = dictionnaire[texte] ?? texte;
  // split garde les groupes capturés : texte, indice, singulier, pluriel, texte…
  const morceaux = modele.split(PARAMETRE);
  const noeuds: ReactNode[] = [];
  for (let i = 0; i < morceaux.length; i += 4) {
    noeuds.push(morceaux[i]);
    if (morceaux[i + 1] === undefined) continue;
    const valeur = valeurs[+morceaux[i + 1]];
    noeuds.push(morceaux[i + 2] === undefined ? valeur : enTexte(valeur) === '1' ? morceaux[i + 2] : morceaux[i + 3]);
  }
  return noeuds.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}
