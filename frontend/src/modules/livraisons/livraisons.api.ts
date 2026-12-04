import { apiClient, ApiResponse } from '@/lib/apiClient';

// Livraison à domicile (Europe, États-Unis, Canada) : les requêtes portent le corridor de l'espace
// ouvert (voir lib/apiClient.ts), le serveur ne renvoie que ses colis.

export type EtatLivraison = 'a_livrer' | 'en_livraison' | 'livre';

export interface ColisALivrer {
  id: string;
  trackingId: string;
  description: string;
  poidsReelKg: number;
  montantEstime: number;
  currency: string;
  status: string;
  lotNumber: string | null;
  client: { id: string; fullName: string; clientCode: string; telephone: string | null; adresse: string | null };
  // Facture du colis soldée, ou départ débloqué par l'Admin
  departAutorise: boolean;
  // Facture émise à l'arrivée du lot (une par client et par lot)
  facture: { id: string; numero: string; status: string; totalTtc: number; paye: number } | null;
  livraison: {
    transporteur: string | null;
    numeroSuivi: string | null;
    adresse: string | null;
    frais: number | null;
    devise: string | null;
    debloqueeManuel: boolean;
    deblocageMotif: string | null;
    departAt: string | null;
    livreAt: string | null;
    note: string | null;
  } | null;
}

export interface ReglagesLivraison {
  fraisLivraison: number | null;
  transporteurs: string[];
  devise: string;
}

export async function listLivraisons(etat: EtatLivraison) {
  const res = await apiClient.get<ApiResponse<ColisALivrer[]>>('/livraisons', { params: { etat } });
  return res.data.data ?? [];
}

export async function getReglagesLivraison() {
  const res = await apiClient.get<ApiResponse<ReglagesLivraison>>('/livraisons/reglages');
  return res.data.data as ReglagesLivraison;
}

export async function debloquerLivraison(colisId: string, motif: string) {
  await apiClient.post(`/livraisons/${colisId}/debloquer`, { motif });
}

export async function partirEnLivraison(
  colisId: string,
  input: { transporteur: string; numeroSuivi?: string; adresse: string; frais?: number },
) {
  await apiClient.post(`/livraisons/${colisId}/depart`, input);
}

export async function marquerLivre(colisId: string, input: { dateLivraison?: string; note?: string }) {
  await apiClient.post(`/livraisons/${colisId}/livre`, input);
}
