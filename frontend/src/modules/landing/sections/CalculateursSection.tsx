import { tr } from '@/lib/i18n';
import { CbmCalculator } from '../maritime/CbmCalculator';
import { OffreAerienne, OffreMaritime } from '../corridor/offre';
import { AuroraBackground } from './AuroraBackground';
import { PriceCalculator } from './PriceCalculator';
import { SectionHeading } from './SectionHeading';

interface CalculateursSectionProps {
  isDark: boolean;
  // Offres d'un corridor (Europe, États-Unis, Canada) ; absentes = la Guinée
  offreAir?: OffreAerienne;
  offreMer?: OffreMaritime;
}

// Les deux calculateurs côte à côte : l'avion au kilo, le bateau au mètre cube (l'un sous l'autre sur
// téléphone). Cible des boutons « Simuler mon tarif » et du lien « Tarifs ».
export function CalculateursSection({ isDark, offreAir, offreMer }: CalculateursSectionProps) {
  const inclus = [
    offreAir?.fraisLivraison ? tr('la livraison à domicile') : null,
    offreAir && offreAir.tauxTaxe > 0 ? tr('la {0}', offreAir.libelleTaxe) : null,
  ].filter(Boolean);

  return (
    <section
      id="calculateur"
      className={`relative overflow-hidden py-20 transition-colors duration-300 sm:py-24 ${
        isDark ? 'bg-ink-900' : 'bg-paper-deep'
      }`}
    >
      <AuroraBackground isDark={isDark} />
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          isDark={isDark}
          eyebrow={tr('Nos tarifs')}
          title={tr('Combien coûte votre envoi ?')}
          description={tr(
            'L’avion se paie au kilo, le bateau au mètre cube. Le prix s’affiche en direct, au tarif en vigueur aujourd’hui.{0}',
            inclus.length ? ' ' + tr('Il comprend {0}.', inclus.join(' et ')) : '',
          )}
          className="mb-12"
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <PriceCalculator isDark={isDark} offre={offreAir} />
          <CbmCalculator isDark={isDark} offre={offreMer} />
        </div>
      </div>
    </section>
  );
}
