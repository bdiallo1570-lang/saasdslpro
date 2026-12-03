import { useSyncExternalStore } from 'react';
import { apiClient, ApiResponse } from '@/lib/apiClient';
import { formatNumber } from '@/lib/format';
import { formatPricePerKg, maritimeOf, priceOf, PricingState } from '../publicPricing';

// Les destinations du réseau DSL présentées sur la landing : la Guinée (destination principale,
// tarifs de GET /pricing) et les corridors Europe, États-Unis et Canada (GET /pricing/corridors).
// Ici, seulement ce qui ne change pas : noms, pays couverts, position sur le globe. Les prix et le
// WhatsApp de chaque corridor viennent de la base (Réglages du corridor), jamais du code.

export type DestinationCode = 'GN' | 'EU' | 'US' | 'CA';

export interface Destination {
  code: DestinationCode;
  nom: string;
  // Pays ou villes couverts, affichés sous le nom
  couverture: string;
  // Étiquette et position [longitude, latitude] sur le globe
  repere: string;
  position: [number, number];
}

export const HUB = { nom: 'Guangzhou', position: [113.26, 23.13] as [number, number] };

export const DESTINATIONS: Destination[] = [
  {
    code: 'GN',
    nom: 'Guinée',
    couverture: 'Conakry · entrepôt de Madina',
    repere: 'Conakry',
    position: [-13.68, 9.64],
  },
  { code: 'EU', nom: 'Europe', couverture: 'France · Belgique', repere: 'Europe', position: [3.2, 49.4] },
  { code: 'US', nom: 'États-Unis', couverture: 'Amérique du Nord', repere: 'États-Unis', position: [-86, 38.5] },
  { code: 'CA', nom: 'Canada', couverture: 'Amérique du Nord', repere: 'Canada', position: [-73.6, 47] },
];

// Numéro WhatsApp principal (Conakry) : contact par défaut quand un corridor n'a pas le sien
export const WHATSAPP_PRINCIPAL = '224628674895';

// ─── Tarifs publics des corridors (un seul appel pour toute la page) ──────

export interface CorridorPublic {
  code: Exclude<DestinationCode, 'GN'>;
  nom: string;
  devise: string;
  whatsapp: string | null;
  standardKg: number | null;
  sensibleKg: number | null;
  maritimeM3: number | null;
}

type CorridorsState = { status: 'loading' } | { status: 'ready'; corridors: CorridorPublic[] } | { status: 'error' };

let state: CorridorsState = { status: 'loading' };
let started = false;
const listeners = new Set<() => void>();

function setState(next: CorridorsState) {
  state = next;
  listeners.forEach((l) => l());
}

async function load(attempt = 0): Promise<void> {
  try {
    const res = await apiClient.get<ApiResponse<CorridorPublic[]>>('/pricing/corridors');
    setState({ status: 'ready', corridors: res.data.data ?? [] });
  } catch {
    // Serveur gratuit qui se réveille : deux nouvelles tentatives ; ensuite « Sur devis » partout
    if (attempt < 2) setTimeout(() => load(attempt + 1), 2000 * (attempt + 1));
    else setState({ status: 'error' });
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

export function usePublicCorridors(): CorridorsState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}

// ─── Prix affichés « à partir de » ────────────────────────────────────────

export function formatPrixDevise(valeur: number, devise: string) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: devise,
    minimumFractionDigits: Number.isInteger(valeur) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(valeur);
}

export interface PrixDestination {
  // null : tarif pas encore publié (« Sur devis ») ; undefined : en cours de chargement
  aerien: string | null | undefined;
  maritime: string | null | undefined;
  whatsapp: string;
}

export function prixDestination(
  code: DestinationCode,
  guinee: PricingState,
  corridors: CorridorsState,
): PrixDestination {
  if (code === 'GN') {
    if (guinee.status === 'loading') return { aerien: undefined, maritime: undefined, whatsapp: WHATSAPP_PRINCIPAL };
    const standard = priceOf(guinee, 'STANDARD');
    const maritime = maritimeOf(guinee);
    return {
      aerien: standard !== null ? formatPricePerKg(standard) : null,
      maritime: maritime !== null ? `${formatNumber(maritime)} USD/m³` : null,
      whatsapp: WHATSAPP_PRINCIPAL,
    };
  }
  if (corridors.status === 'loading') return { aerien: undefined, maritime: undefined, whatsapp: WHATSAPP_PRINCIPAL };
  const c = corridors.status === 'ready' ? corridors.corridors.find((x) => x.code === code) : undefined;
  const chiffres = c?.whatsapp?.replace(/\D/g, '');
  return {
    aerien: c?.standardKg ? `${formatPrixDevise(c.standardKg, c.devise)}/kg` : null,
    maritime: c?.maritimeM3 ? `${formatPrixDevise(c.maritimeM3, c.devise)}/m³` : null,
    whatsapp: chiffres && chiffres.length >= 8 ? chiffres : WHATSAPP_PRINCIPAL,
  };
}

export function lienContactWhatsApp(numero: string, destination: string) {
  const message = `Bonjour DSL Air Cargo, je souhaite des informations sur un envoi Chine → ${destination}.`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(message)}`;
}
