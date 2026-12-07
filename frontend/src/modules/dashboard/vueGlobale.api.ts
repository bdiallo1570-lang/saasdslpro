import { apiClient, ApiResponse } from '@/lib/apiClient';

// Dashboard global (Admin, espace « Vue globale ») : états financiers des quatre corridors, chacun
// dans sa devise et converti dans la devise d'affichage (taux saisis dans « Taux de change »).
// Appel sans filtre de corridor (en-tête X-Corridor « TOUS »).

export type Periode = 'mois' | 'trimestre' | 'annee';
export type DeviseAffichage = 'GNF' | 'EUR' | 'USD';
export type CodeCorridor = 'GN' | 'EU' | 'US' | 'CA';

export interface Etats {
  facture: number;
  encaisse: number;
  reste: number;
  depensesLots: number;
  depensesCaisse: number;
  depenses: number;
  resultat: number;
  // Résultat / encaissé hors taxe (null sans encaissement)
  marge: number | null;
}

export interface Activite {
  colisRecus: number;
  poidsKg: number;
  colisEnRoute: number;
  lotsEnCours: number;
}

export interface CorridorGlobal {
  code: CodeCorridor;
  nom: string;
  devise: string;
  etats: Etats;
  // Dans la devise d'affichage ; null si un taux de change manque
  converti: Etats | null;
  activite: Activite;
}

export type PointEvolution = { mois: string } & Record<CodeCorridor, { facture: number; resultat: number } | null>;

export interface VueGlobale {
  periode: { code: Periode; debut: string; fin: string };
  devise: DeviseAffichage;
  tauxManquants: string[];
  total: Etats & { complet: boolean };
  activiteTotale: Activite;
  corridors: CorridorGlobal[];
  evolution: PointEvolution[];
}

export async function getVueGlobale(periode: Periode, devise: DeviseAffichage) {
  const res = await apiClient.get<ApiResponse<VueGlobale>>('/dashboard/global', {
    params: { periode, devise },
    headers: { 'X-Corridor': 'TOUS' },
  });
  return res.data.data as VueGlobale;
}
