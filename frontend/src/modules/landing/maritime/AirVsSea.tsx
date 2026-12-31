import { tr } from '@/lib/i18n';
import { motion } from 'framer-motion';
import { ArrowUp, Plane, Ship, Clock, Scale, Boxes, Receipt, Stamp } from 'lucide-react';
import { Spotlight, Tilt } from '@/ui';
import { MARITIME } from './maritimeConfig';
import { scrollToId } from '@/lib/smoothScroll';
import { PHOTOS } from '../photos';
import { formatNumber } from '@/lib/format';
import { maritimeOf, usePublicPricing } from '../publicPricing';
import { formatMontant, OffreMaritime } from '../corridor/offre';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const ROWS = [
  { icon: Clock, label: tr('Délai'), air: tr('Le plus rapide'), sea: `≈ ${MARITIME.transitLabel}` },
  { icon: Scale, label: tr('Facturation'), air: tr('Au kilo (poids réel)'), sea: tr('Au mètre cube (CBM)') },
  {
    icon: Boxes,
    label: tr('Idéal pour'),
    air: tr('Petits colis, urgences, e-commerce'),
    sea: tr('Meubles, machines, stock, gros volumes'),
  },
  {
    icon: Receipt,
    label: tr('Tarif'),
    air: tr('Prix fixe au kilo, tout compris'),
    // Remplacé à l'affichage par le prix au m³ lu en base (voir AirVsSea)
    sea: '{{maritime}}',
  },
  {
    icon: Stamp,
    label: tr('Dédouanement'),
    air: tr('Inclus dans le prix au kilo'),
    sea: tr('Inclus dans le prix au m³'),
  },
];

// Deux cartes côte à côte, aux mêmes lignes pour comparer d'un coup d'œil.
// Avec `offre` (page d'un corridor) : délais, prix et devise du corridor ; sinon la Guinée.
export function AirVsSea({ isDark, offre }: { isDark: boolean; offre?: OffreMaritime }) {
  const maritimeGn = maritimeOf(usePublicPricing());
  // Ce que la facture du corridor ajoute au prix au kilo ou au m³ (le calculateur, lui, compte tout)
  const enPlus = offre
    ? [offre.tauxTaxe > 0 ? offre.libelleTaxe : null, offre.fraisLivraison ? tr('livraison') : null].filter(Boolean)
    : [];
  const hors = enPlus.length ? tr(', hors {0}', enPlus.join(' et ')) : '';
  const prixMer = offre
    ? offre.prixM3
      ? `${formatMontant(offre.prixM3, offre.devise)} / m³${hors || tr(', dédouanement inclus')}`
      : tr('Sur devis, réponse rapide')
    : maritimeGn
      ? tr('{0} USD / m³, dédouanement inclus', formatNumber(maritimeGn))
      : tr('Sur devis, réponse rapide');
  const lignes = offre
    ? ROWS.map((row) =>
        row.label === tr('Délai')
          ? {
              ...row,
              air: offre.delaiAerien ? `≈ ${offre.delaiAerien}` : row.air,
              sea: offre.delaiMaritime ? `≈ ${offre.delaiMaritime}` : tr('Sur devis'),
            }
          : row.label === tr('Tarif')
            ? { ...row, air: tr('Prix fixe au kilo{0}', hors || tr(', tout compris')) }
            : row,
      )
    : ROWS;
  const cards = [
    {
      key: 'air',
      title: tr('Avion'),
      icon: Plane,
      tagline: tr('Quand chaque jour compte'),
      featured: false,
      photo: '/images/freight/hold.webp',
      position: '50% 50%',
      alt: tr('Soute d’un avion cargo chargée de palettes de marchandises'),
    },
    {
      key: 'sea',
      title: tr('Bateau'),
      icon: Ship,
      tagline: tr('Quand le volume compte'),
      featured: true,
      photo: PHOTOS.porteConteneurs.src,
      position: PHOTOS.porteConteneurs.position,
      alt: tr('Porte-conteneurs chargé à quai, sous les grues du port'),
    },
  ] as const;

  return (
    <div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {cards.map((card, i) => {
          const Icon = card.icon;
          const body = (
            <Spotlight
              color={card.featured ? 'rgba(103,232,249,0.16)' : 'rgba(245,158,11,0.12)'}
              className={`h-full rounded-[1.4rem] p-6 sm:p-8 ${
                isDark ? 'bg-ink-950' : 'bg-white'
              } ${isDark ? 'border border-white/10' : 'border border-slate-200'}`}
            >
              {/* Photo d'en-tête : zoom lent et léger glissement au survol de la carte */}
              <div className="relative -mx-6 -mt-6 mb-6 h-40 overflow-hidden rounded-t-[1.4rem] sm:-mx-8 sm:-mt-8 sm:h-48">
                <img
                  src={card.photo}
                  style={{ objectPosition: card.position }}
                  alt={card.alt}
                  loading="lazy"
                  className="h-full w-full scale-105 object-cover transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-[-3%] group-hover:scale-[1.16] [translate:calc(var(--tilt-x,0)*-12px)_calc(var(--tilt-y,0)*-8px)]"
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-t ${isDark ? 'from-ink-950' : 'from-white'} via-transparent to-transparent`}
                />
              </div>
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      card.featured ? 'bg-cyan-400/15 text-cyan-300' : 'bg-ember-400/15 text-ember-400'
                    }`}
                  >
                    <Icon size={21} />
                  </span>
                  <div>
                    <p className={`font-editorial text-3xl leading-none ${isDark ? 'text-cream' : 'text-night-900'}`}>
                      {card.title}
                    </p>
                    <p className={`mt-1 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{card.tagline}</p>
                  </div>
                </div>
              </div>

              <dl className="relative mt-7 space-y-1">
                {lignes.map((row, r) => {
                  const RowIcon = row.icon;
                  return (
                    <motion.div
                      key={row.label}
                      initial={{ opacity: 0, x: card.featured ? 36 : -36 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, margin: '-60px' }}
                      transition={{ duration: 0.6, delay: 0.15 + r * 0.08, ease: EASE_OUT }}
                      className={`flex items-start gap-3 border-t py-3.5 ${isDark ? 'border-white/[0.07]' : 'border-slate-100'}`}
                    >
                      <dt
                        className={`flex w-[8.75rem] shrink-0 items-start gap-3 text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
                      >
                        <RowIcon
                          size={16}
                          className={`mt-0.5 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
                        />
                        {row.label}
                      </dt>
                      <dd className={`text-sm font-medium ${isDark ? 'text-slate-100' : 'text-night-900'}`}>
                        {card.key === 'air' ? row.air : row.sea === '{{maritime}}' ? prixMer : row.sea}
                      </dd>
                    </motion.div>
                  );
                })}
              </dl>
            </Spotlight>
          );

          return (
            <motion.div
              key={card.key}
              initial={{ opacity: 0, y: 72, scale: 0.94 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ duration: 0.9, delay: i * 0.12, ease: EASE_OUT }}
              whileHover={{ y: -4 }}
              className="group"
            >
              <Tilt max={10} className="h-full rounded-[1.5rem]">
                {body}
              </Tilt>
            </motion.div>
          );
        })}
      </div>
      <div className="mt-10 text-center">
        <button
          type="button"
          onClick={() => scrollToId('calculateur')}
          className={`inline-flex items-center gap-2 rounded-full border px-6 py-3 text-sm font-semibold transition-colors ${
            isDark
              ? 'border-white/15 text-cream hover:border-ember-400/50 hover:bg-ember-400/10'
              : 'border-slate-300 text-night-900 hover:border-cargo-400 hover:bg-cargo-50'
          }`}
        >
          {tr('Comparer les prix de mon envoi')} <ArrowUp size={15} />
        </button>
      </div>
    </div>
  );
}
