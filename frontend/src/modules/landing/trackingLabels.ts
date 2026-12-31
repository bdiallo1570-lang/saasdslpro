import { tr } from '@/lib/i18n';
export const COLIS_STATUS_LABELS: Record<string, string> = {
  ENREGISTRE: tr('Enregistré en Chine'),
  ASSIGNE_LOT: tr('Assigné à un lot'),
  ENVOLE: tr('Envolé vers la Guinée'),
  ARRIVE: tr('Arrivé en Guinée'),
  EN_DEDOUANEMENT: tr('En dédouanement'),
  DISPONIBLE_ENTREPOT: tr('Disponible à l’entrepôt de Conakry'),
  EN_LIVRAISON: tr('En cours de livraison'),
  LIVRE: tr('Livré'),
};

// Libellés hors Guinée (Europe, États-Unis, Canada) : ni Conakry ni entrepôt de retrait
const LIBELLES_AUTRES_CORRIDORS: Record<string, string> = {
  ENVOLE: tr('Envolé vers la destination'),
  ARRIVE: tr('Arrivé à destination'),
  DISPONIBLE_ENTREPOT: tr('Prêt à livrer'),
};

// Libellés de la voie maritime (le lot est un conteneur, le voyage se fait en mer)
const LIBELLES_MARITIMES: Record<string, string> = {
  ASSIGNE_LOT: tr('Mis en conteneur'),
  ENVOLE: tr('En mer'),
  ARRIVE: tr('Arrivé au port'),
};

// Libellé du statut d'un colis selon sa destination (Guinée par défaut) et sa voie
export function libelleStatutColis(status: string, corridor?: string | null, transport?: string | null) {
  return (
    (transport === 'MARITIME' ? LIBELLES_MARITIMES[status] : undefined) ??
    (corridor && corridor !== 'GN' ? LIBELLES_AUTRES_CORRIDORS[status] : undefined) ??
    COLIS_STATUS_LABELS[status] ??
    status
  );
}
