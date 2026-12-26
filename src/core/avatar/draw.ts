// Gemeinsame Zeichenhilfen der Figur: Farben, Formen, Licht.
export const OUT = '#33251a';
export const STEEL = '#a4a9a6';
export const STEEL_D = '#6c716f';
export const STEEL_L = '#d8dbd6';
export const GOLD = '#ad8743';
export const WOOD = '#6f4c2e';
export const LEATHER = '#5f4430';

export type Pt = { x: number; y: number };
export const pt = (x: number, y: number): Pt => ({ x, y });
export const f = (n: number) => (Math.round(n * 10) / 10).toString();

export interface Anchors {
  cx: number; hc: number; shoulderY: number; sw: number; waistY: number; ww: number; hipY: number; hw: number; footY: number; head: number;
  shL: Pt; shR: Pt; elL: Pt; elR: Pt; haL: Pt; haR: Pt; hipL: Pt; hipR: Pt; knL: Pt; knR: Pt; anL: Pt; anR: Pt; torsoLen: number;
}

// ---------- Zeichenhilfen ----------

let clipCounter = 0;
export const resetClips = () => { clipCounter = 0; };
export const nextClip = () => `c${++clipCounter}`;

export function limb(a: Pt, b: Pt, w1: number, w2: number): string {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const r1 = w1 / 2, r2 = w2 / 2;
  return `<path d="M${f(a.x + nx * r1)},${f(a.y + ny * r1)} L${f(b.x + nx * r2)},${f(b.y + ny * r2)} A${f(r2)},${f(r2)} 0 0 0 ${f(b.x - nx * r2)},${f(b.y - ny * r2)} L${f(a.x - nx * r1)},${f(a.y - ny * r1)} A${f(r1)},${f(r1)} 0 0 0 ${f(a.x + nx * r1)},${f(a.y + ny * r1)}Z"/>`;
}

/** Ebene: Kontur in dunklem Eigenton, Füllung, Licht von links oben mit weichem Schlagschatten. */
export function layer(shapes: string[], fill: string, ow = 3.6, shaded = true): string {
  const s = shapes.join('');
  if (!s) return '';
  const line = mix(fill, '#1c120a', 0.74);
  const base = `<g fill="${line}" stroke="${line}" stroke-width="${f(ow * 0.5)}" stroke-linejoin="round">${s}</g><g fill="${fill}">${s}</g>`;
  if (!shaded) return base;
  const id = nextClip();
  return `<g filter="url(#form)">${base}</g><clipPath id="${id}">${s}</clipPath><g clip-path="url(#${id})"><rect x="-40" y="-60" width="280" height="460" fill="url(#vol)"/><rect x="-40" y="-60" width="280" height="460" fill="url(#volv)"/><rect x="-40" y="-60" width="280" height="460" fill="url(#hatch)" mask="url(#hm)"/></g>`;
}

/** Zeichnet Inhalt nur innerhalb der Form. */
export function inside(shape: string, content: string): string {
  const id = nextClip();
  return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${content}</g>`;
}

export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => { const n = parseInt(h.replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const A = p(a), B = p(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + 255 * amt)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')}`;
}

