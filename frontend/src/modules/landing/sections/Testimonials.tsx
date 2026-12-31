import { tr } from '@/lib/i18n';
import { motion } from 'framer-motion';
import { Tilt } from '@/ui';
import { AuroraBackground } from './AuroraBackground';
import { SectionHeading } from './SectionHeading';

interface TestimonialsProps {
  isDark: boolean;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const TESTIMONIALS = [
  {
    quote: tr('Mes colis de vêtements arrivent à Conakry sans aucun retard. Le suivi WhatsApp est un vrai plus.'),
    name: 'Aissatou B.',
    role: tr('Commerçante à Conakry'),
  },
  {
    quote: tr(
      'En tant qu’importateur d’électronique, la gestion des impayés et la clarté des tarifs au kilo m’ont convaincu.',
    ),
    name: 'Mamadou S.',
    role: tr('Importateur électronique'),
  },
  {
    quote: tr(
      'Le calculateur de prix en ligne m’évite les mauvaises surprises. Je sais exactement combien je vais payer avant d’envoyer.',
    ),
    name: 'Fatoumata C.',
    role: tr('Grossiste textile'),
  },
];

export function Testimonials({ isDark }: TestimonialsProps) {
  return (
    <section
      id="avis"
      className={`relative overflow-hidden py-20 sm:py-24 transition-colors duration-300 ${
        isDark ? 'bg-ink-950' : 'bg-paper'
      }`}
    >
      <AuroraBackground isDark={isDark} />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
        <SectionHeading
          isDark={isDark}
          eyebrow={tr('Ils nous font confiance')}
          title={tr('Ce que disent nos clients')}
          className="mb-14"
        />
        {/* Cartes d'avis : elles arrivent empilées puis s'étalent comme un jeu de cartes ; au survol
            elles s’inclinent vers le pointeur. */}
        <motion.div
          initial="stacked"
          whileInView="spread"
          viewport={{ once: true, margin: '-80px' }}
          className="grid grid-cols-1 md:grid-cols-3 gap-5"
        >
          {TESTIMONIALS.map((t, i) => (
            <motion.div
              key={t.name}
              variants={{
                stacked: { opacity: 0, x: (1 - i) * 220, y: 100, rotate: (i - 1) * 16, scale: 0.82 },
                spread: {
                  opacity: 1,
                  x: 0,
                  y: 0,
                  rotate: 0,
                  scale: 1,
                  transition: { duration: 1.1, delay: 0.1 + i * 0.08, ease: EASE_OUT },
                },
              }}
            >
              <Tilt max={14} className="h-full rounded-2xl">
                <div
                  className={`group relative h-full overflow-hidden rounded-2xl border p-6 flex flex-col transition-colors duration-300 ${
                    isDark
                      ? 'bg-ink-900 border-white/10 hover:border-ember-400/40'
                      : 'bg-white border-slate-200 hover:border-ember-400/60'
                  }`}
                >
                  <p
                    className={`relative flex-1 text-pretty font-editorial text-2xl leading-snug ${isDark ? 'text-cream' : 'text-night-900'}`}
                  >{`«\u00A0${t.quote}\u00A0»`}</p>
                  <div className="relative flex items-center gap-3 mt-6">
                    <div
                      className={`relative h-9 w-9 rounded-full flex items-center justify-center text-sm font-semibold ${
                        isDark ? 'bg-white/10 text-ember-300' : 'bg-cargo-50 text-amber-800'
                      }`}
                    >
                      {t.name.charAt(0)}
                    </div>
                    <div>
                      <p className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-night-900'}`}>{t.name}</p>
                      <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t.role}</p>
                    </div>
                  </div>
                </div>
              </Tilt>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
