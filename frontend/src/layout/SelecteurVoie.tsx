import { tr } from '@/lib/i18n';
import { motion } from 'framer-motion';
import { Plane, Ship } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import type { Voie } from '@/lib/voie';
import { useEspace } from './espaces';
import { NAV_GROUPS, itemsDeLaVoie } from './navConfig';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const VOIES: { voie: Voie; label: string; Icon: typeof Plane }[] = [
  { voie: 'AERIEN', label: tr('Aérien'), Icon: Plane },
  { voie: 'MARITIME', label: tr('Maritime'), Icon: Ship },
];

// Onglets Aérien | Maritime sous le choix du corridor : chaque onglet a son propre menu (colis, lots
// ou conteneurs, finance). Proposés seulement si le rôle a des pages dans les deux voies de l'espace ;
// rien pour la Vue globale.
export function SelecteurVoie({ compact = false, onChange }: { compact?: boolean; onChange?: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { menu, voie } = useEspace();
  if (menu === 'GLOBAL') return null;

  // Première page de chaque onglet pour ce rôle (dans l'ordre du menu : pilotage d'abord)
  const accueil = (v: Voie) => {
    const items = itemsDeLaVoie(user?.role, menu, v);
    return NAV_GROUPS.flatMap((g) => items.filter((i) => i.group === g))[0]?.to;
  };
  const cibles = { AERIEN: accueil('AERIEN'), MARITIME: accueil('MARITIME') };
  if (!cibles.AERIEN || !cibles.MARITIME) return null;

  return (
    <div
      role="tablist"
      aria-label={tr('Voie de transport')}
      className={`flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-night-700 dark:bg-night-800/60 ${
        compact ? 'flex-col gap-1' : 'gap-1'
      }`}
    >
      {VOIES.map(({ voie: v, label, Icon }) => {
        const actif = v === voie;
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={actif}
            title={compact ? label : undefined}
            onClick={() => {
              if (actif) return;
              navigate(cibles[v]!);
              onChange?.();
            }}
            className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-medium transition-colors ${
              actif
                ? 'text-night-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {actif && (
              <motion.span
                layoutId={compact ? 'voie-pastille-compacte' : 'voie-pastille'}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-night-600"
              />
            )}
            <Icon className="relative h-4 w-4" strokeWidth={1.8} />
            {compact ? <span className="sr-only">{label}</span> : <span className="relative">{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
