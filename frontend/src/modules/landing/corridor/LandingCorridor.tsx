import { tr, trx } from '@/lib/i18n';
import { ReactNode, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CreditCard, MapPin, MessageCircle, Package, Plane, Receipt, Ship, Truck } from 'lucide-react';
import { scrollToId } from '@/lib/smoothScroll';
import { WarehouseAddressModal } from '@/modules/warehouses/WarehouseAddressModal';
import { CalculateursSection } from '../sections/CalculateursSection';
import { SectionHeading } from '../sections/SectionHeading';
import { FondCorridor } from '../sections/FondCorridor';
import { FONDS_DESTINATION, Photo, PHOTOS } from '../photos';
import { ForbiddenItems } from '../sections/ForbiddenItems';
import { FAQ } from '../sections/FAQ';
import { Footer } from '../sections/Footer';
import { AirVsSea } from '../maritime/AirVsSea';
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
        <CalculateursSection isDark={isDark} offreAir={offreAir} offreMer={offreMer} />
        <LivraisonSection isDark={isDark} c={c} />
        {/* La traversée, épinglée au défilement comme pour la Guinée : de Guangzhou au port du corridor */}
        <SeaRouteScene
          traversee={TRAVERSEES[c.code]}
          jours={dureeTraversee(TRAVERSEES[c.code], c.delaiMaritime).jours}
          libelleDuree={dureeTraversee(TRAVERSEES[c.code], c.delaiMaritime).libelle}
        />
        <section aria-label={tr('Fret maritime')} data-nuit className="relative bg-ink-950 py-20 sm:py-24">
          <div className="mx-auto max-w-5xl space-y-12 px-4 sm:px-6">
            <SectionHeading
              isDark
              eyebrow={tr('Avion ou bateau ?')}
              title={tr('Le bon mode pour chaque envoi')}
              description={tr('L’avion pour la vitesse, le bateau pour le volume. Même équipe, même suivi.')}
            />
            <AirVsSea isDark offre={offreMer} />
          </div>
        </section>
        <ForbiddenItems isDark />
        <FAQ isDark items={faq} />
        <Footer isDark corridor={nom} lienWhatsApp={lienWhatsApp} onToggleTheme={onToggleTheme} pageSombre={isDark} />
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
      libelle: tr('Avion'),
      valeur: c.standardKg ? tr('dès {0}/kg', formatPrixDevise(c.standardKg, c.devise)) : tr('Sur devis'),
    },
    {
      icone: <Ship size={15} />,
      libelle: tr('Bateau'),
      valeur: c.maritimeM3 ? tr('dès {0}/m³', formatPrixDevise(c.maritimeM3, c.devise)) : tr('Sur devis'),
    },
    {
      icone: <Package size={15} />,
      libelle: tr('Délai en avion'),
      valeur: c.delaiAerien ? `≈ ${c.delaiAerien}` : null,
    },
    {
      icone: <Truck size={15} />,
      libelle: tr('Livraison'),
      valeur: c.fraisLivraison ? tr('{0} par colis', formatPrixDevise(c.fraisLivraison, c.devise)) : tr('Sur devis'),
    },
    { icone: <CreditCard size={15} />, libelle: tr('Paiement'), valeur: moyens.length ? moyens.join(' · ') : null },
  ];

  return (
    <section
      id="suivi"
      aria-label={tr('Fret de Chine {0}', VERS[c.code])}
      className="relative -mt-[110px] overflow-hidden bg-ink-950 text-cream"
    >
      {/* Fond propre au corridor : ses lieux emblématiques en diaporama */}
      <FondCorridor photos={FONDS_DESTINATION[c.code]} mise="panneau" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_72%_48%,rgba(255,179,92,0.10),transparent_70%)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
      </div>

      <div className="relative mx-auto flex max-w-7xl items-center px-6 pb-24 pt-44 sm:px-12 lg:min-h-[92svh] lg:pt-36">
        <div className="w-full text-center lg:w-[54%] lg:text-left">
          <Apparition delay={0.05}>
            <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm font-semibold text-ember-300 sm:text-base lg:justify-start">
              <span className="inline-flex items-center gap-3 whitespace-nowrap">
                <FlagIcon code={c.code} className="h-3.5 w-5" />
                {trx('Chine → {0}', nom)}
              </span>
              {c.couverture && <span className="whitespace-nowrap font-normal text-cream/75">{tr(c.couverture)}</span>}
            </p>
          </Apparition>
          <h1 className="mt-6 font-editorial text-[2.6rem] font-normal leading-[0.98] tracking-tight text-cream sm:text-6xl lg:text-[4.2rem]">
            <Apparition delay={0.2} as="span" className="block">
              {tr('Vos achats en Chine,')}
            </Apparition>
            <Apparition delay={0.35} as="span" className="block italic text-ember-300">
              {trx('livrés chez vous {0}', VERS[c.code])}
            </Apparition>
          </h1>
          <Apparition delay={0.5}>
            <p className="mx-auto mt-7 max-w-xl text-pretty text-base leading-relaxed text-cream/85 sm:text-lg lg:mx-0">
              {trx(
                'Vos fournisseurs livrent notre entrepôt de {0}, on s’occupe du vol, de la facture et de la livraison jusqu’à votre porte. Des tarifs clairs et un suivi WhatsApp à chaque étape.',
                HUB.nom,
              )}
            </p>
          </Apparition>
          <Apparition delay={0.65}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <button
                type="button"
                onClick={() => scrollToId('calculateur')}
                className="inline-flex items-center gap-2 rounded-full bg-cargo-500 px-6 py-3.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-cargo-400"
              >
                {tr('Calculer mon envoi')} <ArrowRight size={15} />
              </button>
              <a
                href={lienWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:border-ember-400/50 hover:bg-ember-400/10"
              >
                <MessageCircle size={15} /> {tr('Nous écrire sur WhatsApp')}
              </a>
            </div>
          </Apparition>

          {/* Fiche du corridor : les repères clés, en cartes vitrées sous les actions (la photo reste dégagée) */}
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.1, ease: EASE, delay: 0.8 }}
            className="mt-10"
          >
            <dl className="grid grid-cols-2 gap-3 text-left sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {lignes
                .filter((l) => l.valeur !== null && l.libelle !== tr('Paiement'))
                .map((l) => (
                  <div
                    key={l.libelle}
                    className="rounded-2xl border border-white/10 bg-ink-950/55 px-3 py-4 backdrop-blur-md transition-colors duration-300 hover:border-ember-400/40"
                  >
                    <dt className="flex items-center gap-2 text-xs text-cream/75">
                      <span className="text-ember-300">{l.icone}</span>
                      {l.libelle}
                    </dt>
                    <dd className="mt-2 whitespace-nowrap text-sm font-semibold text-cream">
                      {chargement ? (
                        <span className="inline-block h-3.5 w-20 animate-pulse rounded bg-white/10 align-middle" />
                      ) : (
                        l.valeur
                      )}
                    </dd>
                  </div>
                ))}
            </dl>
            <p className="mt-4 text-center text-xs text-cream/75 lg:text-left">
              {trx('Prix en {0}', c.devise)}
              {moyens.length > 0 && <> {trx('· Paiement : {0}', moyens.join(', '))}</>}
              {c.tauxTva > 0 && (
                <>
                  {' '}
                  {trx(
                    '· Tarifs hors {0}, le calculateur affiche le prix {1} comprise',
                    tr(c.libelleTaxe),
                    tr(c.libelleTaxe),
                  )}
                </>
              )}
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ─── Livraison à domicile : les quatre étapes, du fournisseur à la porte ───

// « vers l'Europe », « vers les États-Unis », « vers le Canada »
const VOL_VERS: Record<CodeCorridor, string> = { EU: tr('l’Europe'), US: tr('les États-Unis'), CA: tr('le Canada') };

function LivraisonSection({ isDark, c }: { isDark: boolean; c: CorridorPublic }) {
  const [adresses, setAdresses] = useState(false);
  const moyens = moyensDePaiement(c);
  const etapes: { photo: Photo; icone: ReactNode; titre: string; texte: string; action?: ReactNode }[] = [
    {
      photo: PHOTOS.etiquetage,
      icone: <MapPin size={18} />,
      titre: tr('Vos fournisseurs livrent {0}', HUB.nom),
      texte: tr(
        'Vos colis sont pesés et enregistrés à votre nom à notre entrepôt. Vous recevez le numéro de suivi sur WhatsApp.',
      ),
      action: (
        <button
          type="button"
          onClick={() => setAdresses(true)}
          className={`mt-4 inline-flex items-center gap-1.5 text-left text-sm font-semibold ${
            isDark ? 'text-ember-300 hover:text-ember-200' : 'text-cargo-700 hover:text-cargo-800'
          }`}
        >
          {tr('Voir les adresses')} <ArrowRight size={14} />
        </button>
      ),
    },
    {
      photo: PHOTOS.chargementAvion,
      icone: <Plane size={18} />,
      titre: tr('Vol vers {0}', VOL_VERS[c.code]),
      texte: c.delaiAerien
        ? tr('Comptez environ {0} en avion. Vous êtes prévenu à chaque étape.', c.delaiAerien)
        : tr('Votre colis part dans le prochain vol. Vous êtes prévenu à chaque étape.'),
    },
    {
      photo: PHOTOS.telephone,
      icone: <Receipt size={18} />,
      titre: tr('Votre facture sur WhatsApp'),
      texte: tr(
        'À l’arrivée, une seule facture pour tous vos colis du lot{0}.',
        moyens.length ? tr(', à régler par {0}', moyens.join(', ').toLowerCase()) : '',
      ),
    },
    {
      photo: PHOTOS.livreur,
      icone: <Truck size={18} />,
      titre: tr('Livré chez vous'),
      texte: tr(
        'Une fois la facture réglée, votre colis part{0}, avec le numéro de suivi du transporteur.',
        c.transporteurs.length ? ' ' + tr('avec {0}', c.transporteurs.join(', ')) : '',
      ),
    },
  ];

  return (
    <section
      id="livraison"
      className={`relative py-20 sm:py-24 transition-colors duration-300 ${isDark ? 'bg-ink-900' : 'bg-paper'}`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          isDark={isDark}
          eyebrow={tr('Livraison à domicile')}
          title={tr('De Guangzhou jusqu’à votre porte')}
          description={
            c.fraisLivraison
              ? tr(
                  'Livraison à domicile : {0} par colis, déjà compris dans le calculateur.',
                  formatPrixDevise(c.fraisLivraison, c.devise),
                )
              : tr('Pas de dépôt à aller chercher : on vous livre chez vous.')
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
              className={`group relative flex flex-col overflow-hidden rounded-3xl border p-6 ${
                isDark ? 'border-white/10 bg-white/[0.025]' : 'border-slate-200 bg-white shadow-sm'
              }`}
            >
              {/* Photo de l'étape : zoom lent au survol, icône posée sur le bord */}
              <div className="-mx-6 -mt-6 aspect-[4/3] overflow-hidden">
                <img
                  src={e.photo.src}
                  style={{ objectPosition: e.photo.position }}
                  alt={e.photo.alt}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110"
                />
              </div>
              <div className="relative -mt-5 flex items-end justify-between">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-lg ${
                    isDark ? 'bg-ink-800 text-ember-300' : 'bg-white text-cargo-700'
                  }`}
                >
                  {e.icone}
                </span>
                <span
                  className={`translate-y-4 font-editorial text-3xl leading-none ${isDark ? 'text-cream/70' : 'text-slate-500'}`}
                >
                  {i + 1}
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
