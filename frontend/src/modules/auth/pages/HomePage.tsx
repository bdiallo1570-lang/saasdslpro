import { useEffect, useRef, useState } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { useLandingTheme } from '@/modules/landing/landingTheme';
import { Navbar } from '@/modules/landing/sections/Navbar';
import { SectionRail } from '@/modules/landing/sections/SectionRail';
import { CinematicIntro, shouldPlayIntro } from '@/modules/landing/sections/CinematicIntro';
import { ScrollMarquee } from '@/modules/landing/sections/ScrollMarquee';
import { startSmoothScroll, setScrollLocked, scrollToId, scrollToTop } from '@/lib/smoothScroll';
import { VideoScrollStory } from '@/modules/landing/sections/VideoScrollStory';
import { HeroNetwork } from '@/modules/landing/network/HeroNetwork';
import { DestinationsSection } from '@/modules/landing/network/DestinationsSection';
import { PriceCalculator } from '@/modules/landing/sections/PriceCalculator';
import { MaritimeSection } from '@/modules/landing/maritime/MaritimeSection';
import { FreightReveal } from '@/modules/landing/sections/FreightReveal';
import { Testimonials } from '@/modules/landing/sections/Testimonials';
import { WarehousesSection } from '@/modules/landing/sections/WarehousesSection';
import { ForbiddenItems } from '@/modules/landing/sections/ForbiddenItems';
import { FAQ } from '@/modules/landing/sections/FAQ';
import { Footer } from '@/modules/landing/sections/Footer';
import { ChatAssistant } from '@/modules/landing/assistant/ChatAssistant';
import { WhatsAppFab } from '@/modules/landing/assistant/WhatsAppFab';
import { CookieNotice } from '@/modules/landing/sections/CookieNotice';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  DESTINATIONS,
  DestinationCode,
  destinationDuChemin,
  destinationRetenue,
  retenirDestination,
} from '@/modules/landing/network/destinations';
import { ContenuCorridor } from '@/modules/landing/corridor/LandingCorridor';
import { LIENS_CORRIDOR, metaCorridor, useCorridorAffiche } from '@/modules/landing/corridor/contenuCorridor';
import { usePageMeta } from '@/lib/pageMeta';

// Écran d'accueil : 'reseau' (globe des destinations, voir landing/network) ou 'video' (l'ancienne
// vidéo jouée au défilement, conservée telle quelle avec ses fichiers dans public/video).
// Remettre 'video' suffit à la rétablir ; la section Destinations reste affichée dans les deux cas.
const HERO = 'reseau' as 'reseau' | 'video';

// Landing unique pour les quatre destinations : « / » présente la Guinée, /europe, /etats-unis et
// /canada le corridor choisi (onglets de la barre du haut). Changer de destination change l'adresse
// sans recharger la page : seul le contenu bascule, et le choix est retenu pour la prochaine visite.
export default function HomePage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const destination = destinationDuChemin(pathname);
  const corridor = useCorridorAffiche(destination);
  // Guinée : titre et description d'index.html (aussi utilisés par les aperçus WhatsApp/Facebook) ;
  // les liens courts par réseau (/tiktok…, voir liensReseaux.ts) ne sont pas indexés, doublons de
  // l'accueil. Corridor : titre et description propres à la destination.
  usePageMeta(destination === 'GN' ? { indexable: pathname === '/' } : metaCorridor(destination));
  const { isDark, toggle } = useLandingTheme(false);
  const calculatorRef = useRef<HTMLDivElement>(null);
  // L'ouverture animée ne se joue qu'une fois par session (voir CinematicIntro) ; sinon, la page
  // est immédiatement prête. `heroReady` se déclenche dès que le rideau commence à s'ouvrir.
  const [introPlaying, setIntroPlaying] = useState(shouldPlayIntro);
  const [heroReady, setHeroReady] = useState(!introPlaying);

  useEffect(() => startSmoothScroll(), []);
  useEffect(() => {
    if (!introPlaying) return;
    setScrollLocked(true);
    return () => setScrollLocked(false);
  }, [introPlaying]);

  // Visiteur qui revient sur « / » : la destination choisie lors de sa dernière visite s'ouvre
  useEffect(() => {
    if (pathname !== '/') return;
    const retenue = destinationRetenue();
    const chemin = DESTINATIONS.find((d) => d.code === retenue)?.chemin;
    if (chemin && chemin !== '/') navigate(chemin, { replace: true });
    // Au premier affichage seulement : ensuite, « / » est un choix explicite (onglet Guinée, logo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function choisirDestination(code: DestinationCode) {
    retenirDestination(code);
    navigate(DESTINATIONS.find((d) => d.code === code)!.chemin);
  }

  // Tout changement de destination (onglet, carte « Tarifs et calculateur », lien partagé ouvert
  // dans la page) : le choix est retenu et le nouveau contenu s'affiche depuis son haut de page
  const destinationPrecedente = useRef(destination);
  useEffect(() => {
    if (destinationPrecedente.current === destination) return;
    destinationPrecedente.current = destination;
    retenirDestination(destination);
    scrollToTop();
  }, [destination]);

  function scrollToCalculator() {
    scrollToId('calculateur');
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className={`min-h-screen transition-colors duration-300 ${isDark ? 'bg-ink-950' : 'bg-paper'}`}>
        {introPlaying && <CinematicIntro onOpen={() => setHeroReady(true)} onDone={() => setIntroPlaying(false)} />}
        <Navbar
          isDark={isDark}
          onToggleTheme={toggle}
          ready={heroReady}
          liens={corridor ? LIENS_CORRIDOR : undefined}
          destination={destination}
          onDestination={choisirDestination}
        />
        {/* Contenu principal (repère pour les lecteurs d'écran et les moteurs de recherche) */}
        <main>
          {corridor ? (
            <motion.div
              key={destination}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              <ContenuCorridor corridor={corridor} isDark={isDark} onToggleTheme={toggle} />
            </motion.div>
          ) : (
            <motion.div
              key="GN"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              {HERO === 'video' ? (
                <VideoScrollStory onSimulateClick={scrollToCalculator} ready={heroReady} />
              ) : (
                <HeroNetwork onSimulateClick={scrollToCalculator} ready={heroReady} />
              )}
              <SectionRail isDark={isDark} />

              {/* Le reste de la page glisse par-dessus l'accueil comme une feuille. Rythme éditorial :
            blocs « papier » (crème en mode clair) et blocs « nuit » (toujours sombres) en
            alternance — le bouton de thème passe le tout en sombre. */}
              <div
                className={`relative z-10 -mt-10 overflow-clip rounded-t-[2.5rem] shadow-[0_-24px_60px_-24px_rgba(0,0,0,0.5)] transition-colors duration-300 ${
                  isDark ? 'border-t border-white/10 bg-ink-950' : 'bg-paper'
                }`}
              >
                {HERO === 'video' && <ScrollMarquee isDark={isDark} />}
                {/* Papier : où et combien */}
                <DestinationsSection isDark={isDark} onSimulateClick={scrollToCalculator} />
                <PriceCalculator isDark={isDark} ref={calculatorRef} />
                {/* Nuit : l'avion, le bateau, la traversée */}
                <FreightReveal />
                <MaritimeSection isDark />
                {/* Papier : la confiance */}
                <Testimonials isDark={isDark} />
                <WarehousesSection isDark={isDark} />
                {/* Nuit : à savoir, questions, contacts */}
                <ForbiddenItems isDark />
                <FAQ isDark />
                <Footer isDark onToggleTheme={toggle} pageSombre={isDark} />
              </div>
            </motion.div>
          )}
        </main>

        {/* Assistant et WhatsApp de la destination affichée (l'assistant repart de zéro à chaque changement) */}
        <ChatAssistant key={destination} isDark={isDark} base={corridor?.assistant} />
        <WhatsAppFab href={corridor?.lienWhatsApp} />
        <CookieNotice isDark={isDark} actif={!introPlaying} boutonsFlottants />
      </div>
    </MotionConfig>
  );
}
