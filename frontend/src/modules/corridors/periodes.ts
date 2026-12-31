import { tr } from '@/lib/i18n';
// Périodes proposées par le bilan et la rentabilité d'un corridor (bornes incluses, heure locale)

export type Periode = 'mois' | 'moisDernier' | 'annee' | 'tout';

export const PERIODES: { key: Periode; label: string }[] = [
  { key: 'mois', label: tr('Ce mois') },
  { key: 'moisDernier', label: tr('Mois dernier') },
  { key: 'annee', label: tr('Cette année') },
  { key: 'tout', label: tr('Depuis le début') },
];

const jour = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function bornes(p: Periode): { du?: string; au?: string } {
  const n = new Date();
  if (p === 'mois') return { du: jour(new Date(n.getFullYear(), n.getMonth(), 1)), au: jour(n) };
  if (p === 'moisDernier') {
    return {
      du: jour(new Date(n.getFullYear(), n.getMonth() - 1, 1)),
      au: jour(new Date(n.getFullYear(), n.getMonth(), 0)),
    };
  }
  if (p === 'annee') return { du: jour(new Date(n.getFullYear(), 0, 1)), au: jour(n) };
  return {};
}
