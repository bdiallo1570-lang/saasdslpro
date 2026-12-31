import { LOCALE, tr } from '@/lib/i18n';
import { useState } from 'react';

// CBM (m³) d'un colis maritime. Le CBM fait foi pour le prix ; les dimensions × nombre de pièces ne
// servent qu'à le calculer. Mêmes règles que le serveur (backend colis/volumeMaritime.ts).

export interface MesuresCbm {
  cbm: string;
  longueur: string;
  largeur: string;
  hauteur: string;
  pieces: string;
}

export const MESURES_VIDES: MesuresCbm = { cbm: '', longueur: '', largeur: '', hauteur: '', pieces: '1' };

// CBM de pièces de mêmes dimensions (cm), arrondi à 4 décimales sur le total ; null si incomplet
export function cbmDesDimensions({ longueur, largeur, hauteur, pieces }: Omit<MesuresCbm, 'cbm'>): number | null {
  const [l, w, h, p] = [longueur, largeur, hauteur, pieces].map(Number);
  if (!(l > 0 && w > 0 && h > 0 && Number.isInteger(p) && p > 0)) return null;
  return Math.round(((l * w * h * p) / 1_000_000) * 10_000) / 10_000 || null;
}

export const dimensionsRemplies = (m: MesuresCbm) =>
  [m.longueur, m.largeur, m.hauteur].filter((v) => v.trim() !== '').length;

export type ErreursCbm = Partial<Record<'cbm' | 'dimensions' | 'pieces', string>>;

export function validerCbm(m: MesuresCbm): ErreursCbm {
  const e: ErreursCbm = {};
  const cbm = Number(m.cbm);
  if (!(cbm >= 0.0001)) e.cbm = tr('Indiquez le CBM, ou les dimensions ci-dessous pour le calculer.');
  else if (cbm > 1000) e.cbm = tr('Ce CBM est trop grand : indiquez un volume en m³.');
  const n = dimensionsRemplies(m);
  if ((n > 0 && n < 3) || (n === 3 && [m.longueur, m.largeur, m.hauteur].some((v) => !(Number(v) > 0)))) {
    e.dimensions = tr('Complétez les trois dimensions, ou laissez-les vides.');
  }
  const p = Number(m.pieces);
  if (!Number.isInteger(p) || p < 1) e.pieces = tr('Nombre entier, 1 au minimum.');
  return e;
}

// Saisie du CBM : changer une dimension ou le nombre de pièces recalcule le CBM dès que les trois
// dimensions sont là ; un CBM tapé à la main reste tel quel
export function useMesuresCbm(initial: MesuresCbm = MESURES_VIDES) {
  const [mesures, setMesures] = useState(initial);
  const [erreurs, setErreurs] = useState<ErreursCbm>({});

  function changer(cle: keyof MesuresCbm, valeur: string) {
    setErreurs({});
    setMesures((m) => {
      const suivant = { ...m, [cle]: valeur };
      if (cle === 'cbm') return suivant;
      const calcule = cbmDesDimensions(suivant);
      return calcule === null ? suivant : { ...suivant, cbm: String(calcule) };
    });
  }
  function valider() {
    const e = validerCbm(mesures);
    setErreurs(e);
    return Object.keys(e).length === 0;
  }
  return { mesures, erreurs, changer, valider, reinitialiser: () => setMesures(MESURES_VIDES) };
}

export const formatCbm = (v: number) => v.toLocaleString(LOCALE, { maximumFractionDigits: 4 });

export const montant2 = (v: number) => v.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Message d'erreur du tarif réduit, ou null (mêmes règles que le serveur : tarifNegocieM3)
export function erreurTarifM3(valeur: string | null, plafond: number | null): string | null {
  if (valeur === null) return null;
  if (!(Number(valeur) >= 0.01)) return tr('Indiquez le tarif accordé au m³.');
  if (plafond !== null && Number(valeur) > plafond) return tr('Au maximum le tarif normal : {0}.', montant2(plafond));
  return null;
}
