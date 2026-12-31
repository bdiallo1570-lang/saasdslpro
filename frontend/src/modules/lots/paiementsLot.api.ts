import { tr } from '@/lib/i18n';
import { apiClient, ApiResponse } from '@/lib/apiClient';

export type StatutPaiementColis = 'IMPAYE' | 'PARTIEL' | 'SOLDE' | 'TROP_PERCU';
export type ModePaiement = 'ESPECES' | 'ORANGE_MONEY' | 'MTN_MOMO' | 'VIREMENT' | 'AUTRE';

export const MODE_PAIEMENT_LABELS: Record<ModePaiement, string> = {
  ESPECES: tr('Espèces'),
  ORANGE_MONEY: 'Orange Money',
  MTN_MOMO: 'MTN Mobile Money',
  VIREMENT: tr('Virement bancaire'),
  AUTRE: 'Autre',
};

export const STATUT_PAIEMENT_LABELS: Record<StatutPaiementColis, string> = {
  IMPAYE: tr('Impayé'),
  PARTIEL: tr('Partiel'),
  SOLDE: tr('Soldé'),
  TROP_PERCU: tr('Trop-perçu'),
};

export interface ClientColisPaiement {
  trackingId: string;
  colisId: string;
  dûGnf: number;
  payéGnf: number;
  resteGnf: number;
  statutPaiement: StatutPaiementColis;
}

export interface ClientPaiementsGroupe {
  client: { id: string; clientCode: string; fullName: string; phoneGn: string | null; phoneWhatsapp: string | null };
  dûGnf: number;
  payéGnf: number;
  resteGnf: number;
  colis: ClientColisPaiement[];
}

export interface LotColisPaiement {
  colisId: string;
  trackingId: string;
  client: { id: string; fullName: string };
  dûGnf: number;
  payéGnf: number;
  resteGnf: number;
  statutPaiement: StatutPaiementColis;
}

export interface LotPaiementsGroupe {
  lot: { id: string; lotNumber: string; flightNumber: string | null; status: string };
  dûGnf: number;
  payéGnf: number;
  resteGnf: number;
  solde: boolean;
  colis: LotColisPaiement[];
}

export interface Paiement {
  id: string;
  factureId: string;
  montant: string;
  currency: string;
  tauxVersGnf: string;
  method: ModePaiement;
  createdAt: string;
}

export interface CreatePaiementColisInput {
  colisId: string;
  montant: number;
  currency: string;
  tauxVersGnf?: number;
  method: ModePaiement;
  reference?: string;
  datePaiement?: string;
  commentaire?: string;
}

export async function getPaiementsParClient(lotId: string): Promise<ClientPaiementsGroupe[]> {
  const res = await apiClient.get<ApiResponse<ClientPaiementsGroupe[]>>(`/lots/${lotId}/paiements/par-client`);
  return res.data.data ?? [];
}

// Vue globale "Caisse Madina" — tous les colis facturés groupés par lot, avec dû/payé/reste
// et le flag `solde` (tous les colis du lot sont soldés) pour le badge "lot traité".
export async function getPaiementsParLot(): Promise<LotPaiementsGroupe[]> {
  const res = await apiClient.get<ApiResponse<LotPaiementsGroupe[]>>('/lots/paiements/par-lot');
  return res.data.data ?? [];
}

export async function listPaiementsByLot(lotId: string): Promise<Paiement[]> {
  const res = await apiClient.get<ApiResponse<Paiement[]>>(`/lots/${lotId}/paiements`);
  return res.data.data ?? [];
}

export async function createPaiementColis(
  lotId: string,
  input: CreatePaiementColisInput,
): Promise<{ paiement: Paiement; avertissement: string | null }> {
  const res = await apiClient.post<{ success: boolean; data: Paiement; avertissement: string | null }>(
    `/lots/${lotId}/paiements`,
    input,
  );
  return { paiement: res.data.data, avertissement: res.data.avertissement };
}

export async function listPaiementsForColis(colisId: string): Promise<Paiement[]> {
  const res = await apiClient.get<ApiResponse<Paiement[]>>(`/colis/${colisId}/paiements`);
  return res.data.data ?? [];
}

export async function downloadRecuPaiement(paiementId: string): Promise<void> {
  const res = await apiClient.get(`/paiements/${paiementId}/recu-pdf`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  // Même numéro que celui imprimé sur le reçu
  link.download = `recu-R-${paiementId.slice(0, 8).toUpperCase()}.pdf`;
  link.click();
  // Libéré après coup : certains navigateurs lisent l'URL après le clic
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
