import { changerLangue, langue } from '@/lib/i18n';

const LANGUES = [
  { code: 'fr', nom: 'Français' },
  { code: 'en', nom: 'English' },
] as const;

// Choix de la langue du site (FR / EN), à côté du mode clair/sombre. `sombre` : fond sombre permanent
// (haut de page, page de document) ; sinon il suit le thème de l'application.
export function BoutonLangue({ sombre, className = '' }: { sombre?: boolean; className?: string }) {
  const suivre = sombre === undefined;
  const bord = suivre ? 'border-slate-200 dark:border-night-600' : sombre ? 'border-white/20' : 'border-slate-300';
  const repos = suivre
    ? 'text-slate-600 hover:text-night-900 dark:text-slate-300 dark:hover:text-white'
    : sombre
      ? 'text-slate-300 hover:text-white'
      : 'text-slate-600 hover:text-night-900';
  const choisi = suivre
    ? 'bg-night-900 text-white dark:bg-slate-100 dark:text-night-900'
    : sombre
      ? 'bg-white text-night-900'
      : 'bg-night-900 text-white';
  return (
    <div
      role="group"
      aria-label="Langue / Language"
      className={`inline-flex shrink-0 rounded-full border p-0.5 ${bord} ${className}`}
    >
      {LANGUES.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          title={l.nom}
          aria-label={l.nom}
          aria-pressed={langue === l.code}
          onClick={() => changerLangue(l.code)}
          className={`rounded-full px-2 py-1 text-xs font-semibold uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            langue === l.code ? choisi : repos
          }`}
        >
          {l.code}
        </button>
      ))}
    </div>
  );
}
