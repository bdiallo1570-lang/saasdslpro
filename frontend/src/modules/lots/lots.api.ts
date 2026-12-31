import { tr } from '@/lib/i18n';
import { apiClient, ApiResponse } from '@/lib/apiClient';
import { Colis } from '@/modules/colis/colis.api';

export type LotStatus = 'EN_RECEPTION' | 'FERME' | 'ENVOLE' | 'ARRIVE' | 'EN_DEDOUANEMENT' | 'EN_ENTREPOT' | 'CLOTURE';

export interface Lot {
  id: string;
  lotNumber: string;
  flightNumber: string | null;
  departureDate: string | null;
  estimatedArrival: string | null;
  customsCost: string | null;
  freightCost: string | null;
  status: LotStatus;
  // Voie maritime : le lot est un conteneur groupé (n° de conteneur, connaissement, navire)
  transport?: 'AERIEN' | 'MARITIME';
  numeroConteneur?: string | null;
  numeroBl?: string | null;
  navire?: string | null;
  // Absents pour l'Agent Chine (donnée financière — voir backend lots.controller.ts presentLot).
  tauxVersGnfFige?: string | null;
  tauxDeviseOrigine?: string | null;
  _count?: { colis: number };
  colis?: Colis[];
}

export const LOT_STATUS_LABELS: Record<LotStatus, string> = {
  EN_RECEPTION: tr('En réception'),
  FERME: tr('Fermé'),
  ENVOLE: tr('Envolé'),
  ARRIVE: tr('Arrivé'),
  EN_DEDOUANEMENT: tr('En dédouanement'),
  EN_ENTREPOT: tr('En entrepôt'),
  CLOTURE: tr('Clôturé'),
};

// Libellés d'un conteneur (voie maritime) : le voyage se fait en mer, l'arrivée au port
const LIBELLES_CONTENEUR: Partial<Record<LotStatus, string>> = {
  ENVOLE: tr('En mer'),
  ARRIVE: tr('Arrivé au port'),
};

// Libellé du statut d'un lot selon l'espace (hors Guinée, « En entrepôt » = « Prêt à livrer ») et sa voie
export function libelleStatutLot(status: LotStatus, espace: string, transport?: string | null) {
  if (transport === 'MARITIME' && LIBELLES_CONTENEUR[status]) return LIBELLES_CONTENEUR[status]!;
  return espace !== 'GN' && status === 'EN_ENTREPOT' ? tr('Prêt à livrer') : LOT_STATUS_LABELS[status];
}

// Adresse de la liste des lots (ou d'un lot) de l'espace : lots aériens, ou conteneurs de l'onglet Maritime
export function cheminLot(espace: string, voie: string, id?: string) {
  const fin = id ? `/${id}` : '';
  if (voie === 'MARITIME') return `/corridors/${espace.toLowerCase()}/maritime/conteneurs${fin}`;
  return espace === 'GN' ? `/lots${fin}` : `/corridors/${espace.toLowerCase()}/lots${fin}`;
}

export async function listLots(): Promise<Lot[]> {
  const res = await apiClient.get<ApiResponse<Lot[]>>('/lots');
  return res.data.data ?? [];
}

export async function getLot(id: string): Promise<Lot> {
  const res = await apiClient.get<ApiResponse<Lot>>(`/lots/${id}`);
  return res.data.data!;
}

// Lot aérien (n° de vol) ou, dans l'onglet Maritime, conteneur (n° de conteneur, navire) : la voie
// vient de l'onglet ouvert (en-tête X-Transport)
export async function createLot(input: { flightNumber?: string; numeroConteneur?: string; navire?: string } = {}) {
  const res = await apiClient.post<ApiResponse<Lot>>('/lots', input);
  return res.data.data!;
}

// Embarquement d'un conteneur : navire, conteneur, connaissement (BL), départ et durée de traversée
export async function setEmbarquementMaritime(
  lotId: string,
  input: { navire: string; numeroConteneur: string; numeroBl?: string; departureDate: string; transitJours: number },
): Promise<Lot> {
  const res = await apiClient.patch<ApiResponse<Lot>>(`/lots/${lotId}/embarquement`, input);
  return res.data.data!;
}

export async function assignColisToLot(lotId: string, colisIds: string[]): Promise<Lot> {
  const res = await apiClient.post<ApiResponse<Lot>>(`/lots/${lotId}/assign-colis`, { colisIds });
  return res.data.data!;
}

export async function setLotFlightInfo(
  lotId: string,
  flightNumber: string,
  departureDate: string,
  transitDurationHours = 30,
): Promise<Lot> {
  const res = await apiClient.patch<ApiResponse<Lot>>(`/lots/${lotId}/flight-info`, {
    flightNumber,
    departureDate,
    transitDurationHours,
  });
  return res.data.data!;
}

export async function updateLotStatus(lotId: string, status: LotStatus): Promise<Lot & { avertissement?: string }> {
  // avertissement : lot bien passé, mais des factures n'ont pas pu être créées (avec la raison)
  const res = await apiClient.patch<ApiResponse<Lot & { avertissement?: string }>>(`/lots/${lotId}/status`, { status });
  return res.data.data!;
}
