// Voie maritime : un colis est facturé au m³ (calculs purs, testés dans __tests__/maritime.test.ts)

// CBM (m³) de pièces de mêmes dimensions, en cm (4 décimales). L'arrondi se fait sur le total :
// arrondir chaque pièce fausserait un grand nombre de petites pièces.
export function volumeM3(longueurCm: number, largeurCm: number, hauteurCm: number, nombrePieces = 1) {
  return Math.round(((longueurCm * largeurCm * hauteurCm * nombrePieces) / 1_000_000) * 10_000) / 10_000;
}

// CBM d'un colis : celui qui est saisi fait foi ; à défaut, celui des dimensions × pièces.
// null : ni l'un ni l'autre
export function cbmDuColis(d: {
  volumeM3?: number | null;
  longueurCm?: number | null;
  largeurCm?: number | null;
  hauteurCm?: number | null;
  nombrePieces?: number;
}): number | null {
  if (d.volumeM3) return Math.round(d.volumeM3 * 10_000) / 10_000;
  if (d.longueurCm && d.largeurCm && d.hauteurCm) {
    return volumeM3(d.longueurCm, d.largeurCm, d.hauteurCm, d.nombrePieces ?? 1) || null;
  }
  return null;
}

// Prix d'un colis maritime : volume facturé (au moins le minimum des Réglages) × tarif maritime du
// corridor, dans la devise de ses documents (Guinée : USD)
export function prixMaritime(volume: number, minimumM3: number | null, tarifM3: number) {
  const volumeFacture = Math.max(volume, minimumM3 ?? 0);
  return { volumeFacture, montant: Math.round(volumeFacture * tarifM3 * 100) / 100 };
}

// Tarif au m³ accordé à un client : c'est une réduction, il ne dépasse donc pas le tarif normal des
// Réglages (même règle que le Gros volume de l'aérien). Renvoie le message d'erreur, ou null.
export function refusTarifM3(tarifAccorde: number, tarifNormal: number | null, devise: string): string | null {
  if (tarifNormal === null || tarifAccorde <= tarifNormal) return null;
  return `Le tarif accordé ne peut pas dépasser le tarif normal (${tarifNormal} ${devise}/m³).`;
}
