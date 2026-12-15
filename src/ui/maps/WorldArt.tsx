// Prozedural verfeinerte, aber feste (deterministische) Zeichnung der Welt „Eldoria“.
// Die Grundformen sind von Hand gesetzt, eine Pseudo-Zufallsfunktion mit festem Startwert
// sorgt für natürliche Küsten und verteilt Bäume, Berge und Dünen immer gleich.
import { memo } from 'react';

type P = [number, number];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Unterteilt einen geschlossenen Linienzug und verschiebt Zwischenpunkte zufällig → „Küstenlinie“. */
function roughen(points: P[], seed: number, amp: number, depth = 3, closed = true): P[] {
  const rnd = mulberry32(seed);
  let pts = points;
  let a = amp;
  for (let d = 0; d < depth; d++) {
    const out: P[] = [];
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      out.push(p);
      const mx = (p[0] + q[0]) / 2;
      const my = (p[1] + q[1]) / 2;
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const len = Math.hypot(dx, dy) || 1;
      const off = (rnd() - 0.5) * 2 * a * Math.min(1, len / 80);
      out.push([mx - (dy / len) * off, my + (dx / len) * off]);
    }
    if (!closed) out.push(pts[pts.length - 1]);
    pts = out;
    a *= 0.55;
  }
  return pts;
}

/** Glatter Pfad durch Punkte (Catmull-Rom → Bézier). */
function smooth(points: P[], closed = true): string {
  const n = points.length;
  const get = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return closed ? d + 'Z' : d;
}

const COAST: P[] = [
  [260, 95], [400, 70], [520, 110], [575, 165], [610, 150], [640, 70], [800, 80], [980, 52], [1200, 72], [1400, 42], [1610, 55],
  [1610, 1110], [1400, 1065], [1200, 1030], [1050, 1068], [900, 1045], [790, 1010], [700, 1000], [640, 1030], [520, 985], [420, 945],
  [300, 955], [200, 910], [150, 870], [205, 815], [250, 790], [180, 760], [175, 735], [235, 690], [205, 610], [250, 520], [225, 445],
  [290, 405], [245, 335], [285, 255], [225, 185],
];

const ISLANDS: P[][] = [
  [[70, 470], [120, 455], [140, 500], [110, 545], [65, 525]],
  [[95, 620], [135, 610], [150, 650], [115, 675], [85, 655]],
  [[1450, 1080], [1500, 1060], [1540, 1090], [1480, 1100]],
];

const LAKE: P[] = [[740, 545], [785, 522], [835, 538], [840, 575], [800, 598], [752, 590]];
const NORTH_LAKE: P[] = [[1120, 160], [1160, 150], [1180, 180], [1145, 200], [1110, 190]];

const RIVERS: { pts: P[]; w: number }[] = [
  { pts: [[985, 330], [930, 390], [880, 440], [840, 495], [800, 540]], w: 5 },
  { pts: [[760, 585], [715, 640], [650, 690], [600, 712], [555, 725], [470, 742], [380, 752], [300, 770], [225, 776]], w: 6.5 },
  { pts: [[930, 600], [880, 650], [835, 698], [770, 690], [700, 655]], w: 3.5 },
  { pts: [[760, 220], [700, 200], [640, 185], [600, 178]], w: 3.5 },
  { pts: [[1150, 200], [1180, 280], [1190, 380]], w: 3 },
];

const ROADS: P[][] = [
  [[430, 560], [490, 640], [555, 725]],
  [[430, 560], [560, 600], [690, 615], [830, 700], [985, 625]],
  [[430, 560], [520, 430], [620, 330], [740, 260], [830, 225]],
  [[555, 725], [640, 850], [720, 965]],
  [[985, 625], [1090, 560]],
];

const BORDERS: P[][] = [
  [[240, 330], [420, 300], [600, 300], [780, 300], [920, 280], [1080, 260], [1250, 180], [1380, 140]],
  [[1380, 140], [1300, 330], [1150, 480], [1060, 600], [1100, 760], [1180, 880]],
  [[300, 955], [470, 880], [650, 880], [850, 870], [1050, 880], [1180, 880], [1400, 900], [1610, 880]],
];

function scatterInEllipse(cx: number, cy: number, rx: number, ry: number, n: number, seed: number): P[] {
  const rnd = mulberry32(seed);
  const out: P[] = [];
  let guard = 0;
  while (out.length < n && guard++ < n * 20) {
    const x = (rnd() * 2 - 1) * rx;
    const y = (rnd() * 2 - 1) * ry;
    if ((x * x) / (rx * rx) + (y * y) / (ry * ry) > 1) continue;
    if (out.some((p) => Math.hypot(p[0] - (cx + x), p[1] - (cy + y)) < 13)) continue;
    out.push([cx + x, cy + y]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}

function alongPath(pts: P[], n: number, spread: number, seed: number): P[] {
  const rnd = mulberry32(seed);
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
    const lt = t * (pts.length - 1) - seg;
    const x = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * lt + (rnd() - 0.5) * spread;
    const y = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * lt + (rnd() - 0.5) * spread * 0.6;
    out.push([x, y]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}

const FORESTS = [
  ...scatterInEllipse(585, 485, 155, 85, 95, 11),
  ...scatterInEllipse(470, 240, 90, 45, 30, 12),
  ...scatterInEllipse(1330, 560, 130, 90, 60, 13),
  ...scatterInEllipse(1000, 740, 70, 40, 18, 14),
  ...scatterInEllipse(350, 650, 55, 35, 12, 15),
];

const MOUNTAINS = [
  ...alongPath([[880, 260], [1000, 290], [1100, 330], [1200, 390], [1290, 450]], 26, 70, 21),
  ...alongPath([[700, 875], [850, 860], [1000, 875], [1150, 870], [1250, 890]], 20, 40, 22),
  ...alongPath([[420, 150], [520, 120], [700, 130], [860, 140]], 14, 40, 23),
];

const DUNES = scatterInEllipse(1000, 980, 280, 55, 40, 31);
const SWAMP = scatterInEllipse(1210, 735, 70, 40, 22, 41);
const HILLS = scatterInEllipse(950, 520, 90, 50, 14, 51);

const coastPath = smooth(roughen(COAST, 7, 26, 4));
const islandPaths = ISLANDS.map((p, i) => smooth(roughen(p, 100 + i, 10, 3)));
const lakePath = smooth(roughen(LAKE, 3, 8, 3));
const northLakePath = smooth(roughen(NORTH_LAKE, 4, 6, 2));
const riverPaths = RIVERS.map((r, i) => ({ d: smooth(roughen(r.pts, 200 + i, 14, 3, false), false), w: r.w }));
const roadPaths = ROADS.map((r, i) => smooth(roughen(r, 300 + i, 10, 2, false), false));
const borderPaths = BORDERS.map((b, i) => smooth(roughen(b, 400 + i, 18, 3, false), false));

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <ellipse cx="0" cy="6" rx="6" ry="2" fill="#3d3015" opacity=".18" />
      <line x1="0" y1="2" x2="0" y2="7" stroke="#5b4527" strokeWidth="1.4" />
      <path d="M0,-10 C6,-9 8,-3 6,2 C3,5 -3,5 -6,2 C-8,-3 -6,-9 0,-10Z" fill="#6f8b4a" stroke="#3f5527" strokeWidth="1.1" />
      <path d="M-2,-6 C0,-7 2,-6 3,-4" fill="none" stroke="#a9c07a" strokeWidth="1" opacity=".7" />
    </g>
  );
}

function Peak({ x, y, s = 1, dark }: { x: number; y: number; s?: number; dark?: boolean }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <path d="M-20,10 L-3,-18 L4,-8 L9,-14 L22,10 Z" fill={dark ? '#4a3f38' : '#d9c595'} stroke="#5b4527" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M-3,-18 L1,10 L22,10 L9,-14 L4,-8 Z" fill={dark ? '#2e2620' : '#b49b67'} opacity=".75" />
      {!dark && <path d="M-3,-18 L-8,-9 L-4,-10 L-1,-6 L2,-11 Z" fill="#fbf5e6" />}
    </g>
  );
}

export const WorldArt = memo(function WorldArt({ width, height }: { width: number; height: number }) {
  return (
    <g>
      <defs>
        <filter id="paper" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="3" result="n" />
          <feColorMatrix in="n" values="0 0 0 0 .32  0 0 0 0 .22  0 0 0 0 .08  0 0 0 .22 0" />
        </filter>
        <filter id="blotch" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".004" numOctaves="3" seed="9" result="n" />
          <feColorMatrix in="n" values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .1  0 0 0 .5 -.12" />
        </filter>
        <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
          <stop offset="65%" stopColor="#3b2a12" stopOpacity="0" />
          <stop offset="100%" stopColor="#3b2a12" stopOpacity=".55" />
        </radialGradient>
        <pattern id="waves" width="60" height="30" patternUnits="userSpaceOnUse">
          <path d="M5,18 q7,-7 14,0 q7,7 14,0" fill="none" stroke="#6c8580" strokeWidth="1" opacity=".45" />
        </pattern>
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="45" /></filter>
        <clipPath id="landClip"><path d={coastPath} /></clipPath>
      </defs>

      {/* Meer */}
      <rect width={width} height={height} fill="#a9bab1" />
      <rect width={width} height={height} fill="url(#waves)" />
      {/* Küstenschraffur (Wasserlinien) */}
      {[34, 22, 12].map((w, i) => <path key={w} d={coastPath} fill="none" stroke="#c9d3c6" strokeWidth={w} opacity={0.25 + i * 0.15} />)}
      {islandPaths.map((d, i) => [18, 9].map((w) => <path key={`${i}-${w}`} d={d} fill="none" stroke="#c9d3c6" strokeWidth={w} opacity=".4" />))}

      {/* Land */}
      <path d={coastPath} fill="#e8d6a8" />
      {islandPaths.map((d, i) => <path key={i} d={d} fill="#e8d6a8" stroke="#5b4527" strokeWidth="2.2" />)}
      <g clipPath="url(#landClip)">
        {/* Wüste Saphar */}
        <g filter="url(#soft)">
          <rect x="-100" y="900" width={width + 200} height={height - 800} fill="#e6c98a" opacity=".6" />
          {/* Kaltmark */}
          <rect x="-100" y="-100" width={width + 200} height="340" fill="#eef0e6" opacity=".5" />
          {/* Grenzlande */}
          <rect x="1200" y="260" width={width - 1100} height="620" fill="#c9c08c" opacity=".3" />
        </g>
      </g>
      <path d={coastPath} fill="none" stroke="#5b4527" strokeWidth="3" strokeLinejoin="round" />

      {/* Grenzen */}
      {borderPaths.map((d, i) => <path key={i} d={d} fill="none" stroke="#8c3b2a" strokeWidth="2.2" strokeDasharray="10 6 2 6" opacity=".55" clipPath="url(#landClip)" />)}

      {/* Flüsse und Seen */}
      {riverPaths.map((r, i) => <path key={i} d={r.d} fill="none" stroke="#6f8f95" strokeWidth={r.w} strokeLinecap="round" />)}
      {riverPaths.map((r, i) => <path key={`h${i}`} d={r.d} fill="none" stroke="#a9c3c4" strokeWidth={r.w * 0.35} strokeLinecap="round" opacity=".8" />)}
      <path d={lakePath} fill="#8fb0b2" stroke="#4f6e72" strokeWidth="2" />
      <path d={lakePath} fill="url(#waves)" />
      <path d={northLakePath} fill="#8fb0b2" stroke="#4f6e72" strokeWidth="1.8" />

      {/* Straßen */}
      {roadPaths.map((d, i) => <path key={i} d={d} fill="none" stroke="#8a6a3e" strokeWidth="2" strokeDasharray="1 6" strokeLinecap="round" opacity=".9" />)}

      {/* Hügel, Sumpf, Dünen */}
      {HILLS.map(([x, y], i) => <path key={i} d={`M${x - 12},${y + 4} q12,-14 24,0`} fill="none" stroke="#8a6a3e" strokeWidth="1.5" />)}
      {SWAMP.map(([x, y], i) => <g key={i} stroke="#55683a" strokeWidth="1.2"><line x1={x - 5} y1={y} x2={x + 5} y2={y} /><line x1={x - 2} y1={y} x2={x - 4} y2={y - 6} /><line x1={x + 1} y1={y} x2={x + 1} y2={y - 8} /><line x1={x + 3} y1={y} x2={x + 6} y2={y - 5} /></g>)}
      {DUNES.map(([x, y], i) => <path key={i} d={`M${x - 14},${y} q8,-7 16,-2 q6,3 12,0`} fill="none" stroke="#a5814a" strokeWidth="1.3" opacity=".8" />)}

      {/* Wälder und Berge */}
      {FORESTS.map(([x, y], i) => <Tree key={i} x={x} y={y} s={0.95 + ((i * 37) % 10) / 40} />)}
      {MOUNTAINS.map(([x, y], i) => <Peak key={i} x={x} y={y} s={0.9 + ((i * 53) % 10) / 25} />)}
      <Peak x={1255} y={250} s={1.8} dark />

      {/* Kompassrose */}
      <g transform="translate(1480,960)" opacity=".85">
        <circle r="62" fill="#f3e7c9" stroke="#5b4527" strokeWidth="2" />
        <circle r="50" fill="none" stroke="#a67a32" strokeWidth="1" />
        <path d="M0,-58 L9,-9 L58,0 L9,9 L0,58 L-9,9 L-58,0 L-9,-9Z" fill="#c99a45" stroke="#5b4527" strokeWidth="1.2" />
        <path d="M0,-58 L9,-9 L0,0Z M58,0 L9,9 L0,0Z M0,58 L-9,9 L0,0Z M-58,0 L-9,-9 L0,0Z" fill="#7d5a24" />
        <path d="M-30,-30 L4,-4 L-4,4Z M30,-30 L4,4 L-4,-4Z M30,30 L-4,4 L4,-4Z M-30,30 L4,-4 L-4,4Z" fill="#a67a32" opacity=".7" />
        <text y="-66" textAnchor="middle" fontFamily="Cinzel" fontWeight="700" fontSize="16" fill="#2e2214">N</text>
      </g>

      {/* Papierstruktur und Vignette */}
      <rect width={width} height={height} filter="url(#blotch)" style={{ mixBlendMode: 'multiply' }} />
      <rect width={width} height={height} filter="url(#paper)" />
      <rect width={width} height={height} fill="url(#vignette)" />
      <rect x="6" y="6" width={width - 12} height={height - 12} fill="none" stroke="#5b4527" strokeWidth="4" />
      <rect x="16" y="16" width={width - 32} height={height - 32} fill="none" stroke="#a67a32" strokeWidth="1.2" />
    </g>
  );
});

export function WorldLabels() {
  return (
    <g pointerEvents="none">
      {/* Beschriftung Meer */}
      <text x="95" y="330" transform="rotate(-78 95 330)" fontFamily="Cinzel" fontSize="30" letterSpacing="14" fill="#4f6e72" opacity=".75">WESTMEER</text>
      <text x="380" y="1060" fontFamily="Cinzel" fontSize="22" letterSpacing="10" fill="#4f6e72" opacity=".7">SÜDSEE</text>
      <text x="760" y="38" fontFamily="Cinzel" fontSize="20" letterSpacing="10" fill="#4f6e72" opacity=".7">EISMEER</text>

      {/* Kartusche */}
      <g transform="translate(40,40)">
        <rect x="0" y="0" width="230" height="74" rx="6" fill="#f3e7c9" stroke="#5b4527" strokeWidth="2" />
        <rect x="6" y="6" width="218" height="62" rx="3" fill="none" stroke="#a67a32" strokeWidth="1" />
        <text x="115" y="42" textAnchor="middle" fontFamily="Cinzel" fontWeight="700" fontSize="30" letterSpacing="6" fill="#2e2214">ELDORIA</text>
        <text x="115" y="60" textAnchor="middle" fontFamily="Crimson Pro" fontStyle="italic" fontSize="14" fill="#5b4527">Die bekannten Lande</text>
      </g>

    </g>
  );
}

export function ParchmentArt({ width, height }: { width: number; height: number }) {
  return (
    <g>
      <defs>
        <filter id="paper2" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="5" result="n" />
          <feColorMatrix in="n" values="0 0 0 0 .32  0 0 0 0 .22  0 0 0 0 .08  0 0 0 .2 0" />
        </filter>
        <radialGradient id="vignette2" cx="50%" cy="50%" r="72%">
          <stop offset="60%" stopColor="#3b2a12" stopOpacity="0" />
          <stop offset="100%" stopColor="#3b2a12" stopOpacity=".5" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill="#ecdcb4" />
      <rect width={width} height={height} filter="url(#paper2)" />
      <rect width={width} height={height} fill="url(#vignette2)" />
    </g>
  );
}

export function GridArt({ width, height, cell = 40 }: { width: number; height: number; cell?: number }) {
  return (
    <g>
      <defs>
        <pattern id="gridpat" width={cell} height={cell} patternUnits="userSpaceOnUse">
          <path d={`M${cell},0 L0,0 0,${cell}`} fill="none" stroke="#3a3128" strokeWidth="1" />
        </pattern>
        <filter id="stone" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="4" seed="2" result="n" />
          <feColorMatrix in="n" values="0 0 0 0 .1  0 0 0 0 .09  0 0 0 0 .07  0 0 0 .5 0" />
        </filter>
      </defs>
      <rect width={width} height={height} fill="#1a1612" />
      <rect width={width} height={height} filter="url(#stone)" />
      <rect width={width} height={height} fill="url(#gridpat)" />
    </g>
  );
}
