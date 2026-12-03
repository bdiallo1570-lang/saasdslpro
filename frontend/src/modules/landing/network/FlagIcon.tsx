import type { DestinationCode } from './destinations';

// Drapeaux des destinations en SVG (couleurs et proportions officielles), affichés dans une même
// boîte 3:2 aux coins arrondis : les drapeaux plus larges (États-Unis, Canada) sont recadrés au
// centre. Les émojis drapeaux ne s'affichent pas sous Windows, d'où ce dessin.

function etoile(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.382;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(3)},${(cy + rad * Math.sin(a)).toFixed(3)}`);
  }
  return pts.join(' ');
}

const ETOILES_UE = Array.from({ length: 12 }, (_, k) => {
  const a = -Math.PI / 2 + (k * Math.PI) / 6;
  return etoile(15 + (10 / 3) * Math.cos(a), 10 + (10 / 3) * Math.sin(a), 10 / 18);
});

// États-Unis, repère 190 × 100 : 50 étoiles en 9 rangées (6 et 5 en alternance)
const ETOILES_US = Array.from({ length: 9 }, (_, i) =>
  Array.from({ length: i % 2 === 0 ? 6 : 5 }, (_, j) =>
    etoile((i % 2 === 0 ? 2 * j + 1 : 2 * j + 2) * 6.3, (i + 1) * 5.4, 3.08),
  ),
).flat();

const FEUILLE_ERABLE =
  'M4890 4430l-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79' +
  'l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27' +
  'l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38' +
  'l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z';

function Dessin({ code }: { code: DestinationCode }) {
  switch (code) {
    case 'GN':
      return (
        <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <rect width="10" height="20" fill="#CE1126" />
          <rect x="10" width="10" height="20" fill="#FCD116" />
          <rect x="20" width="10" height="20" fill="#009460" />
        </svg>
      );
    case 'EU':
      return (
        <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <rect width="30" height="20" fill="#003399" />
          {ETOILES_UE.map((p) => (
            <polygon key={p} points={p} fill="#FFCC00" />
          ))}
        </svg>
      );
    case 'US':
      return (
        <svg viewBox="0 0 190 100" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <rect width="190" height="100" fill="#FFFFFF" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} y={(i * 2 * 100) / 13} width="190" height={100 / 13} fill="#B22234" />
          ))}
          <rect width="76" height={(7 * 100) / 13} fill="#3C3B6E" />
          {ETOILES_US.map((p) => (
            <polygon key={p} points={p} fill="#FFFFFF" />
          ))}
        </svg>
      );
    case 'CA':
      return (
        <svg viewBox="0 0 9600 4800" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <rect width="9600" height="4800" fill="#D52B1E" />
          <rect x="2400" width="4800" height="4800" fill="#FFFFFF" />
          <path d={FEUILLE_ERABLE} fill="#D52B1E" />
        </svg>
      );
  }
}

export function FlagIcon({ code, className = 'h-4 w-6' }: { code: DestinationCode; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 overflow-hidden rounded-[3px] ring-1 ring-white/15 ${className}`}
    >
      <Dessin code={code} />
    </span>
  );
}
