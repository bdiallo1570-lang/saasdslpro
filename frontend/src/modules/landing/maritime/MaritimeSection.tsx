import { tr } from '@/lib/i18n';
import { SectionHeading } from '../sections/SectionHeading';
import { SeaRouteScene } from './SeaRouteScene';
import { AirVsSea } from './AirVsSea';

// Fret maritime : la traversée épinglée au défilement (toujours sombre, comme la vidéo
// d'accueil), puis le comparatif avion/bateau. Le calculateur de
// volume est à côté du calculateur aérien (voir sections/CalculateursSection.tsx).
export function MaritimeSection({ isDark }: { isDark: boolean }) {
  return (
    <section aria-label={tr('Fret maritime')}>
      <SeaRouteScene />
      <div
        id="comparatif-maritime"
        data-nuit={isDark || undefined}
        className={`relative py-20 sm:py-24 transition-colors duration-300 ${isDark ? 'bg-ink-950' : 'bg-white'}`}
      >
        <div className="mx-auto max-w-5xl space-y-12 px-4 sm:px-6">
          <SectionHeading
            isDark={isDark}
            eyebrow={tr('Avion ou bateau ?')}
            title={tr('Le bon mode pour chaque envoi')}
            description={tr('L’avion pour la vitesse, le bateau pour le volume. Même équipe, même suivi.')}
          />
          <AirVsSea isDark={isDark} />
        </div>
      </div>
    </section>
  );
}
