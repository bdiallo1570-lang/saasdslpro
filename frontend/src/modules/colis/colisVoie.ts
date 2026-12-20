import type { CodeFinance } from '@/modules/corridors/corridors.api';
import type { Colis } from './colis.api';

// Colis réglé par les documents du corridor (acomptes, facture à l'arrivée du lot ou du conteneur) :
// hors Guinée, et tout colis maritime (Guinée comprise, en USD)
export function corridorDuColis(colis: Pick<Colis, 'corridor' | 'transport'>): CodeFinance | null {
  const corridor = colis.corridor ?? 'GN';
  if (corridor !== 'GN' || colis.transport === 'MARITIME') return corridor;
  return null;
}

// Adresse du lot (aérien) ou du conteneur (maritime) d'un colis
export function cheminLotDuColis(colis: Pick<Colis, 'corridor' | 'transport' | 'lotId'>) {
  const corridor = (colis.corridor ?? 'GN').toLowerCase();
  if (colis.transport === 'MARITIME') return `/corridors/${corridor}/maritime/conteneurs/${colis.lotId}`;
  return corridor === 'gn' ? `/lots/${colis.lotId}` : `/corridors/${corridor}/lots/${colis.lotId}`;
}
