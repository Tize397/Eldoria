// Modulare Ganzkörperfigur aus SVG-Ebenen (Stil: leicht stilisierte Fantasy-Buchillustration).
// Eingabe: Grundaussehen (Look) + aus dem Inventar abgeleitete Ausrüstung (GearVisuals).
// Jede Ausrüstung ist eine eigene Ebene; beim Wechsel wird nur der Text dieser Ebene neu erzeugt.
import type { GearPiece, GearVisuals } from '../equipment';

export type Build = 'mensch' | 'elf' | 'zwerg' | 'halbling' | 'ork';

export interface Look {
  build: Build;
  skin: string;
  hair: 'kurz' | 'lang' | 'zopf' | 'glatze' | 'irokese' | 'wild' | 'dutt' | 'locken';
  hairColor: string;
  beard: 'keiner' | 'stoppeln' | 'kinnbart' | 'vollbart' | 'zwergenbart' | 'schnurrbart';
  eyes: string;
  ears: 'mensch' | 'spitz';
  horns: 'keine' | 'widder' | 'spitz';
  expression: 'neutral' | 'laecheln' | 'grimmig';
  scar: boolean;
  warpaint: boolean;
  shirt: 'keins' | 'tunika' | 'hemd';
  shirtColor: string;
  pants: 'hose' | 'rock';
  pantsColor: string;
  boots: 'stiefel' | 'sandalen' | 'barfuss';
  bootsColor: string;
  showMagic: boolean;
}

export interface AvatarState { down?: boolean; invisible?: boolean; poisoned?: boolean }
export type Crop = 'full' | 'bust' | 'head';

const OUT = '#33251a';
const STEEL = '#a4a9a6';
const STEEL_D = '#6c716f';
const STEEL_L = '#d8dbd6';
const GOLD = '#ad8743';
const WOOD = '#6f4c2e';
const LEATHER = '#5f4430';

type Pt = { x: number; y: number };
const pt = (x: number, y: number): Pt => ({ x, y });
const f = (n: number) => (Math.round(n * 10) / 10).toString();

// ---------- Zeichenhilfen ----------

let clipCounter = 0;

function limb(a: Pt, b: Pt, w1: number, w2: number): string {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const r1 = w1 / 2, r2 = w2 / 2;
  return `<path d="M${f(a.x + nx * r1)},${f(a.y + ny * r1)} L${f(b.x + nx * r2)},${f(b.y + ny * r2)} A${f(r2)},${f(r2)} 0 0 0 ${f(b.x - nx * r2)},${f(b.y - ny * r2)} L${f(a.x - nx * r1)},${f(a.y - ny * r1)} A${f(r1)},${f(r1)} 0 0 0 ${f(a.x + nx * r1)},${f(a.y + ny * r1)}Z"/>`;
}

/** Ebene: gemeinsame Kontur, Füllung und weiche Volumenschattierung (Licht von links oben). */
function layer(shapes: string[], fill: string, ow = 3.6, shaded = true): string {
  const s = shapes.join('');
  if (!s) return '';
  let out = `<g fill="${OUT}" stroke="${OUT}" stroke-width="${f(ow * 0.66)}" stroke-linejoin="round">${s}</g><g fill="${fill}">${s}</g>`;
  if (shaded) {
    const id = `c${++clipCounter}`;
    out += `<clipPath id="${id}">${s}</clipPath><g clip-path="url(#${id})"><rect x="-40" y="-60" width="280" height="460" fill="url(#vol)"/><rect x="-40" y="-60" width="280" height="460" fill="url(#volv)"/></g>`;
  }
  return out;
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + 255 * amt)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')}`;
}

// ---------- Proportionen ----------

interface Anchors {
  cx: number; hc: number; shoulderY: number; sw: number; waistY: number; ww: number; hipY: number; hw: number; footY: number; head: number;
  shL: Pt; shR: Pt; elL: Pt; elR: Pt; haL: Pt; haR: Pt; hipL: Pt; hipR: Pt; knL: Pt; knR: Pt; anL: Pt; anR: Pt; torsoLen: number;
}

const BUILDS: Record<Build, { sw: number; ww: number; hw: number; torso: number; leg: number; head: number }> = {
  mensch: { sw: 35, ww: 23, hw: 27, torso: 100, leg: 150, head: 1 },
  elf: { sw: 31, ww: 20, hw: 24, torso: 102, leg: 160, head: 0.95 },
  zwerg: { sw: 42, ww: 33, hw: 32, torso: 94, leg: 96, head: 1.12 },
  halbling: { sw: 27, ww: 21, hw: 22, torso: 78, leg: 94, head: 1.04 },
  ork: { sw: 43, ww: 30, hw: 31, torso: 108, leg: 148, head: 1.02 },
};

/** Kopfgröße relativ zum Körper (kleiner = erwachsenere, realistischere Proportionen). */
const HEAD_K = 0.78;

function anchors(build: Build): Anchors {
  const b = BUILDS[build];
  const cx = 100, footY = 344;
  const hipY = footY - b.leg;
  const shoulderY = hipY - b.torso;
  const hc = shoulderY - 36 * b.head * HEAD_K;
  const waistY = shoulderY + b.torso * 0.78;
  const lx = b.hw * 0.48;
  return {
    cx, hc, shoulderY, sw: b.sw, waistY, ww: b.ww, hipY, hw: b.hw, footY, torsoLen: b.torso, head: b.head,
    shL: pt(cx - b.sw + 6, shoulderY + 7), shR: pt(cx + b.sw - 6, shoulderY + 7),
    elL: pt(cx - b.sw - 6, shoulderY + b.torso * 0.52), elR: pt(cx + b.sw + 6, shoulderY + b.torso * 0.52),
    haL: pt(cx - b.sw - 10, shoulderY + b.torso * 1.02), haR: pt(cx + b.sw + 10, shoulderY + b.torso * 1.02),
    hipL: pt(cx - lx, hipY + 4), hipR: pt(cx + lx, hipY + 4),
    knL: pt(cx - lx - 1, hipY + b.leg * 0.5), knR: pt(cx + lx + 1, hipY + b.leg * 0.5),
    anL: pt(cx - lx - 2, footY - 9), anR: pt(cx + lx + 2, footY - 9),
  };
}

function torsoPath(A: Anchors, e = 0, bottom?: number, flare = 0): string {
  const { cx, shoulderY: s, sw, waistY, ww, hipY, hw } = A;
  const bot = bottom ?? hipY + 8;
  return `<path d="M${cx - sw - e},${s + 5} Q${cx - sw - e - 1},${s + (waistY - s) * 0.45} ${cx - ww - e},${waistY} L${cx - hw - e - flare},${bot} Q${cx},${bot + flare * 0.5} ${cx + hw + e + flare},${bot} L${cx + ww + e},${waistY} Q${cx + sw + e + 1},${s + (waistY - s) * 0.45} ${cx + sw + e},${s + 5} Q${cx + sw - 6},${s - 7 - e} ${cx + 10},${s - 9 - e} L${cx - 10},${s - 9 - e} Q${cx - sw + 6},${s - 7 - e} ${cx - sw - e},${s + 5}Z"/>`;
}

function headPath(A: Anchors): string {
  const { cx, hc, head: sc } = A;
  const w = 19 * sc, h = 24 * sc;
  return `<path d="M${cx - w},${hc - 2} C${cx - w},${hc - h - 6} ${cx + w},${hc - h - 6} ${cx + w},${hc - 2} C${cx + w},${hc + h * 0.62} ${cx + w * 0.45},${hc + h} ${cx},${hc + h} C${cx - w * 0.45},${hc + h} ${cx - w},${hc + h * 0.62} ${cx - w},${hc - 2}Z"/>`;
}

/** Kopf-Koordinaten: Kopfteile werden in Originalgröße gezeichnet und als Gruppe verkleinert. */
function headAnchors(A: Anchors): Anchors {
  return { ...A, shoulderY: A.hc + (A.shoulderY - A.hc) / HEAD_K };
}
function headGroup(A: Anchors, content: string): string {
  if (!content) return '';
  return `<g transform="translate(${f(A.cx)} ${f(A.hc)}) scale(${HEAD_K}) translate(${f(-A.cx)} ${f(-A.hc)})">${content}</g>`;
}

const lerp = (a: Pt, b: Pt, t: number) => pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);

// ---------- Effekte (Beschädigung, Magie) ----------

interface FxCtx { defs: Map<string, string>; showMagic: boolean }

function glowFilter(ctx: FxCtx, color: string) {
  const id = `glow${color.replace('#', '')}`;
  if (!ctx.defs.has(id)) ctx.defs.set(id, `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="m"/><feGaussianBlur in="m" stdDeviation="3.2" result="b"/><feFlood flood-color="${color}" flood-opacity=".85"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`);
  return id;
}

/** Hüllt eine Ausrüstungsebene ein: beschädigt → abgenutzt/verfärbt + Spuren, magisch → Leuchten. */
function fx(ctx: FxCtx, piece: GearPiece | undefined, content: string, marks = ''): string {
  if (!content || !piece) return content;
  let out = content;
  if (piece.damaged) out = `<g filter="url(#worn)">${out}</g>${marks}`;
  if (piece.magic && ctx.showMagic) out = `<g filter="url(#${glowFilter(ctx, piece.magic)})">${out}</g>`;
  return `<g data-gear="${piece.visual}">${out}</g>`;
}

function sparkles(x: number, y: number, color: string, r = 18): string {
  return [0, 1, 2].map((i) => {
    const a = i * 2.1 + 0.6;
    const sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r;
    return `<path d="M${f(sx)},${f(sy - 3.5)} L${f(sx + 1)},${f(sy - 1)} L${f(sx + 3.5)},${f(sy)} L${f(sx + 1)},${f(sy + 1)} L${f(sx)},${f(sy + 3.5)} L${f(sx - 1)},${f(sy + 1)} L${f(sx - 3.5)},${f(sy)} L${f(sx - 1)},${f(sy - 1)}Z" fill="${color}" opacity=".9"/>`;
  }).join('');
}

const scratch = (pts: number[][]) => `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#2b1e14" stroke-width="1.3" stroke-linecap="round" opacity=".75"/>`;

// ---------- Ebenen ----------

function cloakBack(G: GearVisuals, A: Anchors): string {
  const p = G.cloak;
  if (!p) return '';
  const col = p.color ?? (p.visual === 'kapuzenumhang' ? '#39403a' : '#34506b');
  const { cx, shoulderY: s, sw, footY } = A;
  const bottom = footY - 16;
  const d = `<path d="M${cx - sw - 1},${s + 2} C${cx - sw - 14},${s + 80} ${cx - sw - 24},${bottom - 40} ${cx - sw - 26},${bottom} Q${cx - sw / 2},${bottom + 10} ${cx},${bottom - 2} Q${cx + sw / 2},${bottom + 10} ${cx + sw + 26},${bottom} C${cx + sw + 24},${bottom - 40} ${cx + sw + 14},${s + 80} ${cx + sw + 1},${s + 2} Q${cx},${s - 14} ${cx - sw - 1},${s + 2}Z"/>`;
  const folds = [-1, 1].map((d) => [8, 16, 22].map((o, i) => `<path d="M${cx + d * (sw + o * 0.4)},${s + 40 + i * 18} Q${cx + d * (sw + o)},${bottom - 70} ${cx + d * (sw + o + 2)},${bottom - 4 - (i % 2) * 6}"/>`).join('')).join('');
  return layer([d], shade(col, -0.12)) + `<g stroke="${shade(col, -0.34)}" stroke-width="1.3" fill="none" stroke-linecap="round" opacity=".75">${folds}</g><g stroke="${shade(col, 0.1)}" stroke-width="1" fill="none" opacity=".5"><path d="M${cx - sw - 6},${s + 30} Q${cx - sw - 11},${bottom - 90} ${cx - sw - 12},${bottom - 30}"/><path d="M${cx + sw + 12},${s + 50} Q${cx + sw + 18},${bottom - 90} ${cx + sw + 20},${bottom - 30}"/></g>`;
}

function cloakMarks(A: Anchors): string {
  const { cx, sw, footY } = A;
  const b = footY - 16;
  return `<g fill="#1a120b" opacity=".85"><path d="M${cx - sw - 18},${b - 2} l5,-12 l5,10z"/><path d="M${cx + sw + 4},${b + 2} l6,-14 l6,12z"/><ellipse cx="${cx - sw - 8}" cy="${b - 40}" rx="3" ry="5"/></g>`;
}

function backBehind(G: GearVisuals, A: Anchors): string {
  const { cx, shoulderY: s, sw } = A;
  let o = '';
  G.back.forEach((p) => {
    if (p.visual === 'koecher') {
      const q = `<path d="M${cx + sw - 6},${s - 18} L${cx + sw + 8},${s - 12} L${cx - 4},${s + 70} L${cx - 16},${s + 64}Z"/>`;
      const fe = [0, 6, 12].map((k) => `<path d="M${cx + sw - 4 + k * 0.6},${s - 18 - k * 0.3} l2,-14" stroke="${OUT}" stroke-width="2"/><path d="M${cx + sw - 2 + k * 0.6},${s - 32 - k * 0.3} l-3,-5 l7,0z" fill="#e3dccb" stroke="${OUT}" stroke-width="1.1"/>`).join('');
      o += fe + layer([q], p.color ?? LEATHER);
    }
    if (p.visual === 'rucksack') o += layer([`<rect x="${cx - sw - 6}" y="${s + 4}" width="12" height="54" rx="5"/>`, `<rect x="${cx + sw - 6}" y="${s + 4}" width="12" height="54" rx="5"/>`, `<rect x="${cx - sw + 4}" y="${s - 12}" width="${(sw - 4) * 2}" height="18" rx="8"/>`], p.color ?? '#7f6440');
  });
  return o;
}

function backFront(G: GearVisuals, A: Anchors): string {
  if (!G.back.some((p) => p.visual === 'rucksack' || p.visual === 'koecher')) return '';
  const { cx, shoulderY: s, sw } = A;
  const straps: string[] = [];
  if (G.back.some((p) => p.visual === 'rucksack')) straps.push(limb(pt(cx - sw + 9, s - 4), pt(cx - sw + 12, s + 34), 4.2, 4.2), limb(pt(cx + sw - 9, s - 4), pt(cx + sw - 12, s + 34), 4.2, 4.2));
  else straps.push(limb(pt(cx + sw - 10, s - 4), pt(cx - A.ww + 2, A.waistY), 4.6, 4.6));
  return layer(straps, '#6a4a2e', 2.2, false);
}

function hairBack(L: Look, A: Anchors): string {
  const { cx, hc, shoulderY: s } = A;
  const c = shade(L.hairColor, -0.08);
  if (L.hair === 'lang') return layer([`<path d="M${cx - 23},${hc - 8} C${cx - 30},${hc + 30} ${cx - 30},${s + 30} ${cx - 22},${s + 46} L${cx + 22},${s + 46} C${cx + 30},${s + 30} ${cx + 30},${hc + 30} ${cx + 23},${hc - 8}Z"/>`], c);
  if (L.hair === 'zopf') return layer([limb(pt(cx + 14, hc + 6), pt(cx + 22, s + 40), 12, 8), `<circle cx="${cx + 22}" cy="${s + 44}" r="5"/>`], c);
  if (L.hair === 'locken' || L.hair === 'wild') return layer([`<path d="M${cx - 26},${hc - 6} Q${cx - 34},${hc + 18} ${cx - 24},${hc + 26} L${cx + 24},${hc + 26} Q${cx + 34},${hc + 18} ${cx + 26},${hc - 6}Z"/>`], c);
  return '';
}

function legs(L: Look, A: Anchors): string {
  let out = layer([limb(A.hipL, A.knL, 20, 16), limb(A.knL, A.anL, 16, 12), limb(A.hipR, A.knR, 20, 16), limb(A.knR, A.anR, 16, 12)], L.skin);
  if (L.pants === 'hose') {
    out += layer([limb(A.hipL, A.knL, 23, 19), limb(A.knL, A.anL, 19, 15), limb(A.hipR, A.knR, 23, 19), limb(A.knR, A.anR, 19, 15)], L.pantsColor);
    // Falten an Knie und Hüfte, Seitennaht
    const fc = shade(L.pantsColor, -0.22);
    out += `<g stroke="${fc}" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".85">`
      + [[A.knL, -1], [A.knR, 1]].map(([k, d]) => { const K = k as Pt, D = d as number; return `<path d="M${f(K.x - 6)},${f(K.y - 4)} q6,3 12,0"/><path d="M${f(K.x - 5)},${f(K.y + 3)} q5,2 9,-1"/><path d="M${f(K.x + 7 * D)},${f(K.y - 30)} L${f(K.x + 6.5 * D)},${f(K.y + 30)}" opacity=".5"/>`; }).join('')
      + `<path d="M${f(A.cx - 3)},${f(A.hipY + 6)} q3,8 0,16" /></g>`;
  }
  const foot = (an: Pt, dir: number) => `<path d="M${an.x - 8 * dir},${an.y - 4} Q${an.x - 9 * dir},${an.y + 10} ${an.x - 6 * dir},${an.y + 11} L${an.x + 14 * dir},${an.y + 11} Q${an.x + 15 * dir},${an.y + 3} ${an.x + 4 * dir},${an.y - 2}Z"/>`;
  if (L.boots === 'stiefel') {
    const topL = lerp(A.anL, A.knL, 0.6), topR = lerp(A.anR, A.knR, 0.6);
    out += layer([limb(topL, A.anL, 21, 17), limb(topR, A.anR, 21, 17), foot(A.anL, -1), foot(A.anR, 1)], L.bootsColor);
    // Stulpe, Sohle, Knautschfalten
    const bc = shade(L.bootsColor, -0.25);
    out += layer([`<path d="M${f(topL.x - 12)},${f(topL.y - 2)} L${f(topL.x + 12)},${f(topL.y - 2)} L${f(topL.x + 11)},${f(topL.y + 8)} L${f(topL.x - 11)},${f(topL.y + 8)}Z"/>`, `<path d="M${f(topR.x - 12)},${f(topR.y - 2)} L${f(topR.x + 12)},${f(topR.y - 2)} L${f(topR.x + 11)},${f(topR.y + 8)} L${f(topR.x - 11)},${f(topR.y + 8)}Z"/>`], shade(L.bootsColor, 0.08), 2.4);
    out += `<g stroke="${bc}" stroke-width="1.1" fill="none" stroke-linecap="round">`
      + [A.anL, A.anR].map((an) => `<path d="M${f(an.x - 6)},${f(an.y - 14)} q5,2 11,0"/><path d="M${f(an.x - 5)},${f(an.y - 7)} q4,2 9,0"/>`).join('')
      + `<path d="M${f(A.anL.x - 16)},${f(A.anL.y + 9)} L${f(A.anL.x + 7)},${f(A.anL.y + 9)}"/><path d="M${f(A.anR.x - 7)},${f(A.anR.y + 9)} L${f(A.anR.x + 16)},${f(A.anR.y + 9)}"/></g>`;
  } else if (L.boots === 'sandalen') {
    out += layer([foot(A.anL, -1), foot(A.anR, 1)], L.skin) + `<g stroke="${L.bootsColor}" stroke-width="2.4" fill="none"><path d="M${A.anL.x - 8},${A.anL.y + 2} l16,4"/><path d="M${A.anR.x + 8},${A.anR.y + 2} l-16,4"/><path d="M${A.anL.x - 6},${A.anL.y + 10} l18,0"/><path d="M${A.anR.x + 6},${A.anR.y + 10} l-18,0"/></g>`;
  } else out += layer([foot(A.anL, -1), foot(A.anR, 1)], L.skin);
  return out;
}

function torso(L: Look, A: Anchors): string {
  const { cx, shoulderY: s, hipY } = A;
  let out = layer([`<rect x="${cx - 6.5}" y="${A.hc + 10}" width="13" height="${s - A.hc - 6}" rx="4"/>`, torsoPath(A)], L.skin);
  if (L.pants === 'rock') out += layer([`<path d="M${cx - A.hw - 2},${hipY - 4} L${cx - A.hw - 14},${hipY + 62} Q${cx},${hipY + 70} ${cx + A.hw + 14},${hipY + 62} L${cx + A.hw + 2},${hipY - 4}Z"/>`], L.pantsColor);
  if (L.shirt !== 'keins') {
    const bottom = L.shirt === 'tunika' ? hipY + 34 : hipY + 8;
    out += layer([torsoPath(A, 1.5, bottom, L.shirt === 'tunika' ? 8 : 0)], L.shirtColor);
    out += `<path d="M${cx - 8},${s - 8} L${cx},${s + 12} L${cx + 8},${s - 8}" fill="${shade(L.skin, -0.06)}" stroke="${OUT}" stroke-width="1.3"/>`
      + `<g stroke="${shade(L.shirtColor, -0.35)}" stroke-width="1" fill="none"><path d="M${cx - 4},${s} L${cx + 3},${s + 4} M${cx + 4},${s} L${cx - 3},${s + 4} M${cx - 2.5},${s + 6} L${cx + 2},${s + 9}"/></g>`
      + `<g stroke="${shade(L.shirtColor, -0.22)}" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".8"><path d="M${cx - A.ww + 3},${A.waistY - 26} q4,12 1,24"/><path d="M${cx + A.ww - 3},${A.waistY - 26} q-4,12 -1,24"/><path d="M${cx - 12},${A.waistY - 6} q6,4 10,2"/></g>`;
    if (L.shirt === 'tunika') out += `<path d="M${cx - A.hw - 6},${bottom - 6} Q${cx},${bottom - 2} ${cx + A.hw + 6},${bottom - 6}" fill="none" stroke="${shade(L.shirtColor, -0.25)}" stroke-width="2"/>`;
  }
  return out;
}

function armorTorso(p: GearPiece | undefined, A: Anchors, defs: Map<string, string>): string {
  if (!p) return '';
  const { cx, shoulderY: s, hipY, waistY } = A;
  switch (p.visual) {
    case 'robe': {
      const col = p.color ?? '#3d4770';
      const d = `<path d="M${cx - A.sw - 2},${s + 4} Q${cx - A.sw - 4},${waistY - 20} ${cx - A.ww - 3},${waistY} L${cx - A.hw - 22},${A.footY - 8} Q${cx},${A.footY + 2} ${cx + A.hw + 22},${A.footY - 8} L${cx + A.ww + 3},${waistY} Q${cx + A.sw + 4},${waistY - 20} ${cx + A.sw + 2},${s + 4} Q${cx + A.sw - 6},${s - 9} ${cx + 10},${s - 11} L${cx - 10},${s - 11} Q${cx - A.sw + 6},${s - 9} ${cx - A.sw - 2},${s + 4}Z"/>`;
      return layer([d], col) + `<path d="M${cx},${s - 4} L${cx},${A.footY - 6}" stroke="${shade(col, -0.25)}" stroke-width="2"/><path d="M${cx - 10},${s - 10} Q${cx},${s + 26} ${cx + 10},${s - 10}" fill="none" stroke="${GOLD}" stroke-width="2.6"/><path d="M${cx - A.hw - 20},${A.footY - 14} Q${cx},${A.footY - 4} ${cx + A.hw + 20},${A.footY - 14}" fill="none" stroke="${GOLD}" stroke-width="2.2"/>`;
    }
    case 'gambeson': {
      const col = p.color ?? '#a89474';
      const shape = torsoPath(A, 3, hipY + 26, 4);
      const id = 'quilt';
      defs.set(id, `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 L0,10" stroke="${shade(col, -0.3)}" stroke-width="1"/></pattern>`);
      return layer([shape], col) + `<g fill="url(#${id})" opacity=".6">${shape}</g>`;
    }
    case 'leder':
    case 'beschlagen': {
      const col = p.color ?? (p.visual === 'leder' ? '#6e4a2c' : '#4a3628');
      let o = layer([torsoPath(A, 3, hipY + 14, 2)], col);
      o += `<g stroke="${shade(col, 0.22)}" stroke-width="1.3" stroke-dasharray="3 3" fill="none"><path d="M${cx - A.ww + 2},${s + 12} L${cx - A.ww + 2},${hipY + 6}"/><path d="M${cx + A.ww - 2},${s + 12} L${cx + A.ww - 2},${hipY + 6}"/><path d="M${cx - A.sw + 6},${s + 22} Q${cx},${s + 34} ${cx + A.sw - 6},${s + 22}"/></g>`;
      if (p.visual === 'beschlagen') o += Array.from({ length: 12 }, (_, i) => `<circle cx="${cx - 16 + (i % 4) * 10.7}" cy="${s + 40 + Math.floor(i / 4) * 16}" r="2.1" fill="${STEEL}" stroke="${OUT}" stroke-width=".8"/>`).join('');
      o += layer([`<ellipse cx="${cx - A.sw + 2}" cy="${s + 6}" rx="12" ry="9"/>`, `<ellipse cx="${cx + A.sw - 2}" cy="${s + 6}" rx="12" ry="9"/>`], shade(col, -0.1));
      return o;
    }
    case 'kette':
    case 'kettenpanzer':
    case 'schuppen': {
      const scale = p.visual === 'schuppen';
      const col = scale ? p.color ?? '#8c8a6e' : STEEL;
      const id = scale ? 'pscale' : 'pchain';
      defs.set(id, scale
        ? `<pattern id="${id}" width="8" height="7" patternUnits="userSpaceOnUse"><path d="M0,0 Q4,8 8,0 M-4,3.5 Q0,11.5 4,3.5 M4,3.5 Q8,11.5 12,3.5" fill="none" stroke="${shade(col, -0.32)}" stroke-width="1.1"/></pattern>`
        : `<pattern id="${id}" width="4.4" height="3.6" patternUnits="userSpaceOnUse"><path d="M0,1.8 a2.2,1.8 0 0 0 4.4,0" fill="none" stroke="${STEEL_D}" stroke-width=".75"/><path d="M-2.2,3.6 a2.2,1.8 0 0 0 4.4,0 M2.2,3.6 a2.2,1.8 0 0 0 4.4,0" fill="none" stroke="${STEEL_D}" stroke-width=".55" opacity=".6"/></pattern>`);
      const long = p.visual === 'kettenpanzer';
      const shapes = [torsoPath(A, 3, long ? hipY + (A.knL.y - hipY) * 0.85 : hipY + 30, long ? 10 : 6)];
      return layer(shapes, col) + `<g fill="url(#${id})">${shapes.join('')}</g>`;
    }
    case 'brustplatte':
    case 'platte': {
      let o = layer([torsoPath(A, 3, p.visual === 'platte' ? hipY + 6 : waistY + 10, 0)], STEEL);
      o += `<path d="M${cx},${s - 6} L${cx},${waistY + 4}" stroke="${STEEL_L}" stroke-width="2.6"/><path d="M${cx - A.ww - 3},${waistY + 2} Q${cx},${waistY + 12} ${cx + A.ww + 3},${waistY + 2}" fill="none" stroke="${STEEL_D}" stroke-width="1.8"/>`;
      if (p.visual === 'platte') {
        o += layer([`<path d="M${cx - A.hw - 4},${hipY + 2} L${cx - A.hw - 7},${hipY + 30} L${cx - 3},${hipY + 34} L${cx - 3},${hipY + 4}Z"/>`, `<path d="M${cx + A.hw + 4},${hipY + 2} L${cx + A.hw + 7},${hipY + 30} L${cx + 3},${hipY + 34} L${cx + 3},${hipY + 4}Z"/>`], STEEL_D);
        o += layer([limb(A.knL, pt(A.anL.x, A.anL.y - 6), 22, 18), limb(A.knR, pt(A.anR.x, A.anR.y - 6), 22, 18)], STEEL);
        o += layer([`<circle cx="${A.knL.x}" cy="${A.knL.y}" r="9"/>`, `<circle cx="${A.knR.x}" cy="${A.knR.y}" r="9"/>`], STEEL_D);
      }
      return o;
    }
    default:
      return '';
  }
}

function armorMarks(A: Anchors): string {
  const { cx, shoulderY: s } = A;
  return scratch([[cx - 18, s + 20], [cx - 10, s + 30], [cx - 14, s + 34], [cx - 4, s + 46]]) + scratch([[cx + 6, s + 52], [cx + 18, s + 44], [cx + 14, s + 58]]) + `<ellipse cx="${cx + 12}" cy="${s + 24}" rx="4" ry="3" fill="#1a120b" opacity=".55"/>`;
}

function armorSleeves(p: GearPiece | undefined, A: Anchors, which: 'L' | 'R'): string {
  if (!p) return '';
  const sh = which === 'L' ? A.shL : A.shR, el = which === 'L' ? A.elL : A.elR, ha = which === 'L' ? A.haL : A.haR;
  const fore = lerp(ha, el, 0.2);
  switch (p.visual) {
    case 'robe': {
      const d = which === 'L' ? -1 : 1;
      return layer([`<path d="M${sh.x - 9 * d},${sh.y - 8} L${sh.x + 9 * d},${sh.y - 4} L${ha.x + 14 * d},${ha.y - 12} L${ha.x - 14 * d},${ha.y - 4}Z"/>`], p.color ?? '#3d4770') + `<path d="M${ha.x + 14 * d},${ha.y - 12} L${ha.x - 14 * d},${ha.y - 4}" stroke="${GOLD}" stroke-width="2.2"/>`;
    }
    case 'gambeson':
      return layer([limb(sh, el, 22, 20), limb(el, fore, 20, 18)], p.color ?? '#a89474');
    case 'kette':
    case 'schuppen':
    case 'kettenpanzer': {
      const col = p.visual === 'schuppen' ? p.color ?? '#8c8a6e' : STEEL;
      const id = p.visual === 'schuppen' ? 'pscale' : 'pchain';
      const shapes = p.visual === 'kettenpanzer' ? [limb(sh, el, 22, 20), limb(el, fore, 20, 18)] : [limb(sh, el, 22, 20)];
      return layer(shapes, col) + `<g fill="url(#${id})">${shapes.join('')}</g>`;
    }
    case 'platte': {
      const dx = which === 'L' ? -3 : 3;
      return layer([limb(sh, el, 19, 17), limb(el, fore, 16.5, 15)], STEEL) + layer([`<ellipse cx="${sh.x + dx}" cy="${sh.y - 2}" rx="15" ry="12"/>`, `<circle cx="${el.x}" cy="${el.y}" r="7"/>`], STEEL_D)
        + `<g fill="none" stroke="${OUT}" stroke-width="1" opacity=".7"><path d="M${sh.x + dx - 14},${sh.y + 3} Q${sh.x + dx},${sh.y - 4} ${sh.x + dx + 14},${sh.y + 3}"/><path d="M${sh.x + dx - 13},${sh.y + 7} Q${sh.x + dx},${sh.y + 1} ${sh.x + dx + 13},${sh.y + 7}"/></g>`
        + `<path d="M${sh.x + dx - 10},${sh.y - 6} Q${sh.x + dx},${sh.y - 13} ${sh.x + dx + 10},${sh.y - 6}" fill="none" stroke="${STEEL_L}" stroke-width="1.6"/>`
        + `<g fill="${STEEL_L}" stroke="${OUT}" stroke-width=".5"><circle cx="${sh.x + dx - 9}" cy="${sh.y + 1}" r="1.2"/><circle cx="${sh.x + dx + 9}" cy="${sh.y + 1}" r="1.2"/></g>`;
    }
    case 'brustplatte':
      return layer([`<ellipse cx="${sh.x + (which === 'L' ? -2 : 2)}" cy="${sh.y - 2}" rx="13" ry="10"/>`], STEEL_D);
    case 'leder':
    case 'beschlagen':
      return layer([limb(el, lerp(ha, el, 0.25), 18, 16)], p.color ?? (p.visual === 'leder' ? '#6e4a2c' : '#4a3628'));
    default:
      return '';
  }
}

function arm(L: Look, A: Anchors, which: 'L' | 'R'): string {
  const sh = which === 'L' ? A.shL : A.shR, el = which === 'L' ? A.elL : A.elR, ha = which === 'L' ? A.haL : A.haR;
  let o = layer([limb(sh, el, 15, 13), limb(el, ha, 13, 10.5)], L.skin);
  const long = L.shirt === 'hemd' || L.shirt === 'tunika';
  if (L.shirt !== 'keins') {
    o += layer(long ? [limb(sh, el, 18, 16), limb(el, lerp(ha, el, 0.2), 16.5, 15)] : [limb(sh, el, 18, 16)], L.shirtColor);
    o += `<path d="M${f(el.x - 6)},${f(el.y - 2)} q6,4 12,0" fill="none" stroke="${shade(L.shirtColor, -0.25)}" stroke-width="1.1" opacity=".8"/>`;
  }
  return o;
}

function handLayer(L: Look, G: GearVisuals, A: Anchors, which: 'L' | 'R'): string {
  const ha = which === 'L' ? A.haL : A.haR;
  const plate = G.armor?.visual === 'platte';
  const col = plate ? STEEL : G.hands ? G.hands.color ?? LEATHER : L.skin;
  let o = layer([`<ellipse cx="${ha.x}" cy="${ha.y + 2}" rx="6.6" ry="7.6"/>`], col);
  if (G.hands && !plate) o += layer([`<rect x="${ha.x - 8}" y="${ha.y - 9}" width="16" height="6" rx="2"/>`], shade(G.hands.color ?? LEATHER, -0.1), 2.4, false);
  const ringIdx = which === 'L' ? 0 : 1;
  const ring = G.rings[ringIdx];
  if (ring) o += `<circle cx="${ha.x + (which === 'L' ? 4 : -4)}" cy="${ha.y + 5}" r="2.4" fill="${GOLD}" stroke="${OUT}" stroke-width="1"/>${ring.magic ? `<circle cx="${ha.x + (which === 'L' ? 4 : -4)}" cy="${ha.y + 5}" r="1.1" fill="${ring.magic}"/>` : ''}`;
  return o;
}

function beltLayer(G: GearVisuals, A: Anchors): string {
  let o = '';
  const y = A.hipY - 4;
  if (G.waist) {
    const col = G.waist.color ?? '#7d2b1f';
    o += layer([`<path d="M${A.cx - A.ww - 4},${A.waistY - 2} L${A.cx + A.ww + 4},${A.waistY - 2} L${A.cx + A.ww + 4},${A.waistY + 10} L${A.cx - A.ww - 4},${A.waistY + 10}Z"/>`, `<path d="M${A.cx + A.ww - 2},${A.waistY + 6} L${A.cx + A.ww + 6},${A.waistY + 44} L${A.cx + A.ww - 6},${A.waistY + 42}Z"/>`], col);
  }
  if (G.belt) {
    o += layer([`<rect x="${A.cx - A.hw - 5}" y="${y}" width="${(A.hw + 5) * 2}" height="9" rx="2"/>`], G.belt.color ?? LEATHER) + layer([`<rect x="${A.cx - 6}" y="${y - 1.5}" width="12" height="12" rx="2"/>`], GOLD, 2.6, false) + `<rect x="${A.cx - 2.5}" y="${y + 2}" width="5" height="5" fill="${LEATHER}"/>`;
  }
  // Tränke am Gürtel (aus dem Inventar)
  for (let i = 0; i < G.potions; i++) {
    const x = A.cx + A.hw - 10 - i * 9, py = y + 10;
    o += `<path d="M${x},${py - 3} L${x},${py + 2}" stroke="${OUT}" stroke-width="1.2"/>` + layer([`<path d="M${x - 2.5},${py + 2} L${x + 2.5},${py + 2} L${x + 2.5},${py + 5} Q${x + 6},${py + 8} ${x + 5},${py + 13} Q${x},${py + 16} ${x - 5},${py + 13} Q${x - 6},${py + 8} ${x - 2.5},${py + 5}Z"/>`], '#b8453a', 2.2, false) + `<ellipse cx="${x - 1.5}" cy="${py + 9}" rx="1.2" ry="2" fill="#fff" opacity=".55"/>`;
  }
  return o;
}

function amuletLayer(G: GearVisuals, A: Anchors): string {
  if (!G.neck) return '';
  const { cx, shoulderY: s } = A;
  return `<path d="M${cx - 9},${s - 8} Q${cx},${s + 16} ${cx + 9},${s - 8}" fill="none" stroke="${GOLD}" stroke-width="1.3"/>` + layer([`<path d="M${cx},${s + 6} l5,6 l-5,6 l-5,-6z"/>`], G.neck.magic ?? '#b8453a', 2, false);
}

function shouldersLayer(G: GearVisuals, A: Anchors): string {
  if (!G.shoulders) return '';
  const { cx, shoulderY: s, sw } = A;
  const col = G.shoulders.color ?? '#7b6650';
  const bumps = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const x = cx - sw - 4 + t * (2 * sw + 8);
    const y = s - 2 + Math.sin(t * Math.PI) * -6;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="9"/>`;
  });
  return layer(bumps, col) + `<g stroke="${shade(col, 0.2)}" stroke-width="1.2" fill="none" opacity=".8">${Array.from({ length: 8 }, (_, i) => `<path d="M${cx - sw + i * (sw / 4)},${s - 4} l2,6"/>`).join('')}</g>`;
}

function head(L: Look, A: Anchors): string {
  const { cx, hc, head: sc } = A;
  let o = '';
  if (L.ears === 'mensch') o += layer([`<ellipse cx="${cx - 19 * sc}" cy="${hc + 3}" rx="4.5" ry="7"/>`, `<ellipse cx="${cx + 19 * sc}" cy="${hc + 3}" rx="4.5" ry="7"/>`], L.skin);
  else o += layer([`<path d="M${cx - 17},${hc - 3} L${cx - 37},${hc - 17} L${cx - 18},${hc + 9}Z"/>`, `<path d="M${cx + 17},${hc - 3} L${cx + 37},${hc - 17} L${cx + 18},${hc + 9}Z"/>`], L.skin);
  o += layer([headPath(A)], L.skin);
  if (L.build === 'ork') o += `<path d="M${cx - 9},${hc + 15} l1,-7 l3,6Z M${cx + 9},${hc + 15} l-1,-7 l-3,6Z" fill="#efe6cf" stroke="${OUT}" stroke-width="1"/>`;
  const eyeY = hc + 1;
  const eye = (x: number) => `<ellipse cx="${x}" cy="${eyeY}" rx="4.2" ry="2.8" fill="#f6f1e6"/><circle cx="${x + 0.4}" cy="${eyeY + 0.2}" r="2.2" fill="${L.eyes}"/><circle cx="${x + 0.4}" cy="${eyeY + 0.2}" r="1" fill="#120c06"/><circle cx="${x + 1.3}" cy="${eyeY - 0.8}" r=".6" fill="#fff"/><path d="M${x - 4.6},${eyeY - 0.6} Q${x},${eyeY - 4.2} ${x + 4.6},${eyeY - 0.6}" fill="none" stroke="${OUT}" stroke-width="1.5"/>`;
  o += eye(cx - 8) + eye(cx + 8);
  const tilt = L.expression === 'grimmig' ? 3 : 0;
  o += `<g stroke="${L.hair === 'glatze' ? shade(L.skin, -0.35) : shade(L.hairColor, -0.25)}" stroke-width="2.3" stroke-linecap="round"><path d="M${cx - 13},${hc - 6} L${cx - 4},${hc - 6 + tilt}"/><path d="M${cx + 13},${hc - 6} L${cx + 4},${hc - 6 + tilt}"/></g>`;
  o += `<path d="M${cx - 0.5},${hc + 3} Q${cx - 3.5},${hc + 10} ${cx},${hc + 11}" fill="none" stroke="${shade(L.skin, -0.35)}" stroke-width="1.5" stroke-linecap="round"/>`;
  const mouth = L.expression === 'laecheln' ? `M${cx - 6},${hc + 15} Q${cx},${hc + 20} ${cx + 6},${hc + 15}` : L.expression === 'grimmig' ? `M${cx - 6},${hc + 17} Q${cx},${hc + 14.5} ${cx + 6},${hc + 17}` : `M${cx - 5},${hc + 16} Q${cx},${hc + 17.5} ${cx + 5},${hc + 16}`;
  o += `<path d="${mouth}" fill="none" stroke="#7a2e24" stroke-width="1.9" stroke-linecap="round"/>`;
  o += `<ellipse cx="${cx - 12}" cy="${hc + 9}" rx="3.5" ry="2" fill="#c45a4a" opacity=".2"/><ellipse cx="${cx + 12}" cy="${hc + 9}" rx="3.5" ry="2" fill="#c45a4a" opacity=".2"/>`;
  if (L.scar) o += `<path d="M${cx + 6},${hc - 11} L${cx + 12},${hc + 8}" stroke="#8c3b2a" stroke-width="1.5" stroke-linecap="round"/><g stroke="#8c3b2a" stroke-width="1"><path d="M${cx + 6},${hc - 5} l4,-1.5"/><path d="M${cx + 8},${hc + 1} l4,-1.5"/></g>`;
  if (L.warpaint) o += `<g stroke="#2f5f8f" stroke-width="2.5" stroke-linecap="round" opacity=".85"><path d="M${cx - 16},${hc + 6} l7,0"/><path d="M${cx - 16},${hc + 10} l6,0"/><path d="M${cx},${hc - 20} L${cx},${hc - 12}"/></g>`;
  return o;
}

function beardLayer(L: Look, A: Anchors): string {
  const { cx, hc } = A;
  const col = L.hairColor;
  const mouthLine = `<path d="M${cx - 5},${hc + 17.5} Q${cx},${hc + 19.5} ${cx + 5},${hc + 17.5}" fill="none" stroke="#7a2e24" stroke-width="1.9" stroke-linecap="round"/>`;
  switch (L.beard) {
    case 'stoppeln':
      return `<path d="M${cx - 18},${hc + 4} Q${cx - 16},${hc + 22} ${cx},${hc + 24} Q${cx + 16},${hc + 22} ${cx + 18},${hc + 4} L${cx + 12},${hc + 12} Q${cx},${hc + 22} ${cx - 12},${hc + 12}Z" fill="${col}" opacity=".33"/>`;
    case 'schnurrbart':
      return layer([`<path d="M${cx - 10},${hc + 15} Q${cx - 4},${hc + 10} ${cx},${hc + 13} Q${cx + 4},${hc + 10} ${cx + 10},${hc + 15} Q${cx + 4},${hc + 14} ${cx},${hc + 15.5} Q${cx - 4},${hc + 14} ${cx - 10},${hc + 15}Z"/>`], col, 2.2, false);
    case 'kinnbart':
      return layer([`<path d="M${cx - 6},${hc + 19} Q${cx},${hc + 36} ${cx + 6},${hc + 19} Q${cx},${hc + 22} ${cx - 6},${hc + 19}Z"/>`, `<path d="M${cx - 9},${hc + 15} Q${cx},${hc + 11} ${cx + 9},${hc + 15} Q${cx},${hc + 14} ${cx - 9},${hc + 15}Z"/>`], col, 2.4);
    case 'vollbart':
      return layer([`<path d="M${cx - 19},${hc} Q${cx - 22},${hc + 30} ${cx},${hc + 40} Q${cx + 22},${hc + 30} ${cx + 19},${hc} L${cx + 15},${hc + 6} Q${cx + 12},${hc + 13} ${cx + 7},${hc + 13} Q${cx},${hc + 11} ${cx - 7},${hc + 13} Q${cx - 12},${hc + 13} ${cx - 15},${hc + 6}Z"/>`], col) + mouthLine;
    case 'zwergenbart': {
      const Lb = 58;
      return layer([`<path d="M${cx - 20},${hc - 1} Q${cx - 26},${hc + 30} ${cx - 12},${hc + Lb} L${cx},${hc + Lb + 12} L${cx + 12},${hc + Lb} Q${cx + 26},${hc + 30} ${cx + 20},${hc - 1} L${cx + 15},${hc + 6} Q${cx + 12},${hc + 13} ${cx + 7},${hc + 13} Q${cx},${hc + 11} ${cx - 7},${hc + 13} Q${cx - 12},${hc + 13} ${cx - 15},${hc + 6}Z"/>`], col) + `<g stroke="${shade(col, -0.25)}" stroke-width="1.3" fill="none"><path d="M${cx - 8},${hc + 26} Q${cx - 10},${hc + 40} ${cx - 6},${hc + Lb}"/><path d="M${cx + 8},${hc + 26} Q${cx + 10},${hc + 40} ${cx + 6},${hc + Lb}"/><path d="M${cx},${hc + 24} L${cx},${hc + Lb + 6}"/></g>` + layer([`<rect x="${cx - 9}" y="${hc + 40}" width="18" height="5" rx="2"/>`], GOLD, 2, false) + mouthLine;
    }
    default:
      return '';
  }
}

function hairFront(L: Look, A: Anchors): string {
  const { cx, hc, head: sc } = A;
  const col = L.hairColor;
  const hl = shade(col, 0.16);
  const w = 20.5 * sc;
  const top = hc - 27 * sc;
  switch (L.hair) {
    case 'glatze':
      return `<ellipse cx="${cx - 6}" cy="${hc - 19}" rx="6" ry="3" fill="#fff" opacity=".22"/>`;
    case 'kurz':
      return layer([`<path d="M${cx - w},${hc + 2} C${cx - w - 2},${top - 2} ${cx + w + 2},${top - 2} ${cx + w},${hc + 2} L${cx + w - 3},${hc - 8} Q${cx + 6},${hc - 16} ${cx - 2},${hc - 11} Q${cx - 8},${hc - 15} ${cx - w + 3},${hc - 8}Z"/>`], col) + `<path d="M${cx - 10},${top + 6} Q${cx - 2},${top + 2} ${cx + 8},${top + 7}" fill="none" stroke="${hl}" stroke-width="1.8"/>`;
    case 'lang':
    case 'zopf':
      return layer([`<path d="M${cx - w - 2},${hc + 14} C${cx - w - 4},${top - 4} ${cx + w + 4},${top - 4} ${cx + w + 2},${hc + 14} L${cx + w - 3},${hc - 4} Q${cx + 10},${hc - 18} ${cx - 3},${hc - 14} Q${cx - 12},${hc - 10} ${cx - w + 3},${hc - 2}Z"/>`], col) + `<path d="M${cx - 12},${top + 7} Q${cx},${top + 1} ${cx + 12},${top + 7}" fill="none" stroke="${hl}" stroke-width="1.8"/>`;
    case 'dutt':
      return layer([`<circle cx="${cx}" cy="${top - 6}" r="9"/>`, `<path d="M${cx - w},${hc} C${cx - w - 2},${top - 2} ${cx + w + 2},${top - 2} ${cx + w},${hc} Q${cx},${hc - 16} ${cx - w},${hc}Z"/>`], col);
    case 'irokese':
      return layer([`<path d="M${cx - 6},${hc - 10} Q${cx - 10},${top - 22} ${cx},${top - 26} Q${cx + 10},${top - 22} ${cx + 6},${hc - 10}Z"/>`], col) + `<path d="M${cx - w + 2},${hc - 6} C${cx - w},${top} ${cx + w},${top} ${cx + w - 2},${hc - 6}" fill="${col}" opacity=".3"/>`;
    case 'wild':
    case 'locken': {
      const bumps = Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI * (1.05 + (i / 8) * 0.9);
        return `<circle cx="${f(cx + Math.cos(a) * (w + 1))}" cy="${f(hc - 6 + Math.sin(a) * (w + 4))}" r="${L.hair === 'locken' ? 7 : 8}"/>`;
      });
      return layer([...bumps, `<path d="M${cx - w},${hc} C${cx - w - 2},${top} ${cx + w + 2},${top} ${cx + w},${hc} Q${cx},${hc - 14} ${cx - w},${hc}Z"/>`], col);
    }
    default:
      return '';
  }
}

function hornsLayer(L: Look, A: Anchors): string {
  const { cx, hc } = A;
  const col = '#3a2a2a';
  if (L.horns === 'widder') return layer([`<path d="M${cx - 12},${hc - 18} C${cx - 30},${hc - 34} ${cx - 40},${hc - 6} ${cx - 26},${hc + 2} C${cx - 30},${hc - 10} ${cx - 24},${hc - 22} ${cx - 10},${hc - 12}Z"/>`, `<path d="M${cx + 12},${hc - 18} C${cx + 30},${hc - 34} ${cx + 40},${hc - 6} ${cx + 26},${hc + 2} C${cx + 30},${hc - 10} ${cx + 24},${hc - 22} ${cx + 10},${hc - 12}Z"/>`], col);
  if (L.horns === 'spitz') return layer([`<path d="M${cx - 13},${hc - 16} Q${cx - 22},${hc - 34} ${cx - 16},${hc - 48} Q${cx - 14},${hc - 32} ${cx - 6},${hc - 20}Z"/>`, `<path d="M${cx + 13},${hc - 16} Q${cx + 22},${hc - 34} ${cx + 16},${hc - 48} Q${cx + 14},${hc - 32} ${cx + 6},${hc - 20}Z"/>`], col);
  return '';
}

/** Kopfbedeckungen, die die Frisur verdecken */
const COVERS_HAIR = new Set(['topf', 'kapuze']);

function headgear(p: GearPiece | undefined, A: Anchors): string {
  if (!p) return '';
  const { cx, hc, head: sc } = A;
  const w = 21.5 * sc, top = hc - 28 * sc;
  switch (p.visual) {
    case 'nasal':
    case 'fluegel': {
      let o = layer([`<path d="M${cx - w},${hc - 3} C${cx - w},${top - 8} ${cx + w},${top - 8} ${cx + w},${hc - 3}Z"/>`], STEEL) + layer([`<rect x="${cx - w - 1}" y="${hc - 7}" width="${2 * w + 2}" height="6" rx="2"/>`, `<rect x="${cx - 2.5}" y="${hc - 6}" width="5" height="15" rx="2"/>`], STEEL_D, 3, false) + `<path d="M${cx - 10},${top + 4} Q${cx - 4},${top - 1} ${cx + 4},${top + 2}" fill="none" stroke="${STEEL_L}" stroke-width="1.8"/>`;
      if (p.visual === 'fluegel') o = layer([`<path d="M${cx - w + 2},${hc - 12} Q${cx - w - 22},${hc - 34} ${cx - w - 14},${top - 18} Q${cx - w - 6},${hc - 26} ${cx - w + 4},${hc - 18}Z"/>`, `<path d="M${cx + w - 2},${hc - 12} Q${cx + w + 22},${hc - 34} ${cx + w + 14},${top - 18} Q${cx + w + 6},${hc - 26} ${cx + w - 4},${hc - 18}Z"/>`], '#ece6d6') + o;
      return o;
    }
    case 'topf':
      return layer([`<path d="M${cx - w - 2},${hc + 16} L${cx - w - 2},${top + 4} Q${cx},${top - 10} ${cx + w + 2},${top + 4} L${cx + w + 2},${hc + 16} L${cx + 6},${hc + 16} L${cx + 6},${hc - 2} L${cx - 6},${hc - 2} L${cx - 6},${hc + 16}Z"/>`], STEEL) + `<path d="M${cx - w + 3},${hc + 1} L${cx - 9},${hc + 1} M${cx + 9},${hc + 1} L${cx + w - 3},${hc + 1}" stroke="${OUT}" stroke-width="3"/><path d="M${cx},${top - 3} L${cx},${hc - 4}" stroke="${STEEL_D}" stroke-width="3"/>`;
    case 'zaubererhut': {
      const col = p.color ?? '#3d4770';
      return layer([`<ellipse cx="${cx}" cy="${hc - 14}" rx="${w + 14}" ry="7"/>`, `<path d="M${cx - w + 2},${hc - 16} Q${cx - 6},${top - 20} ${cx + 18},${top - 46} Q${cx + 4},${top - 16} ${cx + w - 2},${hc - 16}Z"/>`], col) + `<path d="M${cx - w + 2},${hc - 20} Q${cx},${hc - 24} ${cx + w - 2},${hc - 20}" fill="none" stroke="${GOLD}" stroke-width="2.6"/><path d="M${cx + 4},${top - 18} l2,-4 l2,4 l4,0 l-3,3 l1,4 l-4,-2 l-4,2 l1,-4 l-3,-3z" fill="${GOLD}"/>`;
    }
    case 'reif':
      return layer([`<path d="M${cx - w + 1},${hc - 10} Q${cx},${hc - 15} ${cx + w - 1},${hc - 10} L${cx + w - 1},${hc - 6} Q${cx},${hc - 11} ${cx - w + 1},${hc - 6}Z"/>`], GOLD, 2.4, false) + `<circle cx="${cx}" cy="${hc - 12}" r="2.6" fill="#4f8fbf" stroke="${OUT}" stroke-width="1"/>`;
    case 'krone':
      return layer([`<path d="M${cx - w},${hc - 10} L${cx - w},${hc - 26} L${cx - w / 2},${hc - 18} L${cx},${hc - 32} L${cx + w / 2},${hc - 18} L${cx + w},${hc - 26} L${cx + w},${hc - 10} Q${cx},${hc - 14} ${cx - w},${hc - 10}Z"/>`], GOLD) + `<circle cx="${cx}" cy="${hc - 15}" r="2.6" fill="#b8453a"/><circle cx="${cx - w + 6}" cy="${hc - 14}" r="1.8" fill="#4f8fbf"/><circle cx="${cx + w - 6}" cy="${hc - 14}" r="1.8" fill="#4f8fbf"/>`;
    case 'kapuze': {
      const col = p.color ?? '#3f4a38';
      return layer([`<path d="M${cx - w - 6},${hc + 22} C${cx - w - 8},${top - 14} ${cx + w + 8},${top - 14} ${cx + w + 6},${hc + 22} L${cx + w - 2},${hc + 16} C${cx + w},${hc - 12} ${cx + 12},${top + 4} ${cx},${top + 4} C${cx - 12},${top + 4} ${cx - w},${hc - 12} ${cx - w + 2},${hc + 16}Z"/>`], col);
    }
    case 'maske':
      return layer([`<path d="M${cx - 19},${hc + 6} Q${cx},${hc + 2} ${cx + 19},${hc + 6} L${cx + 15},${hc + 20} Q${cx},${hc + 28} ${cx - 15},${hc + 20}Z"/>`], p.color ?? '#2f2a28');
    default:
      return '';
  }
}

function headMarks(A: Anchors): string {
  const { cx, hc } = A;
  return scratch([[cx + 4, hc - 24], [cx + 10, hc - 18], [cx + 7, hc - 14]]) + `<ellipse cx="${cx - 8}" cy="${hc - 20}" rx="3.5" ry="2.5" fill="#1a120b" opacity=".45"/>`;
}

function cloakFront(G: GearVisuals, A: Anchors): string {
  const p = G.cloak;
  if (!p) return '';
  const col = p.color ?? (p.visual === 'kapuzenumhang' ? '#39403a' : '#34506b');
  const { cx, shoulderY: s, sw } = A;
  let o = layer([limb(pt(cx - sw - 2, s + 2), pt(cx - 12, s - 6), 12, 10), limb(pt(cx + sw + 2, s + 2), pt(cx + 12, s - 6), 12, 10)], col);
  if (p.visual === 'kapuzenumhang' && G.head?.visual !== 'kapuze') o += layer([`<path d="M${cx - 22},${s - 10} Q${cx},${s + 6} ${cx + 22},${s - 10} Q${cx},${s - 2} ${cx - 22},${s - 10}Z"/>`], shade(col, -0.08));
  o += layer([`<circle cx="${cx}" cy="${s - 2}" r="4.6"/>`], GOLD, 2.2, false);
  return o;
}

// ---------- Waffen (lokal gezeichnet, nach unten zeigend, dann an die Hand gesetzt) ----------

function weaponShape(visual: string, A: Anchors): { svg: string; behindHand?: boolean } {
  const h = A.haL;
  const x = h.x, y = h.y + 2;
  switch (visual) {
    case 'langschwert':
    case 'kurzschwert':
    case 'rapier':
    case 'krummsaebel':
    case 'zweihaender': {
      // Klingenlänge an die Körpergröße anpassen (Zwerge, Halblinge)
      const len = Math.min({ langschwert: 92, rapier: 86, krummsaebel: 70, kurzschwert: 58, zweihaender: 118 }[visual]!, A.footY - y - 22);
      const bw = visual === 'rapier' ? 2.6 : visual === 'zweihaender' ? 8 : visual === 'krummsaebel' ? 6.5 : 6;
      const tip = y + 12 + len;
      const blade = visual === 'krummsaebel'
        ? `<path d="M${x - bw / 2},${y + 10} Q${x - bw - 4},${y + len * 0.6} ${x - 12},${tip} Q${x + 4},${y + len * 0.6} ${x + bw / 2},${y + 10}Z"/>`
        : `<path d="M${x - bw / 2},${y + 10} L${x - bw / 2},${tip - 8} L${x},${tip} L${x + bw / 2},${tip - 8} L${x + bw / 2},${y + 10}Z"/>`;
      let o = layer([blade], '#d0d5d6') + (visual !== 'rapier' && visual !== 'krummsaebel' ? `<line x1="${x}" y1="${y + 14}" x2="${x}" y2="${tip - 12}" stroke="${STEEL_D}" stroke-width="1.3"/>` : '');
      const guardW = visual === 'zweihaender' ? 34 : 26;
      o += layer(visual === 'rapier' ? [`<path d="M${x - 9},${y + 8} Q${x},${y + 18} ${x + 9},${y + 8} Q${x},${y + 13} ${x - 9},${y + 8}Z"/>`] : [`<rect x="${x - guardW / 2}" y="${y + 6}" width="${guardW}" height="5" rx="2"/>`], GOLD, 2.4, false);
      const grip = visual === 'zweihaender' ? 26 : 17;
      o += layer([`<rect x="${x - 2.5}" y="${y + 7 - grip}" width="5" height="${grip}" rx="1.5"/>`], LEATHER, 2.2, false) + layer([`<circle cx="${x}" cy="${y + 5 - grip}" r="3.6"/>`], GOLD, 2, false);
      return { svg: `<g transform="rotate(${visual === 'zweihaender' ? 10 : 0} ${x} ${y})">${o}</g>` };
    }
    case 'dolch':
      return { svg: layer([`<path d="M${x - 3},${y + 8} L${x},${y + 34} L${x + 3},${y + 8}Z"/>`], '#d0d5d6', 3, false) + layer([`<rect x="${x - 8}" y="${y + 5}" width="16" height="4" rx="1.5"/>`, `<rect x="${x - 2}" y="${y - 6}" width="4" height="11" rx="1.5"/>`], GOLD, 2.2, false) };
    case 'axt':
    case 'streitaxt': {
      const big = visual === 'streitaxt';
      const top = y - (big ? 70 : 46), bot = y + (big ? 56 : 30);
      const hw = big ? 22 : 15;
      return { svg: layer([`<rect x="${x - 3}" y="${top}" width="6" height="${bot - top}" rx="2.5"/>`], WOOD) + layer([`<path d="M${x - 2},${top + 4} Q${x - hw - 8},${top - 4} ${x - hw - 6},${top + hw + 10} Q${x - hw / 2},${top + hw} ${x - 2},${top + hw + 2}Z"/>`, ...(big ? [`<path d="M${x + 2},${top + 4} Q${x + hw + 8},${top - 4} ${x + hw + 6},${top + hw + 10} Q${x + hw / 2},${top + hw} ${x + 2},${top + hw + 2}Z"/>`] : [])], STEEL) + `<path d="M${x - hw - 4},${top + 2} Q${x - hw - 8},${top + hw / 2} ${x - hw - 5},${top + hw + 8}" fill="none" stroke="${STEEL_L}" stroke-width="1.5"/>` };
    }
    case 'kriegshammer':
    case 'streitkolben': {
      const top = y - 56;
      const shaft = layer([`<rect x="${x - 3}" y="${top}" width="6" height="${y + 24 - top}" rx="2.5"/>`], WOOD);
      if (visual === 'kriegshammer') return { svg: shaft + layer([`<rect x="${x - 16}" y="${top - 6}" width="32" height="18" rx="3"/>`], STEEL) + `<rect x="${x - 16}" y="${top + 6}" width="32" height="3" fill="${STEEL_D}"/>` };
      return { svg: shaft + layer([`<circle cx="${x}" cy="${top}" r="11"/>`, ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return `<path d="M${f(x + Math.cos(a) * 9)},${f(top + Math.sin(a) * 9)} l${f(Math.cos(a) * 7)},${f(Math.sin(a) * 7)} l${f(-Math.sin(a) * 3)},${f(Math.cos(a) * 3)}Z"/>`; })], STEEL_D) };
    }
    case 'speer':
    case 'hellebarde': {
      const top = A.hc - 50;
      let o = layer([`<rect x="${x - 2.5}" y="${top + 10}" width="5" height="${A.footY - 8 - top - 10}" rx="2"/>`], WOOD) + layer([`<path d="M${x},${top - 16} L${x + 7},${top + 6} L${x},${top + 14} L${x - 7},${top + 6}Z"/>`], STEEL);
      if (visual === 'hellebarde') o += layer([`<path d="M${x - 2},${top + 14} Q${x - 26},${top + 10} ${x - 24},${top + 40} Q${x - 12},${top + 30} ${x - 2},${top + 34}Z"/>`, `<path d="M${x + 2},${top + 18} L${x + 14},${top + 26} L${x + 2},${top + 30}Z"/>`], STEEL);
      else o += `<path d="M${x - 4},${top + 16} l8,0 l-4,10z" fill="#9c3a2e"/>`;
      return { svg: o };
    }
    case 'stab': {
      const top = A.hc - 46;
      return { svg: layer([`<path d="M${x - 3},${top + 12} Q${x - 4},${(top + A.footY) / 2} ${x - 2},${A.footY - 6} L${x + 3},${A.footY - 6} Q${x + 4},${(top + A.footY) / 2} ${x + 3},${top + 12}Z"/>`], WOOD) + layer([`<path d="M${x - 2},${top + 14} Q${x - 14},${top + 4} ${x - 8},${top - 8} Q${x - 2},${top - 14} ${x + 6},${top - 8} Q${x + 12},${top} ${x + 2},${top + 14}Z"/>`], WOOD) + `<circle cx="${x}" cy="${top - 2}" r="11" fill="#8ec5ff" opacity=".28"/>` + layer([`<path d="M${x},${top - 9} l4.5,7 l-4.5,7 l-4.5,-7z"/>`], '#9ccbf2', 2, false) };
    }
    case 'zauberstab':
      return { svg: layer([`<path d="M${x - 2},${y + 4} L${x - 14},${y - 34} L${x - 10},${y - 35} L${x + 2},${y + 3}Z"/>`], '#4a2f1c', 2.2, false) + `<circle cx="${x - 12}" cy="${y - 37}" r="6" fill="#f0d79a" opacity=".5"/><circle cx="${x - 12}" cy="${y - 37}" r="2.4" fill="#fff"/>` };
    case 'armbrust': {
      const sy = y + 6;
      return { svg: layer([`<rect x="${x - 3.5}" y="${sy}" width="7" height="52" rx="2"/>`], WOOD) + layer([`<path d="M${x - 26},${sy + 40} Q${x},${sy + 30} ${x + 26},${sy + 40} L${x + 26},${sy + 44} Q${x},${sy + 34} ${x - 26},${sy + 44}Z"/>`], STEEL_D) + `<path d="M${x - 25},${sy + 43} L${x},${sy + 22} L${x + 25},${sy + 43}" fill="none" stroke="#e3dccb" stroke-width="1"/><rect x="${x - 1.5}" y="${sy + 26}" width="3" height="28" fill="#c9b48a"/>` };
    }
    default:
      return { svg: '' };
  }
}

function weaponMarks(A: Anchors): string {
  const x = A.haL.x, y = A.haL.y;
  return `<g fill="#1a120b" opacity=".8"><path d="M${x - 3.2},${y + 40} l3,2 l-3,2z"/><path d="M${x + 3.2},${y + 58} l-3,2 l3,2z"/></g>` + scratch([[x - 2, y + 30], [x + 2, y + 36]]);
}

function offHandShape(p: GearPiece, A: Anchors): string {
  const x = A.haR.x, y = A.haR.y;
  const sc = p.color;
  switch (p.visual) {
    case 'rundschild':
      return layer([`<circle cx="${x + 4}" cy="${y - 14}" r="30"/>`], sc ?? '#7d2b1f') + `<circle cx="${x + 4}" cy="${y - 14}" r="25" fill="none" stroke="${WOOD}" stroke-width="1.8" opacity=".6"/>` + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return `<circle cx="${f(x + 4 + Math.cos(a) * 26)}" cy="${f(y - 14 + Math.sin(a) * 26)}" r="1.7" fill="${STEEL}"/>`; }).join('') + layer([`<circle cx="${x + 4}" cy="${y - 14}" r="8"/>`], STEEL, 2.4);
    case 'wappenschild': {
      const d = `<path d="M${x - 22},${y - 44} L${x + 30},${y - 44} L${x + 30},${y - 10} Q${x + 30},${y + 18} ${x + 4},${y + 32} Q${x - 22},${y + 18} ${x - 22},${y - 10}Z"/>`;
      return layer([d], sc ?? '#2f4a6b') + `<path d="M${x + 4},${y - 44} L${x + 4},${y + 32}" stroke="${GOLD}" stroke-width="3.6"/><path d="M${x - 22},${y - 18} L${x + 30},${y - 18}" stroke="${GOLD}" stroke-width="3.6"/>` + d.replace('<path', `<path fill="none" stroke="${STEEL}" stroke-width="2.4"`);
    }
    case 'turmschild':
      return layer([`<rect x="${x - 20}" y="${y - 70}" width="48" height="104" rx="8"/>`], sc ?? '#5b3e28') + `<rect x="${x - 14}" y="${y - 64}" width="36" height="92" rx="5" fill="none" stroke="${STEEL}" stroke-width="2.4"/>` + layer([`<circle cx="${x + 4}" cy="${y - 18}" r="7"/>`], STEEL, 2.4);
    case 'buch':
      return layer([`<path d="M${x - 14},${y - 18} L${x + 18},${y - 22} L${x + 18},${y + 14} L${x - 14},${y + 18}Z"/>`], sc ?? '#6b2a2a') + `<path d="M${x - 10},${y - 14} L${x + 14},${y - 17} L${x + 14},${y + 10} L${x - 10},${y + 13}Z" fill="none" stroke="${GOLD}" stroke-width="1.3"/><circle cx="${x + 2}" cy="${y - 2}" r="4" fill="none" stroke="${GOLD}" stroke-width="1.3"/>`;
    case 'fackel':
      return layer([`<rect x="${x - 3}" y="${y - 40}" width="6" height="52" rx="2"/>`], WOOD) + `<path d="M${x},${y - 72} Q${x - 14},${y - 52} ${x - 6},${y - 40} L${x + 6},${y - 40} Q${x + 14},${y - 52} ${x},${y - 72}Z" fill="#e5822a" stroke="${OUT}" stroke-width="1.8"/><path d="M${x},${y - 60} Q${x - 6},${y - 48} ${x - 2},${y - 42} L${x + 3},${y - 42} Q${x + 6},${y - 50} ${x},${y - 60}Z" fill="#f7cf58"/><circle cx="${x}" cy="${y - 50}" r="26" fill="#ffb347" opacity=".13"/>`;
    case 'laterne':
      return `<path d="M${x},${y + 4} L${x},${y + 14}" stroke="${OUT}" stroke-width="2"/>` + layer([`<rect x="${x - 9}" y="${y + 14}" width="18" height="24" rx="3"/>`], '#2e2a26') + `<rect x="${x - 6}" y="${y + 18}" width="12" height="16" rx="2" fill="#f7cf58"/><circle cx="${x}" cy="${y + 26}" r="22" fill="#ffd35a" opacity=".13"/>`;
    case 'heiliges_symbol':
      return `<path d="M${x},${y + 4} L${x},${y + 14}" stroke="${GOLD}" stroke-width="1.5"/>` + layer([`<circle cx="${x}" cy="${y + 22}" r="9"/>`], GOLD, 2.2, false) + `<path d="M${x},${y + 15} L${x},${y + 29} M${x - 6},${y + 22} L${x + 6},${y + 22}" stroke="${OUT}" stroke-width="1.5"/>`;
    case 'kristallkugel':
      return `<circle cx="${x}" cy="${y - 12}" r="16" fill="#a9d6ff" opacity=".22"/>` + layer([`<circle cx="${x}" cy="${y - 10}" r="10"/>`], '#9fc9ee', 2.6) + `<circle cx="${x - 3}" cy="${y - 13}" r="3" fill="#fff" opacity=".8"/>`;
    case 'dolch':
      return layer([`<path d="M${x - 3},${y + 8} L${x},${y + 34} L${x + 3},${y + 8}Z"/>`], '#d0d5d6', 3, false) + layer([`<rect x="${x - 8}" y="${y + 5}" width="16" height="4" rx="1.5"/>`, `<rect x="${x - 2}" y="${y - 6}" width="4" height="11" rx="1.5"/>`], GOLD, 2.2, false);
    case 'kurzschwert':
    case 'krummsaebel':
    case 'axt': {
      // leichte Nebenhandwaffe: gespiegelt an der rechten Hand
      const mirrored = weaponShape(p.visual, { ...A, haL: A.haR });
      return mirrored.svg;
    }
    case 'bogen':
      return `<path d="M${x + 4},${y - 70} Q${x + 34},${y} ${x + 4},${y + 70}" fill="none" stroke="${OUT}" stroke-width="6.5" stroke-linecap="round"/><path d="M${x + 4},${y - 70} Q${x + 34},${y} ${x + 4},${y + 70}" fill="none" stroke="${WOOD}" stroke-width="3.8" stroke-linecap="round"/><line x1="${x + 4}" y1="${y - 70}" x2="${x + 4}" y2="${y + 70}" stroke="#e3dccb" stroke-width="1.1"/>`;
    default:
      return '';
  }
}

function shieldMarks(A: Anchors): string {
  const x = A.haR.x + 4, y = A.haR.y - 14;
  return scratch([[x - 6, y - 26], [x - 2, y - 14], [x - 8, y - 6], [x - 3, y + 4], [x - 9, y + 16]]) + scratch([[x + 10, y - 20], [x + 16, y - 8]]);
}

const OFFHAND_FRONT = new Set(['rundschild', 'wappenschild', 'turmschild', 'buch', 'kristallkugel']);

// ---------- Zusammenbau ----------

export interface RenderOptions { crop?: Crop; size?: number; ground?: boolean; state?: AvatarState }

export function renderAvatar(L: Look, G: GearVisuals, opts: RenderOptions = {}): string {
  clipCounter = 0;
  const A = anchors(L.build);
  const defs = new Map<string, string>();
  const ctx: FxCtx = { defs, showMagic: L.showMagic };
  const st = opts.state ?? {};
  const main = G.mainHand ? weaponShape(G.mainHand.visual, A) : undefined;
  const off = G.offHand;
  const offSvg = off ? offHandShape(off, A) : '';
  const offFront = off && OFFHAND_FRONT.has(off.visual);
  const hairCovered = !!G.head && COVERS_HAIR.has(G.head.visual);
  const isShield = off && ['rundschild', 'wappenschild', 'turmschild'].includes(off.visual);
  const armorPiece = G.armor && G.armor.visual !== '' ? G.armor : undefined;
  const AH = headAnchors(A);

  const parts = [
    opts.ground === false ? '' : `<ellipse cx="100" cy="${A.footY + 2}" rx="58" ry="9" fill="#2b1e14" opacity=".2"/>`,
    fx(ctx, G.cloak, cloakBack(G, A), G.cloak ? cloakMarks(A) : ''),
    backBehind(G, A),
    headGroup(A, hairBack(L, AH)),
    legs(L, A),
    torso(L, A),
    fx(ctx, armorPiece, armorTorso(armorPiece, A, defs), armorMarks(A)),
    beltLayer(G, A),
    fx(ctx, G.neck, amuletLayer(G, A)),
    backFront(G, A),
    fx(ctx, G.shoulders, shouldersLayer(G, A)),
    arm(L, A, 'L'),
    arm(L, A, 'R'),
    fx(ctx, armorPiece, armorSleeves(armorPiece, A, 'L') + armorSleeves(armorPiece, A, 'R')),
    fx(ctx, G.mainHand, main?.svg ?? '', weaponMarks(A)),
    off && !offFront ? fx(ctx, off, offSvg) : '',
    handLayer(L, G, A, 'L'),
    handLayer(L, G, A, 'R'),
    off && offFront ? fx(ctx, off, offSvg, isShield ? shieldMarks(A) : '') : '',
    headGroup(A, head(L, AH) + beardLayer(L, AH) + (hairCovered ? '' : hairFront(L, AH)) + hornsLayer(L, AH) + fx(ctx, G.head, headgear(G.head, AH), headMarks(AH))),
    fx(ctx, G.cloak, cloakFront(G, A)),
  ];
  // Magische Funken an leuchtender Ausrüstung
  if (L.showMagic) {
    if (G.mainHand?.magic) parts.push(sparkles(A.haL.x, A.haL.y + 40, G.mainHand.magic));
    if (off?.magic) parts.push(sparkles(A.haR.x, A.haR.y - 14, off.magic));
    if (armorPiece?.magic) parts.push(sparkles(A.cx, A.shoulderY + 40, armorPiece.magic, 34));
  }

  const baseDefs = `<linearGradient id="vol" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="168" y2="0"><stop offset="0" stop-color="#fff6e0" stop-opacity=".18"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".75" stop-color="#1a0f05" stop-opacity=".16"/><stop offset="1" stop-color="#1a0f05" stop-opacity=".36"/></linearGradient>`
    + `<linearGradient id="volv" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="360"><stop offset="0" stop-color="#fff6e0" stop-opacity=".06"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a0f05" stop-opacity=".18"/></linearGradient>`
    + `<filter id="ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="4" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="1.3" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="d" type="saturate" values=".78" result="m"/><feColorMatrix in="m" type="matrix" values="1.02 0 0 0 .01  0 1 0 0 .005  0 0 .92 0 0  0 0 0 1 0"/></filter>`
    + `<filter id="worn" x="0" y="0" width="100%" height="100%"><feColorMatrix type="saturate" values=".45" result="d"/><feComponentTransfer in="d" result="dk"><feFuncR type="linear" slope=".8"/><feFuncG type="linear" slope=".74"/><feFuncB type="linear" slope=".66"/></feComponentTransfer><feTurbulence type="fractalNoise" baseFrequency=".3" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .42 0 0 0 0 .24 0 0 0 0 .1 0 0 0 1.6 -.7" result="rust"/><feComposite in="rust" in2="SourceAlpha" operator="in" result="ri"/><feMerge><feMergeNode in="dk"/><feMergeNode in="ri"/></feMerge></filter>`
    + `<filter id="grey"><feColorMatrix type="saturate" values=".1"/></filter>`
    + `<filter id="poison"><feColorMatrix type="matrix" values=".8 .1 0 0 0  .1 .95 .1 0 .04  0 .1 .7 0 0  0 0 0 1 0"/></filter>`;

  let body = `<g filter="url(#ink)">${parts.join('')}</g>`;
  if (st.poisoned) body = `<g filter="url(#poison)">${body}</g>`;
  if (st.down) body = `<g filter="url(#grey)" opacity=".75">${body}</g>`;
  if (st.invisible) body = `<g opacity=".35">${body}</g>`;

  let vb = '5 8 190 352'; // eng um die Figur (Stab- und Hornspitzen bleiben sichtbar)
  if (opts.crop === 'head') vb = `${f(A.cx - 30)} ${f(A.hc - 33)} 60 60`;
  if (opts.crop === 'bust') vb = `${f(A.cx - 50)} ${f(A.hc - 36)} 100 100`;
  const size = opts.size ? ` width="${opts.size}" height="${opts.crop === 'full' || !opts.crop ? Math.round((opts.size * 352) / 190) : opts.size}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${size}><defs>${baseDefs}${[...defs.values()].join('')}</defs>${body}</svg>`;
}
