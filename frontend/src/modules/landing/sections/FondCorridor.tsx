import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MapPin } from 'lucide-react';
import type { Photo } from '../photos';

// Fond propre à chaque corridor, derrière le haut de page : ses photos en diaporama (fondu enchaîné
// et lent zoom « Ken Burns »), cadrées sur leur sujet (voir photos.ts).
// - « plein » : la photo couvre tout le haut de page, voile sombre côté texte (Guinée, avec le globe)
// - « panneau » : la photo occupe la moitié droite, nette, et se fond dans le noir côté texte ; sur
//   téléphone, elle passe en fond derrière le texte
// Mouvements réduits (réglage du système) : première photo fixe.

const DUREE_IMAGE = 7000;

interface FondCorridorProps {
  photos: readonly Photo[];
  mise?: 'plein' | 'panneau';
}

export function FondCorridor({ photos, mise = 'plein' }: FondCorridorProps) {
  const reduit = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduit || photos.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % photos.length), DUREE_IMAGE);
    return () => clearInterval(t);
  }, [reduit, photos.length]);

  const photo = photos[index % Math.max(1, photos.length)];

  const diaporama = (
    <AnimatePresence>
      {photo && (
        <motion.img
          key={photo.src}
          src={photo.src}
          alt=""
          initial={{ opacity: 0, scale: reduit ? 1 : 1.12 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            opacity: { duration: 1.4, ease: 'easeInOut' },
            scale: { duration: (DUREE_IMAGE + 1400) / 1000, ease: [0.25, 0.1, 0.25, 1] },
          }}
          style={{ objectPosition: photo.position }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </AnimatePresence>
  );

  if (mise === 'panneau') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 overflow-hidden lg:left-auto lg:w-[54%]">
          {diaporama}
          {/* Fondu vers le noir côté texte ; sur téléphone, voile plein pour la lisibilité */}
          <div className="absolute inset-0 bg-ink-950/70 lg:bg-transparent lg:bg-gradient-to-r lg:from-ink-950 lg:via-ink-950/30 lg:to-transparent" />
          <div className="absolute inset-y-0 left-0 hidden w-24 bg-gradient-to-r from-ink-950 to-transparent lg:block" />
        </div>
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-ink-950/85 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {diaporama}
      <div className="absolute inset-0 bg-ink-950/60 lg:bg-transparent lg:bg-gradient-to-r lg:from-ink-950/90 lg:via-ink-950/55 lg:to-ink-950/10" />
      <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-ink-950/85 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-ink-950 to-transparent" />
      {/* Nom du lieu photographié */}
      {photo?.lieu && (
        <div className="absolute inset-x-0 bottom-14 mx-auto max-w-7xl px-6 sm:px-12">
          <motion.p
            key={photo.src}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 0.4 }}
            className="flex items-center gap-2 text-xs text-cream/80"
          >
            <MapPin size={13} className="shrink-0 text-ember-300" />
            {photo.lieu}
          </motion.p>
        </div>
      )}
    </div>
  );
}
