import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Calculator, MessageCircle, Plane, Ship } from 'lucide-react';
import { SectionHeading } from '../sections/SectionHeading';
import { usePublicPricing } from '../publicPricing';
import { FlagIcon } from './FlagIcon';
import {
  DESTINATIONS,
  Destination,
  HUB,
  lienContactWhatsApp,
  prixDestination,
  PrixDestination,
  usePublicCorridors,
} from './destinations';

// Les quatre destinations du réseau, avec leurs prix « à partir de » lus en base (« Sur devis »
// tant qu'un tarif n'est pas saisi) et le contact WhatsApp de chacune ; puis le parcours d'un envoi en
// quatre étapes (le récit que racontait la vidéo de l'accueil).

const VIEWPORT = { once: true, margin: '-80px' } as const;
const EASE = [0.16, 1, 0.3, 1] as const;

const ETAPES = [
  {
    titre: 'Vous achetez',
    texte: 'Marchés, usines, fournisseurs : faites livrer vos achats à notre entrepôt de Guangzhou.',
  },
  {
    titre: 'Pesé, étiqueté, enregistré',
    texte: 'Chaque colis est enregistré avec son poids réel et son prix, sans surprise.',
  },
  {
    titre: 'Expédié vers votre pays',
    texte: 'Par avion ou par bateau, vers la Guinée, l’Europe, les États-Unis ou le Canada.',
  },
  {
    titre: 'Vous récupérez',
    texte: 'À l’arrivée, vous réglez et récupérez votre colis, avec un reçu pour chaque paiement.',
  },
];

interface DestinationsSectionProps {
  isDark: boolean;
  onSimulateClick: () => void;
}

export function DestinationsSection({ isDark, onSimulateClick }: DestinationsSectionProps) {
  const guinee = usePublicPricing();
  const corridors = usePublicCorridors();

  return (
    <section
      id="destinations"
      className={`relative overflow-hidden py-20 transition-colors duration-300 sm:py-28 ${
        isDark ? 'bg-ink-950' : 'bg-paper'
      }`}
    >
      <div className="mx-auto max-w-7xl px-6 sm:px-12">
        <SectionHeading
          isDark={isDark}
          eyebrow="Nos destinations"
          title="Un départ, quatre destinations"
          description="Tous vos envois partent de notre entrepôt de Guangzhou. Choisissez votre destination : les tarifs affichés sont ceux en vigueur aujourd’hui."
        />

        <div className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DESTINATIONS.map((d, i) => (
            <motion.div
              key={d.code}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={VIEWPORT}
              transition={{ duration: 0.8, ease: EASE, delay: i * 0.08 }}
            >
              <CarteDestination
                destination={d}
                prix={prixDestination(d.code, guinee, corridors)}
                principale={d.code === 'GN'}
                isDark={isDark}
                onSimulateClick={onSimulateClick}
              />
            </motion.div>
          ))}
        </div>

        {/* Le parcours d'un envoi */}
        <div className={`mt-20 border-t pt-14 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <p
            className={`font-label text-[11px] uppercase tracking-[0.3em] ${
              isDark ? 'text-cream/50' : 'text-slate-500'
            }`}
          >
            Comment ça marche
          </p>
          <ol className="mt-8 grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {ETAPES.map((e, i) => (
              <motion.li
                key={e.titre}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={VIEWPORT}
                transition={{ duration: 0.7, ease: EASE, delay: i * 0.08 }}
              >
                <div className="flex items-center gap-4">
                  <span className={`font-label text-xs tabular-nums ${isDark ? 'text-ember-400' : 'text-cargo-700'}`}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className={`h-px flex-1 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
                </div>
                <h3
                  className={`mt-5 font-editorial text-2xl font-normal leading-tight ${
                    isDark ? 'text-cream' : 'text-night-900'
                  }`}
                >
                  {e.titre}
                </h3>
                <p className={`mt-2 text-sm leading-relaxed ${isDark ? 'text-cream/60' : 'text-slate-600'}`}>
                  {e.texte}
                </p>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function CarteDestination({
  destination: d,
  prix,
  principale,
  isDark,
  onSimulateClick,
}: {
  destination: Destination;
  prix: PrixDestination;
  principale: boolean;
  isDark: boolean;
  onSimulateClick: () => void;
}) {
  const action =
    'mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-colors';

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border p-6 transition-all duration-500 hover:-translate-y-1 ${
        isDark
          ? 'border-white/10 bg-white/[0.025] hover:border-ember-400/40 hover:bg-white/[0.04]'
          : 'border-slate-200 bg-white shadow-sm hover:border-cargo-300 hover:shadow-xl hover:shadow-slate-200/60'
      }`}
    >
      {/* Lueur au survol, côté drapeau */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-ember-400/0 blur-3xl transition-colors duration-700 group-hover:bg-ember-400/15"
      />

      <div className="flex items-start justify-between gap-3">
        <FlagIcon code={d.code} className="h-8 w-12 rounded-md" />
        {principale && (
          <span
            className={`rounded-full border px-2.5 py-1 font-label text-[9.5px] uppercase tracking-[0.18em] ${
              isDark ? 'border-ember-400/30 text-ember-300' : 'border-cargo-200 bg-cargo-50 text-cargo-700'
            }`}
          >
            Destination principale
          </span>
        )}
      </div>

      <h3
        className={`mt-6 font-editorial text-[2rem] font-normal leading-none ${isDark ? 'text-cream' : 'text-night-900'}`}
      >
        {d.nom}
      </h3>
      <p className={`mt-2 text-sm ${isDark ? 'text-cream/55' : 'text-slate-500'}`}>{d.couverture}</p>

      {/* Trajet */}
      <div
        className={`mt-6 flex items-center gap-2 font-label text-[10px] uppercase tracking-[0.18em] ${
          isDark ? 'text-cream/45' : 'text-slate-500'
        }`}
      >
        <span>{HUB.nom}</span>
        <span className={`relative h-px flex-1 overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
          <span className="absolute inset-y-0 left-0 w-1/3 -translate-x-full bg-gradient-to-r from-transparent via-ember-400 to-transparent transition-transform duration-[1400ms] ease-out group-hover:translate-x-[300%]" />
        </span>
        <span>{d.repere}</span>
      </div>

      <dl className={`mt-5 space-y-3 border-t pt-5 text-sm ${isDark ? 'border-white/10' : 'border-slate-100'}`}>
        <LignePrix isDark={isDark} icone={<Plane size={14} />} mode="Aérien" valeur={prix.aerien} />
        <LignePrix isDark={isDark} icone={<Ship size={14} />} mode="Maritime" valeur={prix.maritime} />
      </dl>

      <div className="mt-auto">
        {principale ? (
          <button
            type="button"
            onClick={onSimulateClick}
            className={`${action} bg-cargo-500 text-ink-950 shadow-glow-cargo hover:bg-cargo-400`}
          >
            <Calculator size={15} /> Simuler mon tarif
          </button>
        ) : (
          <>
            {/* Page du corridor : tarifs, calculateur, livraison, FAQ */}
            <Link
              to={d.chemin}
              className={`${action} border ${
                isDark
                  ? 'border-white/15 text-cream hover:border-ember-400/50 hover:bg-ember-400/10'
                  : 'border-slate-300 text-night-900 hover:border-cargo-400 hover:bg-cargo-50'
              }`}
            >
              <Calculator size={15} /> Tarifs et calculateur
              <ArrowUpRight size={14} className="opacity-60" />
            </Link>
            <a
              href={lienContactWhatsApp(prix.whatsapp, d.nom)}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 text-xs font-medium ${
                isDark ? 'text-cream/60 hover:text-cream' : 'text-slate-500 hover:text-night-900'
              }`}
            >
              <MessageCircle size={13} /> Nous contacter sur WhatsApp
            </a>
          </>
        )}
      </div>
    </article>
  );
}

function LignePrix({
  isDark,
  icone,
  mode,
  valeur,
}: {
  isDark: boolean;
  icone: React.ReactNode;
  mode: string;
  valeur: string | null | undefined;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={`inline-flex items-center gap-2 ${isDark ? 'text-cream/60' : 'text-slate-600'}`}>
        <span className={isDark ? 'text-ember-300' : 'text-cargo-600'}>{icone}</span>
        {mode}
      </dt>
      <dd className={`text-right tabular-nums ${isDark ? 'text-cream' : 'text-night-900'}`}>
        {valeur === undefined ? (
          <span
            aria-label={`Tarif ${mode.toLowerCase()} en cours de chargement`}
            className={`inline-block h-3.5 w-24 animate-pulse rounded ${isDark ? 'bg-white/10' : 'bg-slate-100'}`}
          />
        ) : valeur === null ? (
          <span className={isDark ? 'text-cream/55' : 'text-slate-500'}>Sur devis</span>
        ) : (
          <>
            <span className={`text-xs ${isDark ? 'text-cream/45' : 'text-slate-500'}`}>dès </span>
            <span className="font-semibold">{valeur}</span>
          </>
        )}
      </dd>
    </div>
  );
}
