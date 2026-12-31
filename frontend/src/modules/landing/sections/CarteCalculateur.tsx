import { tr } from '@/lib/i18n';
import { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface CarteCalculateurProps {
  id?: string;
  isDark: boolean;
  icone: LucideIcon;
  titre: string;
  sousTitre: string;
  // Couleur du mode : ambre pour l'avion, cyan pour le bateau
  ton: 'avion' | 'bateau';
  // Côté d'où la carte arrive à l'écran
  depuis: 'gauche' | 'droite';
  saisie: ReactNode;
  visuel: ReactNode;
  resultat: ReactNode;
  action: ReactNode;
}

// Gabarit commun aux deux calculateurs (avion et bateau). Sur ordinateur, les deux cartes partagent
// les cinq mêmes rangées (sous-grille) : en-têtes, saisies, visuels, prix et boutons restent alignés
// d'une carte à l'autre, quelle que soit la longueur des textes.
export function CarteCalculateur({
  id,
  isDark,
  icone: Icone,
  titre,
  sousTitre,
  ton,
  depuis,
  saisie,
  visuel,
  resultat,
  action,
}: CarteCalculateurProps) {
  const couleur =
    ton === 'avion'
      ? isDark
        ? 'bg-ember-400/15 text-ember-300'
        : 'bg-cargo-50 text-cargo-700'
      : isDark
        ? 'bg-cyan-400/15 text-cyan-300'
        : 'bg-cyan-50 text-cyan-700';

  return (
    <motion.article
      id={id}
      aria-label={tr('Calculateur {0}', titre.toLowerCase())}
      initial={{ opacity: 0, y: 56, x: depuis === 'gauche' ? -32 : 32 }}
      whileInView={{ opacity: 1, y: 0, x: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.9, delay: depuis === 'droite' ? 0.12 : 0, ease: EASE_OUT }}
      className={`flex min-w-0 scroll-mt-24 flex-col gap-5 rounded-3xl border p-5 sm:p-8 lg:row-span-5 lg:grid lg:grid-rows-subgrid ${
        isDark ? 'border-white/10 bg-ink-950' : 'border-slate-200 bg-white shadow-card'
      }`}
    >
      <header className="flex items-center gap-4">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${couleur}`}>
          <Icone size={22} strokeWidth={1.75} />
        </span>
        <div>
          <h3 className={`font-editorial text-3xl leading-none ${isDark ? 'text-cream' : 'text-night-900'}`}>
            {titre}
          </h3>
          <p className={`mt-1.5 text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{sousTitre}</p>
        </div>
      </header>
      <div>{saisie}</div>
      <div className="flex h-40 items-center justify-center overflow-hidden">
        <div className="w-full">{visuel}</div>
      </div>
      <div
        className={`flex flex-col justify-center rounded-2xl border px-4 py-5 text-center ${
          isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50'
        }`}
      >
        {resultat}
      </div>
      <div>{action}</div>
    </motion.article>
  );
}

// Bouton principal des deux cartes : même forme, même couleur
export const BOUTON_CALCULATEUR =
  'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cargo-500 px-4 py-3.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-cargo-400 sm:text-base';
