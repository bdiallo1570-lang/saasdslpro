import { tr } from '@/lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronsUpDown, Globe2, LayoutDashboard } from 'lucide-react';
import { ESPACES, espaceInfo, useEspace } from './espaces';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// Fenêtre de choix du corridor, en haut du menu (comptes qui ont plusieurs corridors). Changer d'espace remplace
// tout le menu par celui du corridor choisi.
export function SelecteurEspace({ compact = false, onChange }: { compact?: boolean; onChange?: () => void }) {
  const { espace, espaces, multi, changer, vueGlobale, peutVueGlobale } = useEspace();
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Fermeture au clic à l'extérieur ou avec Échap
  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOuvert(false);
    };
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false);
    document.addEventListener('mousedown', clic);
    document.addEventListener('keydown', touche);
    return () => {
      document.removeEventListener('mousedown', clic);
      document.removeEventListener('keydown', touche);
    };
  }, [ouvert]);

  if (!multi) return null;
  // Libellé affiché : la Vue globale, ou le corridor ouvert
  const actuel = vueGlobale ? { label: tr('Vue globale'), devise: '' } : espaceInfo(espace);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-label={tr('Corridor : {0}. Changer de corridor', actuel.label)}
        title={compact ? actuel.label : undefined}
        className={`flex w-full items-center gap-2.5 rounded-xl border border-cargo-500/30 bg-cargo-500/10 text-left transition-colors hover:bg-cargo-500/15 dark:border-cargo-400/25 ${
          compact ? 'justify-center px-0 py-2' : 'px-3 py-2'
        }`}
      >
        <Globe2 className="h-4 w-4 shrink-0 text-cargo-700 dark:text-cargo-300" />
        {compact ? (
          <span className="sr-only">{actuel.label}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block font-label text-[9px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                {tr('Corridor')}
              </span>
              <span className="block truncate text-sm font-semibold text-night-900 dark:text-slate-100">
                {actuel.label}
              </span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
          </>
        )}
      </button>

      <AnimatePresence>
        {ouvert && (
          <motion.ul
            role="listbox"
            aria-label={tr('Choisir un corridor')}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className={`absolute z-50 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-night-700 dark:bg-night-900 ${
              compact ? 'left-0 w-56' : 'left-0 right-0'
            }`}
          >
            {peutVueGlobale && (
              <li
                role="option"
                aria-selected={vueGlobale}
                className="mb-1 border-b border-slate-100 pb-1 dark:border-night-700"
              >
                <button
                  type="button"
                  onClick={() => {
                    setOuvert(false);
                    if (!vueGlobale) {
                      changer('GLOBAL');
                      onChange?.();
                    }
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                    vueGlobale
                      ? 'bg-cargo-500/10 font-semibold text-night-900 dark:text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-night-800'
                  }`}
                >
                  <LayoutDashboard className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  <span className="flex-1 whitespace-nowrap">{tr('Vue globale')}</span>
                  <span className="font-label text-[10px] text-slate-500 dark:text-slate-400">TOUS</span>
                  {vueGlobale && <Check className="h-4 w-4 text-cargo-600 dark:text-cargo-400" />}
                </button>
              </li>
            )}
            {ESPACES.filter((e) => espaces.includes(e.code)).map((e) => {
              const choisi = !vueGlobale && e.code === espace;
              return (
                <li key={e.code} role="option" aria-selected={choisi}>
                  <button
                    type="button"
                    onClick={() => {
                      setOuvert(false);
                      if (!choisi) {
                        changer(e.code);
                        onChange?.();
                      }
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                      choisi
                        ? 'bg-cargo-500/10 font-semibold text-night-900 dark:text-white'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-night-800'
                    }`}
                  >
                    <span className="flex-1">{e.label}</span>
                    <span className="font-label text-[10px] text-slate-500 dark:text-slate-400">{e.devise}</span>
                    {choisi && <Check className="h-4 w-4 text-cargo-600 dark:text-cargo-400" />}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
