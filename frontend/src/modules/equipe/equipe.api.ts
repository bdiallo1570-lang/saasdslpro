import { apiClient, ApiResponse } from '@/lib/apiClient';
import type { Espace } from '@/layout/espaces';

// Comptes de l'équipe (page Équipe, Admin) : rôle, corridors rattachés, activation

export interface MembreEquipe {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
  // Corridors choisis par l'Admin (Agent destination, Caissier)
  corridors: Espace[];
  // Corridors réellement accessibles (selon le rôle)
  corridorsEffectifs: Espace[];
}

export interface NouveauMembre {
  fullName: string;
  phoneNumber: string;
  email?: string;
  roleName: string;
  corridors: Espace[];
  motDePasse: string;
}

export interface ModificationMembre {
  fullName?: string;
  roleName?: string;
  corridors?: Espace[];
  isActive?: boolean;
  motDePasse?: string;
}

export async function listEquipe() {
  const res = await apiClient.get<ApiResponse<MembreEquipe[]>>('/equipe');
  return res.data.data ?? [];
}

export async function creerMembre(input: NouveauMembre) {
  const res = await apiClient.post<ApiResponse<MembreEquipe>>('/equipe', input);
  return res.data.data as MembreEquipe;
}

export async function modifierMembre(id: string, input: ModificationMembre) {
  const res = await apiClient.patch<ApiResponse<MembreEquipe>>(`/equipe/${id}`, input);
  return res.data.data as MembreEquipe;
}
