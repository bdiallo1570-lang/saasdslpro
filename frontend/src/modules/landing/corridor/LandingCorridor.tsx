import { ReactNode, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CreditCard, MapPin, MessageCircle, Package, Plane, Receipt, Ship, Truck } from 'lucide-react';
import { scrollToId } from '@/lib/smoothScroll';
import { WarehouseAddressModal } from '@/modules/warehouses/WarehouseAddressModal';
import { PriceCalculator } from '../sections/PriceCalculator';
import { SectionHeading } from '../sections/SectionHeading';
import { ForbiddenItems } from '../sections/ForbiddenItems';
import { FAQ } from '../sections/FAQ';
import { Footer } from '../sections/Footer';
import { AirVsSea } from '../maritime/AirVsSea';
import { CbmCalculator } from '../maritime/CbmCalculator';
import { SeaRouteScene } from '../maritime/SeaRouteScene';
import { TRAVERSEE_CA, TRAVERSEE_EU, TRAVERSEE_US, dureeTraversee } from '../maritime/traverseesCorridors';
import { FlagIcon } from '../network/FlagIcon';
import { CorridorPublic, formatPrixDevise, HUB } from '../network/destinations';
import { CorridorAffiche, moyensDePaiement, VERS } from './contenuCorridor';

// Landing d'un corridor (dslcargo.com/europe, /etats-unis, /canada, choisi par les onglets des
// destinations de la barre du haut) : les mêmes repères que l'accueil pour la Guinée — tarifs et calculateur, livraison, maritime, produits interdits, FAQ,
// assistant et WhatsApp — avec les prix, la taxe, les délais et les contacts du corridor, lus dans
// ses Réglages (GET /pricing/corridors).

type CodeCorridor = CorridorPublic['code'];

const EASE = [0.16, 1, 0.3, 1] as const;

// Traversée maritime animée de chaque corridor (port d'arrivée : Anvers, New York, Montréal)
const TRAVERSEES = { EU: TRAVERSEE_EU, US: TRAVERSEE_US, CA: TRAVERSEE_CA } as const;

// Contenu de la landing pour un corridor : accueil du corridor, puis la « feuille » qui glisse
// par-dessus comme sur l'accueil (blocs « papier » prix et livraison, puis blocs « nuit »)
export function ContenuCorridor({
  corridor,
  isDark,
  onToggleTheme,
}: {
  corridor: CorridorAffiche;
  isDark: boolean;
  onToggleTheme: () => void;
}) {
  const { c, nom, chargement, offreAir, offreMer, faq, lienWhatsApp } = corridor;
  return (
    <>
      <HeroCorridor c={c} nom={nom} lienWhatsApp={lienWhatsApp} chargement={chargement} />
      <div
        className={`relative z-10 -mt-10 overflow-clip rounded-t-[2.5rem] shadow-[0_-24px_60px_-24px_rgba(0,0,0,0.5)] transition-colors duration-300 ${
          isDark ? 'border-t border-white/10 bg-ink-950' : 'bg-paper'
        }`}
      >
        <PriceCalculator isDark={isDark} offre={offreAir} />
        <LivraisonSection isDark={isDark} c={c} />
        {/* La traversée, épinglée au défilement comme pour la Guinée : de Guangzhou au port du corridor */}
        <SeaRouteScene
          traversee={TRAVERSEES[c.code]}
          jours={dureeTraversee(TRAVERSEES[c.code], c.delaiMaritime).jours}
          libelleDuree={dureeTraversee(TRAVERSEES[c.code], c.delaiMaritime).libelle}
        />
        <section aria-label="Fret maritime" className="relative bg-ink-950 py-20 sm:py-28">
          <div className="mx-auto max-w-5xl space-y-16 px-4 sm:px-6">
            <SectionHeading
              isDark
              eyebrow="Avion ou bateau ?"
              title="Le bon mode pour chaque envoi"
              description="L’avion pour la vitesse, le bateau pour le volume. Même équipe, même suivi."
            />
            <AirVsSea isDark offre={offreMer} />
            <CbmCalculator isDark offre={offreMer} />
          </div>
        </section>
        <ForbiddenItems isDark />
        <FAQ isDark items={faq} />
        <Footer isDark onToggleTheme={onToggleTheme} pageSombre={isDark} />
      </div>
    </>
  );
}

// ─── Accueil de la page : trajet, message et fiche du corridor ─────────────

function HeroCorridor({
  c,
  nom,
  lienWhatsApp,
  chargement,
}: {
  c: CorridorPublic;
  nom: string;
  lienWhatsApp: string;
  chargement: boolean;
}) {
  const moyens = moyensDePaiement(c);
  const lignes: { icone: ReactNode; libelle: string; valeur: string | null }[] = [
    {
      icone: <Plane size={15} />,
      libelle: 'Avion',
      valeur: c.standardKg ? `dès ${formatPrixDevise(c.standardKg, c.devise)}/kg` : 'Sur devis',
    },
    {
      icone: <Ship size={15} />,
      libelle: 'Bateau',
      valeur: c.maritimeM3 ? `dès ${formatPrixDevise(c.maritimeM3, c.devise)}/m³` : 'Sur devis',
    },
    { icone: <Package size={15} />, libelle: 'Délai en avion', valeur: c.delaiAerien ? `≈ ${c.delaiAerien}` : null },
    {
      icone: <Truck size={15} />,
      libelle: 'Livraison à domicile',
      valeur: c.fraisLivraison ? `${formatPrixDevise(c.fraisLivraison, c.devise)} par colis` : 'Sur devis',
    },
    { icone: <CreditCard size={15} />, libelle: 'Paiement', valeur: moyens.length ? moyens.join(' · ') : null },
  ];

  return (
    <section
      id="suivi"
      aria-label={`Fret de Chine ${VERS[c.code]}`}
      className="relative -mt-[65px] overflow-hidden bg-ink-950 text-cream"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_72%_48%,rgba(255,179,92,0.10),transparent_70%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(237,231,219,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(237,231,219,0.035)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_45%,black,transparent)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
      </div>

      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 pb-24 pt-32 sm:px-12 lg:min-h-[88svh] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-28">
        <div className="text-center lg:text-left">
          <Apparition delay={0.05}>
            <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-label text-[11px] uppercase tracking-[0.3em] text-ember-300 lg:justify-start">
              <span className="inline-flex items-center gap-3 whitespace-nowrap">
                <FlagIcon code={c.code} className="h-3.5 w-5" />
                Chine → {nom}
              </span>
              {c.couverture && <span className="whitespace-nowrap text-cream/45">· {c.couverture}</span>}
            </p>
          </Apparition>
          <h1 className="mt-6 font-editorial text-[2.6rem] font-normal leading-[0.98] tracking-tight text-cream sm:text-6xl lg:text-[4.2rem]">
            <Apparition delay={0.2} as="span" className="block">
              Vos achats en Chine,
            </Apparition>
            <Apparition delay={0.35} as="span" className="block italic text-ember-300">
              livrés chez vous {VERS[c.code]}.
            </Apparition>
          </h1>
          <Apparition delay={0.5}>
            <p className="mx-auto mt-7 max-w-xl text-base leading-relaxed text-cream/70 sm:text-lg lg:mx-0">
              Vos fournisseurs livrent notre entrepôt de {HUB.nom}, on s’occupe du vol, de la facture et de la livraison
              jusqu’à votre porte. Des tarifs clairs et un suivi WhatsApp à chaque étape.
            </p>
          </Apparition>
          <Apparition delay={0.65}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <button
                type="button"
                onClick={() => scrollToId('calculateur')}
                className="inline-flex items-center gap-2 rounded-full bg-cargo-500 px-6 py-3.5 text-sm font-semibold text-ink-950 shadow-glow-cargo transition-colors hover:bg-cargo-400"
              >
                Calculer mon envoi <ArrowRight size={15} />
              </button>
              <a
                href={lienWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:border-ember-400/50 hover:bg-ember-400/10"
              >
                <MessageCircle size={15} /> Nous écrire sur WhatsApp
              </a>
            </div>
          </Apparition>
        </div>

        {/* Fiche du corridor */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.1, ease: EASE, delay: 0.3 }}
          className="relative mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm sm:p-8"
        >
          <div className="flex items-center justify-between">
            <FlagIcon code={c.code} className="h-9 w-14 rounded-md" />
            <span className="font-label text-[10px] uppercase tracking-[0.25em] text-cream/45">Prix en {c.devise}</span>
          </div>
          <div className="mt-6 flex items-center gap-2 font-label text-[10px] uppercase tracking-[0.18em] text-cream/45">
            <span>{HUB.nom}</span>
            <span className="relative h-px flex-1 overflow-hidden bg-white/10">
              <motion.span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-ember-400 to-transparent"
                animate={{ x: ['-100%', '300%'] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.8 }}
              />
            </span>
            <span>{nom}</span>
          </div>
          <dl className="mt-6 divide-y divide-white/[0.07] text-sm">
            {lignes
              .filter((l) => l.valeur !== null)
              .map((l) => (
                <div key={l.libelle} className="flex items-start justify-between gap-4 py-3">
                  <dt className="inline-flex shrink-0 items-center gap-2 text-cream/60">
                    <span className="text-ember-300">{l.icone}</span>
                    {l.libelle}
                  </dt>
                  <dd className="text-right font-medium text-cream">
                    {chargement ? (
                      <span className="inline-block h-3.5 w-24 animate-pulse rounded bg-white/10 align-middle" />
                    ) : (
                      l.valeur
                    )}
                  </dd>
                </div>
              ))}
          </dl>
          {c.tauxTva > 0 && (
            <p className="mt-4 text-xs text-cream/45">
              Tarifs hors {c.libelleTaxe} ; le calculateur affiche le prix {c.libelleTaxe} comprise.
            </p>
          )}
        </motion.div>
      </div>
    </section>
  );
}

// ─── Livraison à domicile : les quatre étapes, du fournisseur à la porte ───

// « vers l'Europe », « vers les États-Unis », « vers le Canada »
const VOL_VERS: Record<CodeCorridor, string> = { EU: 'l’Europe', US: 'les États-Unis', CA: 'le Canada' };

function LivraisonSection({ isDark, c }: { isDark: boolean; c: CorridorPublic }) {
  const [adresses, setAdresses] = useState(false);
  const moyens = moyensDePaiement(c);
  const etapes: { icone: ReactNode; titre: string; texte: string; action?: ReactNode }[] = [
    {
      icone: <MapPin size={18} />,
      titre: `Vos fournisseurs livrent ${HUB.nom}`,
      texte:
        'Vos colis sont pesés et enregistrés à votre nom à notre entrepôt. Vous recevez le numéro de suivi sur WhatsApp.',
      action: (
        <button
          type="button"
          onClick={() => setAdresses(true)}
          className={`mt-4 inline-flex items-center gap-1.5 text-sm font-semibold ${
            isDark ? 'text-ember-300 hover:text-ember-200' : 'text-cargo-700 hover:text-cargo-800'
          }`}
        >
          Adresses d’expédition en Chine <ArrowRight size={14} />
        </button>
      ),
    },
    {
      icone: <Plane size={18} />,
      titre: `Vol vers ${VOL_VERS[c.code]}`,
      texte: c.delaiAerien
        ? `Comptez environ ${c.delaiAerien} en avion. Vous êtes prévenu à chaque étape.`
        : 'Votre colis part dans le prochain vol. Vous êtes prévenu à chaque étape.',
    },
    {
      icone: <Receipt size={18} />,
      titre: 'Votre facture sur WhatsApp',
      texte: `À l’arrivée, une seule facture pour tous vos colis du lot${
        moyens.length ? `, à régler par ${moyens.join(', ').toLowerCase()}` : ''
      }.`,
    },
    {
      icone: <Truck size={18} />,
      titre: 'Livré chez vous',
      texte: `Une fois la facture réglée, votre colis part${
        c.transporteurs.length ? ` avec ${c.transporteurs.join(', ')}` : ''
      }, avec le numéro de suivi du transporteur.`,
    },
  ];

  return (
    <section
      id="livraison"
      className={`relative py-20 sm:py-28 transition-colors duration-300 ${isDark ? 'bg-ink-900' : 'bg-paper'}`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          isDark={isDark}
          eyebrow="Livraison à domicile"
          title="De Guangzhou jusqu’à votre porte"
          description={
            c.fraisLivraison
              ? `Livraison à domicile : ${formatPrixDevise(c.fraisLivraison, c.devise)} par colis, déjà compris dans le calculateur.`
              : 'Pas de dépôt à aller chercher : on vous livre chez vous.'
          }
          className="mb-14"
        />
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {etapes.map((e, i) => (
            <motion.li
              key={e.titre}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.7, delay: i * 0.08, ease: EASE }}
              className={`relative flex flex-col rounded-3xl border p-6 ${
                isDark ? 'border-white/10 bg-white/[0.025]' : 'border-slate-200 bg-white shadow-sm'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isDark ? 'bg-ember-400/15 text-ember-300' : 'bg-cargo-50 text-cargo-700'
                  }`}
                >
                  {e.icone}
                </span>
                <span className={`font-editorial text-3xl ${isDark ? 'text-cream/20' : 'text-slate-200'}`}>
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className={`mt-5 font-semibold ${isDark ? 'text-cream' : 'text-night-900'}`}>{e.titre}</h3>
              <p className={`mt-2 text-sm leading-relaxed ${isDark ? 'text-cream/60' : 'text-slate-600'}`}>{e.texte}</p>
              {e.action}
            </motion.li>
          ))}
        </ol>
      </div>
      <WarehouseAddressModal open={adresses} onClose={() => setAdresses(false)} />
    </section>
  );
}

// Apparition douce au chargement de la page (monte et passe du flou au net)
function Apparition({
  children,
  delay = 0,
  as = 'div',
  className,
}: {
  children: ReactNode;
  delay?: number;
  as?: 'div' | 'span';
  className?: string;
}) {
  const Comp = as === 'span' ? motion.span : motion.div;
  return (
    <Comp
      initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.9, ease: EASE, delay }}
      className={className}
    >
      {children}
    </Comp>
  );
}
