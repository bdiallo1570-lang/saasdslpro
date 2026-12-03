export const COLIS_STATUS_LABELS: Record<string, string> = {
  ENREGISTRE: 'Enregistré en Chine',
  ASSIGNE_LOT: 'Assigné à un lot',
  ENVOLE: 'Envolé vers la Guinée',
  ARRIVE: 'Arrivé en Guinée',
  EN_DEDOUANEMENT: 'En dédouanement',
  DISPONIBLE_ENTREPOT: "Disponible à l'entrepôt de Conakry",
  EN_LIVRAISON: 'En cours de livraison',
  LIVRE: 'Livré',
};

// Libellés hors Guinée (Europe, États-Unis, Canada) : ni Conakry ni entrepôt de retrait
const LIBELLES_AUTRES_CORRIDORS: Record<string, string> = {
  ENVOLE: 'Envolé vers la destination',
  ARRIVE: 'Arrivé à destination',
  DISPONIBLE_ENTREPOT: 'Prêt à livrer',
};

// Libellé du statut d'un colis selon sa destination (Guinée par défaut)
export function libelleStatutColis(status: string, corridor?: string | null) {
  return (
    (corridor && corridor !== 'GN' ? LIBELLES_AUTRES_CORRIDORS[status] : undefined) ??
    COLIS_STATUS_LABELS[status] ??
    status
  );
}
