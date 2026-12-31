import { LOCALE } from '@/lib/i18n';
import { apiClient, ApiResponse } from '@/lib/apiClient';
import { SousTotalCategorie } from './depenses.api';

export interface RentabiliteLot {
  // Devise des montants (GNF en Guinée ; EUR, USD, CAD pour les autres corridors)
  devise?: string;
  lotNumber: string;
  revenus: { caFactureGnf: number; encaissementsGnf: number; creancesEnCoursGnf: number };
  depenses: { parCategorie: SousTotalCategorie[]; totalGnf: number };
  resultats: {
    margeBruteGnf: number;
    margeEncaisseeGnf: number;
    tauxMargePourcent: number;
    coutRevientParKgGnf: number;
    margeParKgGnf: number;
    poidsTaxableTotalKg: number;
  };
}

export async function getRentabiliteLot(lotId: string): Promise<RentabiliteLot> {
  const res = await apiClient.get<ApiResponse<RentabiliteLot>>(`/lots/${lotId}/rentabilite`);
  return res.data.data!;
}

export async function downloadBilanPdf(lotId: string, lotNumber: string): Promise<void> {
  const res = await apiClient.get(`/lots/${lotId}/bilan.pdf`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = url;
  link.download = `rapport-${lotNumber}.pdf`;
  link.click();
  window.URL.revokeObjectURL(url);
}

// Montant d'un lot dans sa devise : GNF arrondi (Guinée), €, $ et $CA au centime. L'espace fine
// du format français est remplacée par une espace insécable (même règle que formatNumber).
const ESPACE_FINE = new RegExp(String.fromCharCode(0x202f), 'g');
const INSECABLE = String.fromCharCode(0xa0);
export function formatMontantLot(value: number, devise = 'GNF') {
  const nombre =
    devise === 'GNF'
      ? Math.round(value).toLocaleString(LOCALE)
      : value.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${nombre.replace(ESPACE_FINE, INSECABLE)} ${devise}`;
}
