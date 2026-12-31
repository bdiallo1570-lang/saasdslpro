import { tr } from '@/lib/i18n';
import { useSyncExternalStore } from 'react';
import { apiClient, ApiResponse } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';

// Tarifs au kilo publiés sur la landing, lus en base (GET /pricing) : aucun prix n'est écrit en
// dur dans le site, un changement de tarif côté base est visible immédiatement. Un seul appel
// réseau pour toute la page (calculateur, FAQ, assistant, accroche de la vidéo).

export type PublicCategory = 'STANDARD' | 'RISQUE';

interface PricingRow {
  categoryName: PublicCategory;
  pricePerKg: number;
}

export type PricingState =
  | { status: 'loading' }
  // maritimeUsdM3 : prix du fret maritime au m³ (USD), null si non publié
  | { status: 'ready'; prices: Partial<Record<PublicCategory, number>>; maritimeUsdM3: number | null }
  | { status: 'error' };

let state: PricingState = { status: 'loading' };
let started = false;
const listeners = new Set<() => void>();

function setState(next: PricingState) {
  state = next;
  listeners.forEach((l) => l());
}

async function fetchFromPricing() {
  const res = await apiClient.get<ApiResponse<PricingRow[]> & { maritimeUsdM3?: number | null }>('/pricing');
  const prices: Partial<Record<PublicCategory, number>> = {};
  for (const row of res.data.data ?? []) prices[row.categoryName] = row.pricePerKg;
  return { prices, maritimeUsdM3: res.data.maritimeUsdM3 ?? null };
}

// Secours : la simulation publique (POST /colis/simulate-price) applique le même tarif actif en
// base. Elle couvre un serveur pas encore redéployé avec GET /pricing — sans elle, le calculateur
// restait vide en production tant que le serveur n'était pas à jour.
async function fetchFromSimulation(): Promise<Partial<Record<PublicCategory, number>>> {
  const categories: PublicCategory[] = ['STANDARD', 'RISQUE'];
  const rows = await Promise.all(
    categories.map((categorieTarif) =>
      apiClient.post<ApiResponse<{ pricePerKg: string | number }>>('/colis/simulate-price', {
        categorieTarif,
        poidsKg: 1,
      }),
    ),
  );
  const prices: Partial<Record<PublicCategory, number>> = {};
  rows.forEach((res, i) => {
    const value = Number(res.data.data?.pricePerKg);
    if (Number.isFinite(value) && value > 0) prices[categories[i]] = value;
  });
  return prices;
}

async function load(attempt = 0): Promise<void> {
  try {
    try {
      setState({ status: 'ready', ...(await fetchFromPricing()) });
    } catch {
      // La simulation ne connaît pas le maritime : il s'affiche alors « sur devis »
      setState({ status: 'ready', prices: await fetchFromSimulation(), maritimeUsdM3: null });
    }
  } catch {
    // Le serveur gratuit peut mettre quelques secondes à se réveiller : deux nouvelles tentatives
    if (attempt < 2) {
      setTimeout(() => load(attempt + 1), 2000 * (attempt + 1));
    } else {
      setState({ status: 'error' });
    }
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    load();
  }
  return () => listeners.delete(listener);
}

export function getPricingSnapshot(): PricingState {
  return state;
}

export function usePublicPricing(): PricingState {
  return useSyncExternalStore(subscribe, getPricingSnapshot, getPricingSnapshot);
}

export function priceOf(s: PricingState, category: PublicCategory): number | null {
  return s.status === 'ready' ? (s.prices[category] ?? null) : null;
}

export function formatPricePerKg(value: number): string {
  return `${formatNumber(value)} GNF/kg`;
}

// Phrase tarifaire réutilisée par la FAQ et l'assistant. Sans tarifs chargés, on renvoie vers le
// calculateur plutôt que d'afficher un chiffre qui pourrait être faux.
export function pricingSentence(s: PricingState): string {
  const standard = priceOf(s, 'STANDARD');
  const sensible = priceOf(s, 'RISQUE');
  if (standard === null || sensible === null) {
    return tr(
      'Le tarif au kilo est fixe et dépend de la catégorie : Cargo Standard (habits, chaussures, jouets, articles ménagers…) ou Cargo Sensible (batteries, liquides, électronique, cosmétiques…).',
    );
  }
  return tr(
    'Pour du Cargo Standard (habits, chaussures, jouets, articles ménagers…), c’est {0}. Pour du Cargo Sensible (batteries, liquides, électronique, cosmétiques…), c’est {1}.',
    formatPricePerKg(standard),
    formatPricePerKg(sensible),
  );
}

export function maritimeOf(s: PricingState): number | null {
  return s.status === 'ready' ? s.maritimeUsdM3 : null;
}

// Remplace les repères {{tarifs}} (prix au kilo) et {{maritime}} (prix au m³) d'un texte par les
// tarifs à jour
export function withPrices(text: string, s: PricingState = state): string {
  const maritime = maritimeOf(s);
  return text
    .replace('{{tarifs}}', pricingSentence(s))
    .replace('{{maritime}}', maritime ? tr('{0} USD le m³', maritime) : tr('au mètre cube (CBM)'));
}
