// Drapeaux des pays de destination, dessinés en formes vectorielles (aucune image à charger) :
// nets à toutes les tailles, à l'écran comme à l'impression. Proportions officielles, hauteur au choix.

type Doc = PDFKit.PDFDocument;
export type FlagCode = 'GN' | 'EU' | 'US' | 'CA';

// Rapport largeur / hauteur officiel de chaque drapeau
const RATIOS: Record<FlagCode, number> = { GN: 1.5, EU: 1.5, US: 1.9, CA: 2 };

export function flagWidth(code: FlagCode, height: number) {
  return height * RATIOS[code];
}

// Étoile à cinq branches, pointe en haut
function star(doc: Doc, cx: number, cy: number, r: number, color: string) {
  const inner = r * 0.382;
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
  }
  doc.polygon(...pts).fill(color);
}

function guinee(doc: Doc, x: number, y: number, h: number) {
  const b = (h * 1.5) / 3;
  doc.rect(x, y, b, h).fill('#CE1126');
  doc.rect(x + b, y, b, h).fill('#FCD116');
  doc.rect(x + 2 * b, y, b, h).fill('#009460');
}

// Union européenne : douze étoiles sur un cercle de rayon h/3, chaque étoile de rayon h/18
function europe(doc: Doc, x: number, y: number, h: number) {
  const w = h * 1.5;
  doc.rect(x, y, w, h).fill('#003399');
  const cx = x + w / 2;
  const cy = y + h / 2;
  for (let k = 0; k < 12; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 6;
    star(doc, cx + (h / 3) * Math.cos(a), cy + (h / 3) * Math.sin(a), h / 18, '#FFCC00');
  }
}

// États-Unis : 13 bandes, canton bleu sur 7 bandes, 50 étoiles en 9 rangées (6 et 5 en alternance)
function etatsUnis(doc: Doc, x: number, y: number, h: number) {
  const w = h * 1.9;
  const bande = h / 13;
  doc.rect(x, y, w, h).fill('#FFFFFF');
  for (let i = 0; i < 13; i += 2) doc.rect(x, y + i * bande, w, bande).fill('#B22234');
  doc.rect(x, y, h * 0.76, bande * 7).fill('#3C3B6E');
  const e = h * 0.054;
  const g = h * 0.063;
  for (let i = 0; i < 9; i++) {
    const n = i % 2 === 0 ? 6 : 5;
    for (let j = 0; j < n; j++) {
      const sx = x + (i % 2 === 0 ? 2 * j + 1 : 2 * j + 2) * g;
      star(doc, sx, y + (i + 1) * e, h * 0.0308, '#FFFFFF');
    }
  }
}

// Canada : rouge, blanc, rouge (1:2:1) et feuille d'érable (tracé officiel, repère 9600 × 4800)
const FEUILLE_ERABLE =
  'M4890 4430l-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79' +
  'l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27' +
  'l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38' +
  'l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z';

function canada(doc: Doc, x: number, y: number, h: number) {
  const rouge = '#D52B1E';
  doc.rect(x, y, h * 2, h).fill(rouge);
  doc.rect(x + h / 2, y, h, h).fill('#FFFFFF');
  doc.save();
  doc.translate(x, y).scale(h / 4800);
  doc.path(FEUILLE_ERABLE).fill(rouge);
  doc.restore();
}

const DESSINS: Record<FlagCode, (doc: Doc, x: number, y: number, h: number) => void> = {
  GN: guinee,
  EU: europe,
  US: etatsUnis,
  CA: canada,
};

// Dessine le drapeau (coins légèrement arrondis, fin liseré clair pour le détacher d'un fond
// sombre) et renvoie sa largeur
export function drawFlag(doc: Doc, code: FlagCode, x: number, y: number, height: number): number {
  const w = flagWidth(code, height);
  const rayon = Math.min(1.5, height / 10);
  doc.save();
  doc.roundedRect(x, y, w, height, rayon).clip();
  DESSINS[code](doc, x, y, height);
  doc.restore();
  doc.save();
  doc.roundedRect(x, y, w, height, rayon).lineWidth(0.5).strokeOpacity(0.35).stroke('#FFFFFF');
  doc.restore();
  return w;
}
