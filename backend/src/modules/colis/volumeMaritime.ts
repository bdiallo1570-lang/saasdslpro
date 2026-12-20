// Voie maritime : un colis est facturé au m³ (calculs purs, testés dans __tests__/maritime.test.ts)

// Volume d'un colis en m³ à partir de ses dimensions en cm (4 décimales)
export function volumeM3(longueurCm: number, largeurCm: number, hauteurCm: number) {
  return Math.round(((longueurCm * largeurCm * hauteurCm) / 1_000_000) * 10_000) / 10_000;
}

// Prix d'un colis maritime : volume facturé (au moins le minimum des Réglages) × tarif maritime du
// corridor, dans la devise de ses documents (Guinée : USD)
export function prixMaritime(volume: number, minimumM3: number | null, tarifM3: number) {
  const volumeFacture = Math.max(volume, minimumM3 ?? 0);
  return { volumeFacture, montant: Math.round(volumeFacture * tarifM3 * 100) / 100 };
}
