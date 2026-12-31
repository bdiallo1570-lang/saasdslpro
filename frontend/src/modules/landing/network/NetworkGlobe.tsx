import { tr } from '@/lib/i18n';
import { useEffect, useRef } from 'react';

// Globe du réseau DSL, dessiné sur un canvas 2D (aucune bibliothèque) : la terre en points, les
// lignes de fret qui partent de Guangzhou et s'élèvent au-dessus du globe, et une caméra qui pivote
// en douceur vers la destination choisie. On peut aussi le faire tourner à la main.
//
// Projection orthographique : chaque point (longitude, latitude) devient un vecteur unitaire,
// tourné pour que le centre de la vue fasse face à l'écran ; un point est visible si sa
// profondeur est positive. Les lignes suivent l'arc de grand cercle (le trajet le plus court sur
// la sphère), soulevées d'autant plus que la distance est grande.
//
// Économe : boucle d'animation arrêtée hors de l'écran et onglet masqué ; mouvements réduits
// (réglage du système) : image fixe, sans rotation ni impulsions.

export interface GlobeRoute {
  code: string;
  label: string;
  to: [number, number];
}

interface NetworkGlobeProps {
  hub: { label: string; position: [number, number] };
  routes: GlobeRoute[];
  active: string;
  className?: string;
  // Appelé quand le visiteur fait tourner le globe à la main
  onInteract?: () => void;
}

type V3 = [number, number, number];
const DEG = Math.PI / 180;
const ARC_POINTS = 72;

// Couleurs de la marque (encre, crème, ambre), voir tailwind.config.js
const CREAM = '237,231,219';
const EMBER = '255,179,92';

function vec(lon: number, lat: number): V3 {
  const c = Math.cos(lat * DEG);
  return [c * Math.cos(lon * DEG), c * Math.sin(lon * DEG), Math.sin(lat * DEG)];
}

function lonLat([x, y, z]: V3): [number, number] {
  return [Math.atan2(y, x) / DEG, Math.asin(Math.max(-1, Math.min(1, z))) / DEG];
}

// Points de l'arc de grand cercle entre a et b, soulevés en leur milieu
function arc(a: V3, b: V3): Float32Array {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const w = Math.acos(dot);
  const s = Math.sin(w) || 1;
  const lift = 0.06 + 0.26 * (w / Math.PI);
  const out = new Float32Array(ARC_POINTS * 3);
  for (let i = 0; i < ARC_POINTS; i++) {
    const t = i / (ARC_POINTS - 1);
    const k1 = Math.sin((1 - t) * w) / s;
    const k2 = Math.sin(t * w) / s;
    const h = 1 + lift * Math.sin(Math.PI * t);
    out[i * 3] = (k1 * a[0] + k2 * b[0]) * h;
    out[i * 3 + 1] = (k1 * a[1] + k2 * b[1]) * h;
    out[i * 3 + 2] = (k1 * a[2] + k2 * b[2]) * h;
  }
  return out;
}

// Vue cadrée sur un trajet : le milieu de l’arc (les deux bouts restent ainsi dans l’hémisphère visible)
function cadrage(a: V3, b: V3): [number, number] {
  const m: V3 = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const n = Math.hypot(...m) || 1;
  const [lon, lat] = lonLat([m[0] / n, m[1] / n, m[2] / n]);
  return [lon, Math.max(-10, Math.min(62, lat))];
}

const ecartAngle = (de: number, vers: number) => ((((vers - de) % 360) + 540) % 360) - 180;

export function NetworkGlobe({ hub, routes, active, className, onInteract }: NetworkGlobeProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Valeurs lues par la boucle d'animation sans la relancer
  const activeRef = useRef(active);
  const onInteractRef = useRef(onInteract);
  const changeRef = useRef<() => void>(() => {});

  useEffect(() => {
    activeRef.current = active;
    changeRef.current();
  }, [active]);
  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!wrap || !canvas || !ctx) return;

    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hubV = vec(hub.position[0], hub.position[1]);
    const lignes = routes.map((r) => {
      const to = vec(r.to[0], r.to[1]);
      return { ...r, toV: to, pts: arc(hubV, to), vue: cadrage(hubV, to) };
    });
    const cible = () => lignes.find((l) => l.code === activeRef.current) ?? lignes[0];

    // État de la caméra et des animations
    let [lon, lat] = cible().vue;
    let actifDepuis = performance.now();
    let dots: Float32Array | null = null;
    let dotsDepuis = 0;
    let largeur = 0;
    let hauteur = 0;
    let dpr = 1;
    let rafId = 0;
    let visible = true;
    let dernier = performance.now();
    let glisse: { x: number; y: number; lon: number; lat: number } | null = null;
    let libreJusqua = 0;

    // Points de terre, chargés à part
    let annule = false;
    import('./landDots').then(({ LAND_DOTS }) => {
      if (annule) return;
      const brut = LAND_DOTS.split(',');
      const out = new Float32Array((brut.length / 2) * 3);
      for (let i = 0, j = 0; i < brut.length; i += 2, j += 3) {
        const v = vec(Number(brut[i + 1]) / 10, Number(brut[i]) / 10);
        out[j] = v[0];
        out[j + 1] = v[1];
        out[j + 2] = v[2];
      }
      dots = out;
      dotsDepuis = performance.now();
      demarrer();
    });

    function dimensionner() {
      const r = wrap!.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      largeur = r.width;
      hauteur = r.height;
      canvas!.width = Math.round(largeur * dpr);
      canvas!.height = Math.round(hauteur * dpr);
      demarrer();
    }

    function dessiner(now: number) {
      const W = canvas!.width;
      const H = canvas!.height;
      const cx = W / 2;
      const cy = H / 2;
      const R = (Math.min(W, H) / 2) * 0.76;
      ctx!.clearRect(0, 0, W, H);

      const cL = Math.cos(lon * DEG);
      const sL = Math.sin(lon * DEG);
      const cP = Math.cos(lat * DEG);
      const sP = Math.sin(lat * DEG);
      // Projection : [écran x, écran y, profondeur]
      const proj = (x: number, y: number, z: number): V3 => {
        const x1 = x * cL + y * sL;
        const y1 = -x * sL + y * cL;
        return [cx + R * y1, cy - R * (-x1 * sP + z * cP), x1 * cP + z * sP];
      };
      // Point au-dessus du globe : caché seulement derrière le disque
      const cache = (p: V3) => p[2] < 0 && (p[0] - cx) ** 2 + (p[1] - cy) ** 2 < R * R;

      // Halo ambré très léger, puis le disque du globe
      const halo = ctx!.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.28);
      halo.addColorStop(0, `rgba(${EMBER},0.2)`);
      halo.addColorStop(1, `rgba(${EMBER},0)`);
      ctx!.fillStyle = halo;
      ctx!.fillRect(0, 0, W, H);
      const disque = ctx!.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      disque.addColorStop(0, '#171a21');
      disque.addColorStop(1, '#07080b');
      ctx!.beginPath();
      ctx!.arc(cx, cy, R, 0, Math.PI * 2);
      ctx!.fillStyle = disque;
      ctx!.fill();
      ctx!.lineWidth = dpr;
      ctx!.strokeStyle = `rgba(${CREAM},0.10)`;
      ctx!.stroke();

      // Terre en points : plus clairs et plus gros au centre, estompés vers le bord
      if (dots) {
        const apparition = reduit ? 1 : Math.min(1, (now - dotsDepuis) / 900);
        const NIV = 6;
        const taille = 1.25 * dpr;
        const parNiveau: number[][] = Array.from({ length: NIV }, () => []);
        for (let j = 0; j < dots.length; j += 3) {
          const x = dots[j];
          const y = dots[j + 1];
          const z = dots[j + 2];
          const x1 = x * cL + y * sL;
          const d = x1 * cP + z * sP;
          if (d <= 0.02) continue;
          const y1 = -x * sL + y * cL;
          const niveau = Math.min(NIV - 1, Math.floor(d * NIV));
          parNiveau[niveau].push(cx + R * y1, cy - R * (-x1 * sP + z * cP));
        }
        parNiveau.forEach((pts, n) => {
          const d = (n + 0.5) / NIV;
          ctx!.fillStyle = `rgba(${CREAM},${((0.08 + 0.5 * d) * apparition).toFixed(3)})`;
          const s = taille * (0.6 + 0.4 * d);
          for (let k = 0; k < pts.length; k += 2) ctx!.fillRect(pts[k] - s / 2, pts[k + 1] - s / 2, s, s);
        });
      }

      // Lignes de fret : les autres discrètes, l'active qui se trace puis porte une impulsion
      const enCours = activeRef.current;
      const trace = reduit ? 1 : Math.min(1, (now - actifDepuis) / 1300);
      for (const l of lignes) {
        const estActive = l.code === enCours;
        const fin = estActive ? Math.max(2, Math.round(trace * ARC_POINTS)) : ARC_POINTS;
        ctx!.beginPath();
        let ouvert = false;
        for (let i = 0; i < fin; i++) {
          const p = proj(l.pts[i * 3], l.pts[i * 3 + 1], l.pts[i * 3 + 2]);
          if (cache(p)) {
            ouvert = false;
            continue;
          }
          if (ouvert) ctx!.lineTo(p[0], p[1]);
          else ctx!.moveTo(p[0], p[1]);
          ouvert = true;
        }
        if (estActive) {
          ctx!.save();
          ctx!.shadowColor = `rgba(${EMBER},0.9)`;
          ctx!.shadowBlur = 20 * dpr;
          ctx!.lineWidth = 2.4 * dpr;
          ctx!.strokeStyle = `rgba(${EMBER},0.95)`;
          ctx!.stroke();
          ctx!.restore();
        } else {
          ctx!.lineWidth = dpr;
          ctx!.strokeStyle = `rgba(${CREAM},0.22)`;
          ctx!.stroke();
        }

        // Impulsion qui voyage le long de la ligne (traînée qui s'estompe)
        if (!reduit && (estActive ? trace >= 1 : true)) {
          const periode = estActive ? 2600 : 5200;
          const decalage = estActive ? 0 : (l.code.charCodeAt(0) * 397) % periode;
          const t = ((now + decalage) % periode) / periode;
          const tete = Math.floor(t * (ARC_POINTS - 1));
          for (let k = 0; k < 10; k++) {
            const i = tete - k;
            if (i < 0) break;
            const p = proj(l.pts[i * 3], l.pts[i * 3 + 1], l.pts[i * 3 + 2]);
            if (cache(p)) continue;
            const a = (1 - k / 10) * (estActive ? 1 : 0.45);
            ctx!.beginPath();
            ctx!.arc(p[0], p[1], (estActive ? 3.2 : 2) * dpr * (1 - k / 14), 0, Math.PI * 2);
            ctx!.fillStyle = `rgba(${estActive ? '255,217,168' : CREAM},${a.toFixed(3)})`;
            ctx!.fill();
          }
        }
      }

      // Repères : Guangzhou (point de départ, onde qui pulse) et les destinations
      ctx!.font = `500 ${10.5 * dpr}px "JetBrains Mono Variable", ui-monospace, monospace`;
      ctx!.textBaseline = 'middle';
      if ('letterSpacing' in ctx!)
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${1.6 * dpr}px`;
      const repere = (v: V3, label: string, actif: boolean, depart: boolean) => {
        const p = proj(v[0], v[1], v[2]);
        if (p[2] <= 0) return;
        const fondu = Math.min(1, (p[2] - 0.02) / 0.25);
        if (fondu <= 0) return;
        if ((actif || depart) && !reduit) {
          const t = (now % 2400) / 2400;
          ctx!.beginPath();
          ctx!.arc(p[0], p[1], (4 + 26 * t) * dpr, 0, Math.PI * 2);
          ctx!.strokeStyle = `rgba(${EMBER},${(0.6 * (1 - t) * fondu).toFixed(3)})`;
          ctx!.lineWidth = dpr;
          ctx!.stroke();
        }
        ctx!.beginPath();
        ctx!.arc(p[0], p[1], (depart ? 3.6 : actif ? 3.2 : 2.4) * dpr, 0, Math.PI * 2);
        ctx!.fillStyle = depart || actif ? `rgba(${EMBER},${fondu})` : `rgba(${CREAM},${0.8 * fondu})`;
        ctx!.fill();
        ctx!.shadowColor = 'rgba(0,0,0,0.85)';
        ctx!.shadowBlur = 6 * dpr;
        ctx!.fillStyle = depart || actif ? `rgba(255,217,168,${fondu})` : `rgba(${CREAM},${(0.55 * fondu).toFixed(3)})`;
        // À droite du point, ou à gauche si l'étiquette sortait du cadre (téléphone)
        const texte = label.toUpperCase();
        const aGauche = p[0] + 9 * dpr + ctx!.measureText(texte).width > W - 4 * dpr;
        ctx!.textAlign = aGauche ? 'right' : 'left';
        ctx!.fillText(texte, p[0] + (aGauche ? -9 : 9) * dpr, p[1]);
        ctx!.textAlign = 'left';
        ctx!.shadowBlur = 0;
      };
      for (const l of lignes) repere(l.toV, l.label, l.code === enCours, false);
      repere(hubV, hub.label, false, true);
    }

    function image(now: number) {
      rafId = 0;
      const dt = Math.min(0.05, (now - dernier) / 1000);
      dernier = now;
      // Caméra : rejoint la vue du trajet actif (approche exponentielle), avec une légère dérive
      if (!glisse && now > libreJusqua) {
        const [tLon, tLat] = cible().vue;
        const derive = reduit ? 0 : Math.sin(now / 6000) * 9;
        const k = reduit ? 1 : 1 - Math.exp(-dt * 2.4);
        lon += ecartAngle(lon, tLon + derive) * k;
        lat += (tLat - lat) * k;
      }
      dessiner(now);
      if (!reduit && visible && !document.hidden) rafId = requestAnimationFrame(image);
    }

    function demarrer() {
      if (rafId || !largeur) return;
      dernier = performance.now();
      rafId = requestAnimationFrame(image);
    }

    changeRef.current = () => {
      actifDepuis = performance.now();
      libreJusqua = 0;
      demarrer();
    };

    // Rotation à la main (souris, doigt)
    const bas = (e: PointerEvent) => {
      glisse = { x: e.clientX, y: e.clientY, lon, lat };
      canvas.setPointerCapture(e.pointerId);
      onInteractRef.current?.();
    };
    const bouge = (e: PointerEvent) => {
      if (!glisse) return;
      const echelle = 180 / (Math.PI * (Math.min(largeur, hauteur) / 2) * 0.76);
      lon = glisse.lon - (e.clientX - glisse.x) * echelle;
      lat = Math.max(-60, Math.min(70, glisse.lat + (e.clientY - glisse.y) * echelle));
      demarrer();
    };
    const haut = () => {
      if (!glisse) return;
      glisse = null;
      // Après un moment, la caméra revient d'elle-même sur le trajet choisi
      libreJusqua = performance.now() + 4000;
      demarrer();
    };
    canvas.addEventListener('pointerdown', bas);
    canvas.addEventListener('pointermove', bouge);
    canvas.addEventListener('pointerup', haut);
    canvas.addEventListener('pointercancel', haut);

    const ro = new ResizeObserver(dimensionner);
    ro.observe(wrap);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) demarrer();
    });
    io.observe(wrap);
    const onglet = () => !document.hidden && demarrer();
    document.addEventListener('visibilitychange', onglet);
    dimensionner();

    return () => {
      annule = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onglet);
      canvas.removeEventListener('pointerdown', bas);
      canvas.removeEventListener('pointermove', bouge);
      canvas.removeEventListener('pointerup', haut);
      canvas.removeEventListener('pointercancel', haut);
      changeRef.current = () => {};
    };
  }, [hub, routes]);

  return (
    <div ref={wrapRef} className={`relative ${className ?? ''}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={tr(
          'Carte du réseau DSL Air Cargo : départ de {0} vers {1}.',
          hub.label,
          routes.map((r) => r.label).join(', '),
        )}
        className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
      />
    </div>
  );
}
