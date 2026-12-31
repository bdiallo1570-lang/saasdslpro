import { tr, trx } from '@/lib/i18n';
import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Package, Plane, ShieldAlert, MapPin } from 'lucide-react';
import { WarehouseAddressModal } from '@/modules/warehouses/WarehouseAddressModal';
import { StatCounter } from '@/ui';
import { BOUTON_CALCULATEUR, CarteCalculateur } from './CarteCalculateur';
import { Magnetic } from './motionKit';
import { formatNumber } from '@/lib/format';
import { formatPricePerKg, priceOf, usePublicPricing } from '../publicPricing';
import { formatMontant, OffreAerienne, totalEnvoi } from '../corridor/offre';

interface PriceCalculatorProps {
  isDark: boolean;
  // Offre d'un corridor (Europe, États-Unis, Canada) ; absente = la Guinée, en GNF
  offre?: OffreAerienne;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// Catégories publiées sur la landing. Le prix au kilo n'est PAS ici : il est lu en base
// (voir publicPricing.ts), puis le calcul reste 100 % local, instantané à chaque mouvement.
const CATEGORIES = [
  {
    value: 'STANDARD' as const,
    label: 'Cargo Standard',
    icon: Package,
    examples: tr('Habits, chaussures, petits accessoires, jouets, vaisselle, articles ménagers…'),
    // Couleur d'accent de la catégorie : curseur, colis de la soute, halo du résultat
    accent: '#10B981',
    // Même teinte, plus foncée, pour les textes sur fond clair (contraste ≥ 4,5:1)
    accentTexteClair: '#047857',
    accentSoft: 'rgba(16,185,129,0.14)',
  },
  {
    value: 'RISQUE' as const,
    label: tr('Cargo Sensible'),
    icon: ShieldAlert,
    examples: tr('Batteries, liquides, produits électroniques, cosmétiques, produits inflammables…'),
    accent: '#F59E0B',
    accentTexteClair: '#B45309',
    accentSoft: 'rgba(245,158,11,0.16)',
  },
];

const MIN_KG = 0.5;
const MAX_KG = 200;
// Raccourcis sous le curseur
const POIDS_COURANTS = [5, 10, 25, 50];
// Un emplacement de la soute = 10 kg : 20 emplacements couvrent toute la plage du curseur
const SLOT_KG = 10;
const SLOTS = MAX_KG / SLOT_KG;

// Calculateur aérien : catégorie et poids → prix. Affiché à côté du calculateur maritime
// (voir CalculateursSection.tsx).
export function PriceCalculator({ isDark, offre }: PriceCalculatorProps) {
  const [categorie, setCategorie] = useState<'STANDARD' | 'RISQUE'>('STANDARD');
  const [poidsKg, setPoidsKg] = useState(5);
  const [addressModalOpen, setAddressModalOpen] = useState(false);

  const guinee = usePublicPricing();
  const selectedCategorie = CATEGORIES.find((c) => c.value === categorie)!;
  // Prix au kilo, état du chargement et devise : ceux du corridor de la page, sinon la Guinée
  const prixDe = (cat: 'STANDARD' | 'RISQUE') => (offre ? offre.prix[cat] : priceOf(guinee, cat));
  const status = offre ? offre.status : guinee.status;
  const devise = offre?.devise ?? 'GNF';
  const formatKg = (v: number) => (offre ? `${formatMontant(v, devise)}/kg` : formatPricePerKg(v));
  const pricePerKg = prixDe(categorie);
  const detail = useMemo(
    () => (offre && pricePerKg !== null && poidsKg > 0 ? totalEnvoi(offre, poidsKg, pricePerKg) : null),
    [offre, poidsKg, pricePerKg],
  );
  const totalEstime = useMemo(
    () => (detail ? detail.ttc : poidsKg > 0 && pricePerKg !== null ? poidsKg * pricePerKg : 0),
    [detail, poidsKg, pricePerKg],
  );
  const avecTaxe = !!offre && offre.tauxTaxe > 0;

  // Tarif non saisi dans les Réglages (à ne pas confondre avec un chargement en cours)
  const surDevis = pricePerKg === null && status === 'ready';

  const accent = selectedCategorie.accent;
  const sliderPct = (Math.min(Math.max(poidsKg, MIN_KG), MAX_KG) - MIN_KG) / (MAX_KG - MIN_KG);
  const filledSlots = poidsKg > 0 ? Math.min(SLOTS, Math.ceil(poidsKg / SLOT_KG)) : 0;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const strong = isDark ? 'text-white' : 'text-night-900';

  return (
    <>
      <CarteCalculateur
        isDark={isDark}
        icone={Plane}
        titre={tr('Par avion')}
        sousTitre={tr('Au poids réel, pour les envois rapides')}
        ton="avion"
        depuis="gauche"
        saisie={
          <>
            <p className={`mb-3 text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {tr('Catégorie de marchandise')}
            </p>
            <div className="mb-6 grid grid-cols-2 gap-3">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = categorie === cat.value;
                return (
                  <motion.button
                    key={cat.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategorie(cat.value)}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.97 }}
                    className={`relative flex flex-col items-start justify-start text-left rounded-2xl border-2 p-3 sm:p-4 transition-colors ${
                      isDark ? 'border-white/10 hover:border-white/20' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {/* Cadre actif partagé : il glisse d'une carte à l'autre en changeant de couleur */}
                    {active && (
                      <motion.span
                        layoutId="calculator-active-frame"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute -inset-[2px] rounded-2xl border-2"
                        style={{ borderColor: cat.accent, backgroundColor: cat.accentSoft }}
                      />
                    )}
                    <motion.span
                      className="relative inline-flex"
                      animate={active ? { rotate: [0, -14, 10, 0], scale: 1.15 } : { rotate: 0, scale: 1 }}
                      transition={{ duration: 0.5, ease: EASE_OUT }}
                    >
                      <Icon size={20} style={{ color: active ? cat.accent : undefined }} className="text-slate-400" />
                    </motion.span>
                    <p className={`relative mt-2 font-semibold text-sm ${strong}`}>{cat.label}</p>
                    <p
                      className={`relative text-xs mt-0.5 font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}
                    >
                      <PriceTag value={prixDe(cat.value)} failed={status !== 'loading'} format={formatKg} />
                    </p>
                    <p
                      className={`relative text-xs mt-1.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}
                    >
                      {cat.examples}
                    </p>
                  </motion.button>
                );
              })}
            </div>

            <div className="mb-4 flex items-center justify-between gap-4">
              <label
                htmlFor="calculateur-poids"
                className={`text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
              >
                {tr('Poids estimé')}
              </label>
              <span
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors focus-within:border-cargo-500 ${
                  isDark ? 'border-white/10 bg-ink-900' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <input
                  type="number"
                  inputMode="decimal"
                  min={0.1}
                  step={0.1}
                  value={poidsKg || ''}
                  aria-label={tr('Poids estimé en kilos')}
                  onChange={(e) => setPoidsKg(Math.max(0, Number(e.target.value) || 0))}
                  className={`w-16 bg-transparent text-right text-lg font-semibold tabular-nums outline-none ${strong}`}
                />
                <span className={`text-sm ${muted}`}>kg</span>
              </span>
            </div>
            <input
              id="calculateur-poids"
              data-cursor-label={tr('Glisser')}
              type="range"
              min={MIN_KG}
              max={MAX_KG}
              step={0.5}
              value={poidsKg}
              onChange={(e) => setPoidsKg(Number(e.target.value))}
              className="calculator-slider w-full"
              style={
                {
                  '--thumb': accent,
                  background: `linear-gradient(to right, ${accent} ${sliderPct * 100}%, ${
                    isDark ? '#1E293B' : '#E2E8F0'
                  } ${sliderPct * 100}%)`,
                } as React.CSSProperties
              }
            />
            <div className={`mt-1 flex justify-between text-xs ${muted}`}>
              <span>{formatNumber(MIN_KG)} kg</span>
              <span>{MAX_KG} kg</span>
            </div>
            <div role="group" aria-label={tr('Poids courants')} className="mt-5 grid grid-cols-4 gap-2">
              {POIDS_COURANTS.map((kg) => (
                <button
                  key={kg}
                  type="button"
                  aria-pressed={poidsKg === kg}
                  onClick={() => setPoidsKg(kg)}
                  className={`rounded-xl border px-2 py-2.5 text-sm font-medium tabular-nums transition-colors ${
                    poidsKg === kg
                      ? isDark
                        ? 'border-cargo-400/60 bg-cargo-400/10 text-cargo-300'
                        : 'border-cargo-500 bg-cargo-50 text-amber-800'
                      : isDark
                        ? 'border-white/10 text-slate-300 hover:border-white/25'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {kg} kg
                </button>
              ))}
            </div>
          </>
        }
        visuel={<CargoHold filled={filledSlots} accent={accent} isDark={isDark} />}
        resultat={
          <>
            <motion.p
              animate={{ color: isDark ? accent : selectedCategorie.accentTexteClair }}
              transition={{ duration: 0.5 }}
              className="relative text-sm font-medium"
            >
              {avecTaxe ? tr('Prix total estimé, {0} comprise', offre!.libelleTaxe) : tr('Prix total estimé')}
            </motion.p>
            <p className={`relative mt-2 text-4xl font-bold tabular-nums ${strong}`}>
              {pricePerKg === null ? (
                surDevis ? (
                  tr('Sur devis')
                ) : status === 'error' ? (
                  '—'
                ) : (
                  <span className="inline-block h-9 w-56 max-w-full animate-pulse rounded-lg bg-current opacity-10 align-middle" />
                )
              ) : poidsKg > 0 ? (
                <StatCounter
                  value={totalEstime}
                  duration={0.6}
                  formatter={
                    offre ? (v) => formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : undefined
                  }
                />
              ) : (
                '—'
              )}
              {!surDevis && <span className="text-lg font-semibold ml-1">{devise}</span>}
            </p>
            <AnimatePresence mode="wait" initial={false}>
              {poidsKg > 0 && pricePerKg !== null && (
                <motion.p
                  key={categorie}
                  initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
                  transition={{ duration: 0.3, ease: EASE_OUT }}
                  className={`relative text-xs mt-2 tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}
                >
                  {detail && offre ? (
                    <>
                      {formatNumber(poidsKg)} kg × {formatKg(pricePerKg)}
                      {detail.livraison > 0 && <> {trx('+ livraison {0}', formatMontant(detail.livraison, devise))}</>}
                      {avecTaxe && (
                        <>
                          {' '}
                          + {offre.libelleTaxe} {formatNumber(offre.tauxTaxe)} %
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      {formatNumber(poidsKg)} kg × {formatNumber(pricePerKg)} GNF/kg
                    </>
                  )}
                </motion.p>
              )}
            </AnimatePresence>
          </>
        }
        action={
          <>
            <Magnetic strength={0.18}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setAddressModalOpen(true)}
                className={BOUTON_CALCULATEUR}
              >
                <MapPin size={17} />
                {tr('Adresses d’expédition en Chine')}
              </motion.button>
            </Magnetic>
            <p className={`mt-3 text-center text-xs ${muted}`}>{tr('Dédouanement inclus dans le prix au kilo')}</p>
          </>
        }
      />
      <WarehouseAddressModal open={addressModalOpen} onClose={() => setAddressModalOpen(false)} />
    </>
  );
}

// Soute d'avion vue de profil : chaque tranche de 10 kg ajoute un colis qui tombe dans la soute
// (rangée du bas d'abord). L'avion flotte doucement, comme en vol.
function CargoHold({ filled, accent, isDark }: { filled: number; accent: string; isDark: boolean }) {
  const hull = isDark ? 'border-white/15 bg-ink-900' : 'border-slate-400/70 bg-slate-50';
  const ghost = isDark ? 'border-white/20' : 'border-slate-300';

  return (
    <div aria-hidden="true">
      <motion.div
        animate={{ y: [0, -9, 0], rotate: [0, -1.4, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        className="relative mx-auto h-32 w-full max-w-md"
      >
        {/* Dérive */}
        <svg viewBox="0 0 60 50" className="absolute left-1 top-0 h-12 w-14">
          <path
            d="M6 50 L20 6 Q22 2 26 2 L34 2 L40 50 Z"
            className={isDark ? 'fill-white/[0.06] stroke-white/15' : 'fill-white stroke-slate-300'}
            strokeWidth="1.5"
          />
        </svg>

        {/* Aile, derrière le fuselage */}
        <svg viewBox="0 0 120 30" className="absolute bottom-0 left-[38%] h-8 w-32">
          <path
            d="M0 4 L70 4 L120 28 L96 28 Z"
            className={isDark ? 'fill-ink-900 stroke-white/15' : 'fill-slate-100 stroke-slate-300'}
            strokeWidth="1.5"
          />
        </svg>

        {/* Fuselage : arrière effilé à gauche, nez arrondi à droite */}
        <div className={`absolute bottom-5 left-0 right-0 h-20 rounded-l-[1.5rem] rounded-r-[999px] border ${hull}`}>
          {/* Hublots */}
          <div className="absolute left-12 right-16 top-2.5 flex justify-between">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className={`h-1.5 w-2 rounded-full ${isDark ? 'bg-sky-300/40' : 'bg-sky-400/50'}`} />
            ))}
          </div>
          {/* Cockpit */}
          <span
            className={`absolute right-5 top-3 h-2.5 w-5 rounded-tr-full ${isDark ? 'bg-sky-300/50' : 'bg-sky-400/60'}`}
          />

          {/* Pont cargo : 2 rangées × 10 emplacements */}
          <div className="absolute bottom-2 left-8 right-14 grid h-11 grid-cols-10 grid-rows-2 gap-1">
            {Array.from({ length: SLOTS }, (_, i) => {
              const row = i < SLOTS / 2 ? 2 : 1;
              const col = (i % (SLOTS / 2)) + 1;
              return (
                <div
                  key={i}
                  style={{ gridRow: row, gridColumn: col }}
                  className={`relative rounded-[3px] border border-dashed ${ghost}`}
                >
                  <AnimatePresence>
                    {i < filled && (
                      <motion.span
                        initial={{ y: -26, opacity: 0, rotate: -18, scale: 0.6 }}
                        animate={{ y: 0, opacity: 1, rotate: 0, scale: 1, backgroundColor: accent }}
                        exit={{ y: -14, opacity: 0, scale: 0.6, transition: { duration: 0.18 } }}
                        transition={{ type: 'spring', stiffness: 520, damping: 22, backgroundColor: { duration: 0.5 } }}
                        className="absolute -inset-px rounded-[3px] shadow-sm"
                      >
                        {/* Ruban adhésif */}
                        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-black/20" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// Prix au kilo d'une catégorie : forme animée pendant le chargement, message si le serveur ne répond pas
function PriceTag({ value, failed, format }: { value: number | null; failed: boolean; format: (v: number) => string }) {
  if (value !== null) return <>{format(value)}</>;
  if (failed) return <>{tr('Sur devis')}</>;
  return <span className="inline-block h-3 w-24 animate-pulse rounded bg-current align-middle opacity-20" />;
}
