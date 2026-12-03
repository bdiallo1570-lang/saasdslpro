import { useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { useLandingTheme } from '@/modules/landing/landingTheme';
import { Navbar } from '@/modules/landing/sections/Navbar';
import { SectionRail } from '@/modules/landing/sections/SectionRail';
import { CinematicIntro, shouldPlayIntro } from '@/modules/landing/sections/CinematicIntro';
import { ScrollMarquee } from '@/modules/landing/sections/ScrollMarquee';
import { startSmoothScroll, setScrollLocked, scrollToId } from '@/lib/smoothScroll';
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
import { useLocation } from 'react-router-dom';
import { usePageMeta } from '@/lib/pageMeta';

// Écran d'accueil : 'reseau' (globe des destinations, voir landing/network) ou 'video' (l'ancienne
// vidéo jouée au défilement, conservée telle quelle avec ses fichiers dans public/video).
// Remettre 'video' suffit à la rétablir ; la section Destinations reste affichée dans les deux cas.
const HERO = 'reseau' as 'reseau' | 'video';

export default function HomePage() {
  // Titre et description d'index.html (aussi utilisés par les aperçus WhatsApp/Facebook). Les liens
  // courts par réseau (/tiktok…, voir liensReseaux.ts) ne sont pas indexés : doublons de l'accueil.
  const { pathname } = useLocation();
  usePageMeta({ indexable: pathname === '/' });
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

  function scrollToCalculator() {
    scrollToId('calculateur');
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className={`min-h-screen transition-colors duration-300 ${isDark ? 'bg-ink-950' : 'bg-paper'}`}>
        {introPlaying && <CinematicIntro onOpen={() => setHeroReady(true)} onDone={() => setIntroPlaying(false)} />}
        <Navbar isDark={isDark} onToggleTheme={toggle} ready={heroReady} />
        {/* Contenu principal (repère pour les lecteurs d'écran et les moteurs de recherche) */}
        <main>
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
        </main>

        <ChatAssistant isDark={isDark} />
        <WhatsAppFab />
        <CookieNotice isDark={isDark} actif={!introPlaying} boutonsFlottants />
      </div>
    </MotionConfig>
  );
}
