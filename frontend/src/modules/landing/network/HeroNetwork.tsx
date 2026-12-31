import { tr } from '@/lib/i18n';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Plane, Ship } from 'lucide-react';
import { scrollToId } from '@/lib/smoothScroll';
import { TrackingPanel } from '../sections/TrackingPanel';
import { FondCorridor } from '../sections/FondCorridor';
import { FONDS_DESTINATION } from '../photos';
import { usePublicPricing } from '../publicPricing';
import { FlagIcon } from './FlagIcon';
import { NetworkGlobe, GlobeRoute } from './NetworkGlobe';
import { DESTINATIONS, DestinationCode, HUB, prixDestination, usePublicCorridors } from './destinations';

// Écran d'accueil : le réseau DSL sur un globe (départ de Guangzhou vers la Guinée, l'Europe, les
// États-Unis et le Canada), le message principal et les actions. Le globe passe d'une destination
// à l'autre toute seule ; un clic sur une destination (ou sur le globe) reprend la main.
// Remplace la vidéo au défilement (VideoScrollStory, conservée : voir HomePage).

const GLOBE_HUB = { label: HUB.nom, position: HUB.position };
const GLOBE_ROUTES: GlobeRoute[] = DESTINATIONS.map((d) => ({ code: d.code, label: d.repere, to: d.position }));
const CYCLE_MS = 5500;
const EASE = [0.16, 1, 0.3, 1] as const;

interface HeroNetworkProps {
  onSimulateClick: () => void;
  // Vrai quand l'ouverture animée s'ouvre : l'écran se compose alors
  ready: boolean;
}

export function HeroNetwork({ onSimulateClick, ready }: HeroNetworkProps) {
  const [active, setActive] = useState<DestinationCode>('GN');
  const [auto, setAuto] = useState(true);
  const guinee = usePublicPricing();
  const corridors = usePublicCorridors();

  // Tour automatique des destinations, jusqu'au premier choix du visiteur
  useEffect(() => {
    if (!auto || !ready) return;
    const t = setInterval(() => {
      setActive((a) => DESTINATIONS[(DESTINATIONS.findIndex((d) => d.code === a) + 1) % DESTINATIONS.length].code);
    }, CYCLE_MS);
    return () => clearInterval(t);
  }, [auto, ready]);

  const stopAuto = useCallback(() => setAuto(false), []);
  const dest = DESTINATIONS.find((d) => d.code === active)!;
  const prix = prixDestination(active, guinee, corridors);

  return (
    <section
      id="suivi"
      aria-label={tr('DSL Air Cargo, fret depuis la Chine')}
      className="relative -mt-[110px] overflow-hidden bg-ink-950 text-cream"
    >
      {/* Fond propre à la Guinée : Conakry en diaporama (aéroport, port autonome, Grande Mosquée) */}
      <FondCorridor photos={FONDS_DESTINATION.GN} />
      {/* Par-dessus : lueur ambrée derrière le globe */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_72%_48%,rgba(255,179,92,0.10),transparent_70%)]" />
      </div>

      <div className="relative mx-auto grid min-h-svh max-w-7xl grid-cols-1 items-center gap-6 px-6 pb-24 pt-36 sm:px-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-4 lg:pb-28 lg:pt-32">
        {/* Message et actions */}
        <div className="relative z-10 text-center lg:text-left">
          <Apparition on={ready} delay={0.1}>
            <p className="text-sm font-semibold text-ember-300 sm:text-base">
              {tr('Fret aérien et maritime depuis la Chine')}
            </p>
          </Apparition>

          <h1 className="mt-6 font-editorial text-[2.8rem] font-normal leading-[0.98] tracking-tight text-cream sm:text-6xl lg:text-[4.2rem] xl:text-[4.7rem]">
            <Apparition on={ready} delay={0.25} as="span" className="block">
              {tr('Vos achats en Chine,')}
            </Apparition>
            <Apparition on={ready} delay={0.4} as="span" className="block italic text-ember-300">
              {tr('livrés là où vous êtes')}
            </Apparition>
          </h1>

          <Apparition on={ready} delay={0.6}>
            <p className="mx-auto mt-7 max-w-xl text-pretty text-base leading-relaxed text-cream/85 sm:text-lg lg:mx-0">
              {tr(
                'De notre entrepôt de Guangzhou jusqu’en Guinée, en Europe, aux États-Unis et au Canada : un seul partenaire, des tarifs clairs et un suivi à chaque étape.',
              )}
            </p>
          </Apparition>

          <Apparition on={ready} delay={0.75}>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 lg:justify-start">
              <TrackingPanel onSimulateClick={onSimulateClick} />
              <button
                type="button"
                onClick={() => scrollToId('destinations')}
                className="group mt-7 inline-flex items-center gap-2 py-2 text-sm font-medium text-cream/80 transition-colors hover:text-cream"
              >
                {tr('Voir les destinations')}
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
              </button>
            </div>
          </Apparition>

          {/* Choix de la destination affichée sur le globe */}
          <Apparition on={ready} delay={0.95}>
            <div className="mt-10">
              <p className="text-sm text-cream/75">{tr('Voir le trajet et les prix vers')}</p>
              <div
                role="group"
                aria-label={tr('Destination affichée sur le globe')}
                className="mt-3 flex flex-wrap justify-center gap-2 lg:justify-start"
              >
                {DESTINATIONS.map((d) => {
                  const on = d.code === active;
                  return (
                    <button
                      key={d.code}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        stopAuto();
                        setActive(d.code);
                      }}
                      className={`relative inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm transition-colors duration-300 ${
                        on
                          ? 'border-ember-400/50 bg-ember-400/10 text-cream'
                          : 'border-white/20 bg-ink-950/50 text-cream/85 hover:border-white/25 hover:text-cream'
                      }`}
                    >
                      <FlagIcon code={d.code} className="h-3.5 w-5" />
                      {d.nom}
                      {on && auto && (
                        <motion.span
                          key={`${d.code}-progression`}
                          aria-hidden="true"
                          className="absolute inset-x-3 -bottom-px h-px origin-left bg-ember-400/80"
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: CYCLE_MS / 1000, ease: 'linear' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </Apparition>
        </div>

        {/* Globe, avec la fiche du trajet affiché */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={ready ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.8 }}
          transition={{ duration: 1.6, ease: EASE, delay: 0.2 }}
          className="relative mx-auto w-full max-w-[420px] sm:max-w-[560px] lg:max-w-none"
        >
          <NetworkGlobe
            hub={GLOBE_HUB}
            routes={GLOBE_ROUTES}
            active={active}
            onInteract={stopAuto}
            className="aspect-square w-full lg:scale-[1.12]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center sm:bottom-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -6, filter: 'blur(6px)' }}
                transition={{ duration: 0.45, ease: EASE }}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-900/70 px-3 py-3 sm:gap-4 sm:px-4 shadow-2xl backdrop-blur-xl"
              >
                <FlagIcon code={dest.code} className="h-5 w-7 shrink-0 sm:h-6 sm:w-9" />
                <div className="text-left">
                  <p className="text-xs text-cream/70">
                    {HUB.nom} → {dest.repere}
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm sm:gap-3 text-cream">
                    <PrixLigne icone={<Plane size={13} />} valeur={prix.aerien} />
                    {prix.maritime && (
                      <>
                        <span className="h-3 w-px bg-white/15" />
                        <PrixLigne icone={<Ship size={13} />} valeur={prix.maritime} />
                      </>
                    )}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function PrixLigne({ icone, valeur }: { icone: ReactNode; valeur: string | null | undefined }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs tabular-nums sm:gap-1.5 sm:text-sm">
      <span className="text-ember-300">{icone}</span>
      {valeur === undefined ? (
        <span className="inline-block h-3 w-20 animate-pulse rounded bg-white/10" />
      ) : valeur === null ? (
        tr('Sur devis')
      ) : (
        <>
          <span className="text-cream/70">{tr('dès')}</span> {valeur}
        </>
      )}
    </span>
  );
}

// Entrée en scène (fondu + glissement), déclenchée quand l'ouverture animée se termine
function Apparition({
  on,
  delay,
  children,
  as = 'div',
  className,
}: {
  on: boolean;
  delay: number;
  children: ReactNode;
  as?: 'div' | 'span';
  className?: string;
}) {
  const Tag = as === 'span' ? motion.span : motion.div;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y: 48, filter: 'blur(16px)' }}
      animate={on ? { opacity: 1, y: 0, filter: 'blur(0px)' } : { opacity: 0, y: 48, filter: 'blur(16px)' }}
      transition={{ duration: 1.3, ease: EASE, delay }}
    >
      {children}
    </Tag>
  );
}
