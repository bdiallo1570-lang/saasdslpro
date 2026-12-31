interface AuroraBackgroundProps {
  isDark: boolean;
}

// Décor de section volontairement sobre : un filet qui s'estompe sur les
// côtés, en haut de la section. Purement décoratif (pointer-events: none), placé en
// absolute derrière le contenu. Remplace l'ancien fond « aurora » (trois taches animées) qui
// chargeait les sections sans rien dire.
export function AuroraBackground({ isDark }: AuroraBackgroundProps) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${
          isDark ? 'via-white/15' : 'via-slate-300'
        }`}
      />
    </div>
  );
}
