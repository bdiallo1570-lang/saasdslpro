import { LOCALE, tr } from '@/lib/i18n';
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
  // Adresse de la page du corridor sur le site (« / » : l'accueil, qui présente la Guinée)
  chemin: string;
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
    nom: tr('Guinée'),
    chemin: '/',
    couverture: tr('Conakry · entrepôt de Madina'),
    repere: 'Conakry',
    position: [-13.68, 9.64],
  },
  {
    code: 'EU',
    nom: tr('Europe'),
    chemin: '/europe',
    couverture: tr('France · Belgique'),
    repere: tr('Europe'),
    position: [3.2, 49.4],
  },
  {
    code: 'US',
    nom: tr('États-Unis'),
    chemin: '/etats-unis',
    couverture: tr('Amérique du Nord'),
    repere: tr('États-Unis'),
    position: [-86, 38.5],
  },
  {
    code: 'CA',
    nom: tr('Canada'),
    chemin: '/canada',
    couverture: tr('Amérique du Nord'),
    repere: tr('Canada'),
    position: [-73.6, 47],
  },
];

// Numéro WhatsApp principal (Conakry) : contact par défaut quand un corridor n'a pas le sien
export const WHATSAPP_PRINCIPAL = '224628674895';

// ─── Tarifs publics des corridors (un seul appel pour toute la page) ──────

export interface CorridorPublic {
  code: Exclude<DestinationCode, 'GN'>;
  nom: string;
  devise: string;
  whatsapp: string | null;
  email: string | null;
  standardKg: number | null;
  sensibleKg: number | null;
  maritimeM3: number | null;
  // Taxe appliquée aux factures du corridor (0 = aucune) et forfait de livraison à domicile par colis
  tauxTva: number;
  libelleTaxe: string;
  fraisLivraison: number | null;
  transporteurs: string[];
  // Saisis dans les Réglages du corridor (« Page publique du site ») ; null = non renseigné
  couverture: string | null;
  delaiAerien: string | null;
  delaiMaritime: string | null;
  moyensPaiement: string[];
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
  return new Intl.NumberFormat(LOCALE, {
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
  return {
    aerien: c?.standardKg ? `${formatPrixDevise(c.standardKg, c.devise)}/kg` : null,
    maritime: c?.maritimeM3 ? `${formatPrixDevise(c.maritimeM3, c.devise)}/m³` : null,
    whatsapp: whatsappDe(c),
  };
}

export function lienContactWhatsApp(numero: string, destination: string) {
  const message = tr('Bonjour DSL Air Cargo, je souhaite des informations sur un envoi Chine → {0}.', destination);
  return `https://wa.me/${numero}?text=${encodeURIComponent(message)}`;
}

// Numéro WhatsApp d'un corridor (chiffres seuls), le numéro principal s'il n'en a pas de valable
export function whatsappDe(c: Pick<CorridorPublic, 'whatsapp'> | undefined) {
  const chiffres = c?.whatsapp?.replace(/\D/g, '');
  return chiffres && chiffres.length >= 8 ? chiffres : WHATSAPP_PRINCIPAL;
}

// Destination affichée par la landing selon l'adresse (« / » et les liens courts : la Guinée)
export function destinationDuChemin(pathname: string): DestinationCode {
  return DESTINATIONS.find((d) => d.chemin !== '/' && d.chemin === pathname.replace(/\/+$/, ''))?.code ?? 'GN';
}

// Destination choisie par le visiteur, retenue pour sa prochaine visite (navigateur seulement)
const CLE_DESTINATION = 'dsl_destination';

export function destinationRetenue(): DestinationCode | null {
  try {
    const v = localStorage.getItem(CLE_DESTINATION);
    return DESTINATIONS.some((d) => d.code === v) ? (v as DestinationCode) : null;
  } catch {
    return null;
  }
}

export function retenirDestination(code: DestinationCode) {
  try {
    localStorage.setItem(CLE_DESTINATION, code);
  } catch {
    // Navigation privée : le choix n'est simplement pas retenu
  }
}
