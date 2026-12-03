import { ReactNode, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowRight, Plane, Ship } from 'lucide-react';
import { scrollToId } from '@/lib/smoothScroll';
import { TrackingPanel } from '../sections/TrackingPanel';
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
      aria-label="DSL Air Cargo, fret depuis la Chine"
      className="relative -mt-[65px] overflow-hidden bg-ink-950 text-cream"
    >
      {/* Fond : lueur ambrée derrière le globe, filets très fins, fondu vers le bas */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_72%_48%,rgba(255,179,92,0.10),transparent_70%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(237,231,219,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(237,231,219,0.035)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_45%,black,transparent)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
      </div>

      <div className="relative mx-auto grid min-h-svh max-w-7xl grid-cols-1 items-center gap-6 px-6 pb-24 pt-24 sm:px-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-4 lg:pb-16 lg:pt-24">
        {/* Message et actions */}
        <div className="relative z-10 text-center lg:text-left">
          <Apparition on={ready} delay={0.1}>
            <p className="inline-flex items-center gap-3 font-label text-[11px] uppercase tracking-[0.3em] text-ember-300">
              <span className="hidden h-px w-8 bg-current opacity-50 lg:block" />
              Fret aérien & maritime · depuis la Chine
            </p>
          </Apparition>

          <h1 className="mt-6 font-editorial text-[2.8rem] font-normal leading-[0.98] tracking-tight text-cream sm:text-6xl lg:text-[4.2rem] xl:text-[4.7rem]">
            <Apparition on={ready} delay={0.25} as="span" className="block">
              Vos achats en Chine,
            </Apparition>
            <Apparition on={ready} delay={0.4} as="span" className="block italic text-ember-300">
              livrés là où vous êtes.
            </Apparition>
          </h1>

          <Apparition on={ready} delay={0.6}>
            <p className="mx-auto mt-7 max-w-xl text-base leading-relaxed text-cream/70 sm:text-lg lg:mx-0">
              De notre entrepôt de Guangzhou jusqu’en Guinée, en Europe, aux États-Unis et au Canada : un seul
              partenaire, des tarifs clairs et un suivi à chaque étape.
            </p>
          </Apparition>

          <Apparition on={ready} delay={0.75}>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 lg:justify-start">
              <TrackingPanel onSimulateClick={onSimulateClick} />
              <button
                type="button"
                onClick={() => scrollToId('destinations')}
                className="group mt-7 inline-flex items-center gap-2 text-sm font-medium text-cream/80 transition-colors hover:text-cream"
              >
                Voir les destinations
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
              </button>
            </div>
          </Apparition>

          {/* Choix de la destination affichée sur le globe */}
          <Apparition on={ready} delay={0.95}>
            <div className="mt-10">
              <p className="font-label text-[10px] uppercase tracking-[0.3em] text-cream/45">Nos destinations</p>
              <div
                role="group"
                aria-label="Destination affichée sur le globe"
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
                          : 'border-white/10 bg-white/[0.03] text-cream/65 hover:border-white/25 hover:text-cream'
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
          initial={{ opacity: 0, scale: 0.94 }}
          animate={ready ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.94 }}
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
                className="flex items-center gap-4 rounded-2xl border border-white/10 bg-ink-900/70 px-4 py-3 shadow-2xl backdrop-blur-xl"
              >
                <FlagIcon code={dest.code} className="h-6 w-9" />
                <div className="text-left">
                  <p className="font-label text-[10px] uppercase tracking-[0.22em] text-cream/50">
                    {HUB.nom} → {dest.repere}
                  </p>
                  <p className="mt-1 flex items-center gap-3 text-sm text-cream">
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

      <motion.button
        type="button"
        onClick={() => scrollToId('destinations')}
        initial={{ opacity: 0 }}
        animate={ready ? { opacity: 1 } : { opacity: 0 }}
        transition={{ delay: 1.6, duration: 0.8 }}
        className="absolute bottom-16 left-1/2 hidden -translate-x-1/2 items-center gap-2 font-label text-[10px] uppercase tracking-[0.3em] text-cream/40 transition-colors hover:text-cream/80 lg:inline-flex"
      >
        Faites défiler <ArrowDown size={12} />
      </motion.button>
    </section>
  );
}

function PrixLigne({ icone, valeur }: { icone: ReactNode; valeur: string | null | undefined }) {
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <span className="text-ember-300">{icone}</span>
      {valeur === undefined ? (
        <span className="inline-block h-3 w-20 animate-pulse rounded bg-white/10" />
      ) : valeur === null ? (
        'Sur devis'
      ) : (
        <>
          <span className="text-cream/50">dès</span> {valeur}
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
      initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
      animate={on ? { opacity: 1, y: 0, filter: 'blur(0px)' } : { opacity: 0, y: 22, filter: 'blur(8px)' }}
      transition={{ duration: 1, ease: EASE, delay }}
    >
      {children}
    </Tag>
  );
}
