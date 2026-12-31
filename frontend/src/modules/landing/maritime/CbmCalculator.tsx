import { tr, trx } from '@/lib/i18n';
import { ReactNode, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Minus, Plus, MessageCircle, Package, Ship, Sofa, Luggage, Layers } from 'lucide-react';
import { StatCounter } from '@/ui';
import { BOUTON_CALCULATEUR, CarteCalculateur } from '../sections/CarteCalculateur';
import { Magnetic } from '../sections/motionKit';
import { Container3D } from './Container3D';
import { CONTAINERS, MARITIME } from './maritimeConfig';
import { formatNumber } from '@/lib/format';
import { maritimeOf, usePublicPricing } from '../publicPricing';
import { formatMontant, OffreMaritime, totalEnvoi } from '../corridor/offre';

const PRESETS = [
  { label: tr('Carton'), icon: Package, l: 60, w: 40, h: 40 },
  { label: tr('Valise'), icon: Luggage, l: 75, w: 50, h: 30 },
  { label: tr('Canapé'), icon: Sofa, l: 200, w: 90, h: 80 },
  { label: tr('Palette'), icon: Layers, l: 120, w: 80, h: 150 },
];

function formatM3(v: number) {
  return formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Volume tel que le client l'a tapé : jusqu'au litre (0,125 m³), sans zéros inutiles
function formatVolume(v: number) {
  return formatNumber(v, { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

// Calculateur de volume maritime : CBM tapé directement, ou dimensions d'un colis × quantité → m³.
// La case CBM affiche le résultat des dimensions tant que le client n'y tape rien ; le dernier
// champ modifié l'emporte. Le conteneur 3D se
// remplit en direct ; au-delà d'un 20 pieds on bascule sur un 40 pieds, puis sur plusieurs.
// Le devis part sur WhatsApp, déjà rédigé avec les dimensions et le volume.
// Avec `offre` (page d'un corridor) : prix au m³, devise, délai et WhatsApp du corridor ; sinon
// la Guinée. Le prix au m³ comprend le dédouanement.
export function CbmCalculator({ isDark, offre }: { isDark: boolean; offre?: OffreMaritime }) {
  const [dims, setDims] = useState({ l: 60, w: 40, h: 40 });
  const [qty, setQty] = useState(40);

  // Texte tapé dans la case CBM ; null = le volume vient des dimensions
  const [cbmTape, setCbmTape] = useState<string | null>(null);

  const volumeCalcule = useMemo(() => (dims.l * dims.w * dims.h * qty) / 1_000_000, [dims, qty]);
  const volume = cbmTape === null ? volumeCalcule : Number(cbmTape.replace(',', '.')) || 0;
  const changerDims = (d: typeof dims) => {
    setDims(d);
    setCbmTape(null);
  };
  const changerQty = (q: number) => {
    setQty(q);
    setCbmTape(null);
  };

  const big = CONTAINERS[1];
  const container = volume <= CONTAINERS[0].capacity ? CONTAINERS[0] : big;
  const count = volume > big.capacity ? Math.ceil(volume / big.capacity) : 1;
  const fill = count > 1 ? 1 : volume / container.capacity;
  const percent = Math.round((volume / (container.capacity * count)) * 100);
  const maritimeGn = maritimeOf(usePublicPricing());
  const prixM3 = offre ? offre.prixM3 : maritimeGn;
  const deviseM3 = offre?.devise ?? 'USD';
  const detail = offre && prixM3 && volume > 0 ? totalEnvoi(offre, volume, prixM3) : null;
  const estimate = detail ? detail.ttc : prixM3 ? volume * prixM3 : null;
  const avecTaxe = !!offre && offre.tauxTaxe > 0;
  const delai = offre ? offre.delaiMaritime : MARITIME.transitLabel;

  const message =
    tr('Bonjour DSL, je souhaite un devis pour le fret maritime Chine → {0} :', offre?.destination ?? 'Conakry') +
    '\n' +
    (cbmTape === null ? tr('• {0} colis de {1} × {2} × {3} cm', qty, dims.l, dims.w, dims.h) + '\n' : '') +
    tr('• Volume total : {0} m³ (CBM)', formatVolume(volume));
  const whatsappUrl = `https://wa.me/${offre?.whatsapp ?? MARITIME.whatsappNumber}?text=${encodeURIComponent(message)}`;

  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const strong = isDark ? 'text-white' : 'text-night-900';

  return (
    <CarteCalculateur
      id="devis-maritime"
      isDark={isDark}
      icone={Ship}
      titre={tr('Par bateau')}
      sousTitre={tr('Au volume (CBM), pour les gros envois')}
      ton="bateau"
      depuis="droite"
      saisie={
        <>
          <label
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors focus-within:border-cyan-400 ${
              isDark ? 'border-white/10 bg-ink-900' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <span className="min-w-0 flex-1">
              <span className={`block text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {tr('Volume total (CBM)')}
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder={tr('Ex. 1,25')}
                value={cbmTape ?? (volumeCalcule ? formatVolume(volumeCalcule) : '')}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const texte = e.target.value.replace(/\s/g, '');
                  if (/^\d{0,5}([.,]\d{0,3})?$/.test(texte)) setCbmTape(texte);
                }}
                aria-label={tr('Volume total en CBM')}
                className={`w-full bg-transparent text-2xl font-semibold tabular-nums outline-none ${strong}`}
              />
            </span>
            <span className={`text-lg font-semibold ${muted}`}>m³</span>
          </label>
          <p className={`mt-2 text-xs ${muted}`}>
            {cbmTape === null
              ? tr('Vous connaissez votre CBM ? Tapez-le ici.')
              : prixM3
                ? tr('Prix calculé avec le CBM que vous avez tapé.')
                : tr('Envoyez-nous ce volume : nous vous répondons avec un prix.')}
          </p>

          <p className={`mt-6 text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            {tr('Sinon, partir d’un modèle')}
          </p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {PRESETS.map((p) => {
              const Icon = p.icon;
              const active = cbmTape === null && dims.l === p.l && dims.w === p.w && dims.h === p.h;
              return (
                <motion.button
                  key={p.label}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => changerDims({ l: p.l, w: p.w, h: p.h })}
                  className={`relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-medium transition-colors ${
                    active
                      ? isDark
                        ? 'border-cyan-300/60 text-cyan-200'
                        : 'border-cyan-600 text-cyan-800'
                      : isDark
                        ? 'border-white/10 text-slate-300 hover:border-white/25'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="cbm-preset"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className={`absolute inset-0 -z-0 rounded-xl ${isDark ? 'bg-cyan-400/10' : 'bg-cyan-50'}`}
                    />
                  )}
                  <Icon size={18} className="relative" />
                  <span className="relative">{p.label}</span>
                </motion.button>
              );
            })}
          </div>

          <p className={`mt-6 text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            {tr('Dimensions d’un colis (cm)')}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ['l', tr('Longueur')],
                ['w', tr('Largeur')],
                ['h', tr('Hauteur')],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className={`rounded-xl border px-3 py-2 transition-colors focus-within:border-cyan-400 ${
                  isDark ? 'border-white/10 bg-ink-900' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <span className={`block text-xs ${muted}`}>{label}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={dims[key] || ''}
                  onChange={(e) => changerDims({ ...dims, [key]: Math.max(0, Number(e.target.value) || 0) })}
                  className={`w-full bg-transparent text-lg font-semibold tabular-nums outline-none ${strong}`}
                />
              </label>
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between">
            <p className={`text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {tr('Nombre de colis')}
            </p>
            <div className={`flex items-center rounded-full border ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
              <Stepper onClick={() => changerQty(Math.max(1, qty - 1))} label={tr('Retirer un colis')} isDark={isDark}>
                <Minus size={15} />
              </Stepper>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={qty || ''}
                onChange={(e) => changerQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                className={`w-16 bg-transparent text-center text-lg font-semibold tabular-nums outline-none ${strong}`}
                aria-label={tr('Nombre de colis')}
              />
              <Stepper onClick={() => changerQty(qty + 1)} label={tr('Ajouter un colis')} isDark={isDark}>
                <Plus size={15} />
              </Stepper>
            </div>
          </div>
        </>
      }
      visuel={
        <div className="-my-6 scale-[0.82]">
          <Container3D fill={fill} isDark={isDark} />
        </div>
      }
      resultat={
        <>
          <p className={`text-sm font-medium ${isDark ? 'text-cyan-300' : 'text-cyan-700'}`}>
            {estimate === null
              ? tr('Volume total')
              : avecTaxe
                ? tr('Prix total estimé, {0} comprise', offre!.libelleTaxe)
                : tr('Prix total estimé')}
          </p>
          <p className={`mt-2 text-4xl font-bold tabular-nums ${strong}`}>
            {estimate === null ? (
              <>
                <StatCounter value={volume} duration={0.6} formatter={formatM3} />
                <span className="ml-1 text-lg font-semibold">m³</span>
              </>
            ) : (
              <>
                <StatCounter value={estimate} duration={0.6} formatter={offre ? formatM3 : undefined} />
                <span className="ml-1 text-lg font-semibold">{deviseM3}</span>
              </>
            )}
          </p>
          <p className={`mt-2 text-xs tabular-nums ${muted}`}>
            {estimate !== null && prixM3
              ? `${formatVolume(volume)} m³ × ${offre ? formatMontant(prixM3, deviseM3) : `${formatNumber(prixM3)} USD`}/m³${
                  detail?.livraison ? ' ' + tr('+ livraison {0}', formatMontant(detail.livraison, deviseM3)) : ''
                }${avecTaxe ? ` + ${offre!.libelleTaxe} ${formatNumber(offre!.tauxTaxe)} %` : ''}`
              : tr('Prix sur devis')}
          </p>
          <p className={`mt-1 text-xs tabular-nums ${muted}`}>
            {count > 1
              ? tr('{0} conteneurs 40 pieds', count)
              : tr(
                  '{0} % d’un {1}',
                  percent < 1 ? tr('Moins de 1') : tr('Environ {0}', percent),
                  container.label.toLowerCase(),
                )}
          </p>
        </>
      }
      action={
        <>
          <Magnetic strength={0.18}>
            <motion.a
              href={volume > 0 ? whatsappUrl : undefined}
              target="_blank"
              rel="noopener noreferrer"
              whileTap={{ scale: 0.98 }}
              aria-disabled={volume <= 0}
              className={`${BOUTON_CALCULATEUR} ${volume > 0 ? '' : 'pointer-events-none opacity-50'}`}
            >
              <MessageCircle size={17} />
              {tr('Recevoir mon devis sur WhatsApp')}
            </motion.a>
          </Magnetic>
          <p className={`mt-3 text-center text-xs ${muted}`}>
            {trx('Dédouanement inclus{0}', delai ? ' ' + tr('· délai indicatif ≈ {0}', delai) : '')}
          </p>
        </>
      }
    />
  );
}

function Stepper({
  onClick,
  label,
  isDark,
  children,
}: {
  onClick: () => void;
  label: string;
  isDark: boolean;
  children: ReactNode;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.85 }}
      onClick={onClick}
      aria-label={label}
      className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
        isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {children}
    </motion.button>
  );
}
