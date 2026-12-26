// Kopf, Haare und Bart. Gezeichnet in Kopf-Einheiten (Schädel ±19 breit, Kinn bei +25) und auf den Körperbau skaliert.
import type { Look } from './render';
import { f, GOLD, inside, layer, mix, shade, type Anchors } from './draw';

const scaled = (A: Anchors, svg: string) => (svg ? `<g transform="translate(${f(A.cx)} ${f(A.hc)}) scale(${A.head}) translate(${f(-A.cx)} ${f(-A.hc)})">${svg}</g>` : '');

interface Shape { jaw: number; chin: number; cheek: number }
const SHAPES: Record<Look['build'], Shape> = {
  mensch: { jaw: 14, chin: 5.2, cheek: 18.4 }, elf: { jaw: 11.6, chin: 3.6, cheek: 17.4 }, zwerg: { jaw: 16, chin: 7, cheek: 19 }, halbling: { jaw: 14, chin: 5, cheek: 18.8 }, ork: { jaw: 17.6, chin: 8.5, cheek: 19.4 },
};

/** Weiche Gesichtsform: lange Frisuren ohne Bart bekommen feinere Kieferlinien. */
function shapeOf(L: Look): Shape & { fine: boolean } {
  const fine = L.beard === 'keiner' && ['lang', 'zopf', 'dutt'].includes(L.hair) && L.build !== 'ork' && L.build !== 'zwerg' && L.horns === 'keine';
  const s = SHAPES[L.build];
  return fine ? { jaw: s.jaw - 1.8, chin: s.chin - 1.2, cheek: s.cheek - 0.6, fine } : { ...s, fine };
}

function facePath(x: number, y: number, s: Shape): string {
  const { jaw: j, chin: c, cheek: k } = s;
  return `<path d="M${f(x - 18.6)},${y - 7} C${f(x - 18.6)},${y - 31.5} ${f(x + 18.6)},${y - 31.5} ${f(x + 18.6)},${y - 7} C${f(x + k + 0.6)},${y + 1} ${f(x + k)},${y + 6} ${f(x + k - 1.6)},${y + 9.5} Q${f(x + j + 0.6)},${y + 16.5} ${f(x + j - 1.6)},${y + 18} Q${f(x + c + 2)},${y + 24.6} ${f(x + c - 0.6)},${y + 25.2} Q${x},${y + 26.4} ${f(x - c + 0.6)},${y + 25.2} Q${f(x - c - 2)},${y + 24.6} ${f(x - j + 1.6)},${y + 18} Q${f(x - j - 0.6)},${y + 16.5} ${f(x - k + 1.6)},${y + 9.5} C${f(x - k)},${y + 6} ${f(x - k - 0.6)},${y + 1} ${f(x - 18.6)},${y - 7}Z"/>`;
}

export function head(L: Look, A: Anchors): string {
  const x = A.cx, y = A.hc;
  const S = shapeOf(L);
  const sk = L.skin;
  const lum = parseInt(sk.slice(1, 3), 16);
  const dk = mix(sk, '#3a140a', 0.42), dk2 = mix(sk, '#1e0a05', 0.66), hi = mix(sk, '#fff3dc', 0.5);
  let o = '';
  // Ohren
  if (L.ears === 'mensch') o += layer([-1, 1].map((d) => `<path d="M${x + d * 17.5},${y - 3} Q${x + d * 23.5},${y - 7} ${x + d * 22.6},${y + 1} Q${x + d * 21.8},${y + 8} ${x + d * 17.4},${y + 9}Z"/>`), sk, 2.6) + [-1, 1].map((d) => `<path d="M${x + d * 19},${y - 1} q${d * 2.6},-1.6 ${d * 2},2.4 q${d * -0.6},3 ${d * -2.2},3.4" fill="none" stroke="${dk}" stroke-width=".9"/>`).join('');
  else o += layer([-1, 1].map((d) => `<path d="M${x + d * 17},${y - 4} Q${x + d * 24},${y - 11} ${x + d * 35},${y - 16} Q${x + d * 28},${y - 1} ${x + d * 17.4},${y + 8.5}Z"/>`), sk, 2.6) + [-1, 1].map((d) => `<path d="M${x + d * 19.5},${y + 3} Q${x + d * 24},${y - 6} ${x + d * 30.5},${y - 12.5}" fill="none" stroke="${dk}" stroke-width="1.1" opacity=".8"/>`).join('');
  const face = facePath(x, y, S);
  o += layer([face], sk, 3);

  // Flächen: Schläfen, Wangen, Kiefer, Augenhöhlen, Stirnlicht
  o += inside(face, `<g filter="url(#soft)">
    <path d="M${x + 19},${y - 14} L${x + 12.5},${y - 4} L${x + 14},${y + 6} L${x + 9},${y + 17} L${x + 3},${y + 27} L${x + 24},${y + 27}Z" fill="${dk}" opacity=".5"/>
    <path d="M${x - 19.5},${y + 3} L${x - 12},${y + 9} L${x - 9.5},${y + 17} L${x - 16},${y + 20}Z" fill="${dk}" opacity=".3"/>
    <ellipse cx="${x - 7.6}" cy="${y - 1}" rx="5.6" ry="3.7" fill="${dk}" opacity=".5"/><ellipse cx="${x + 7.6}" cy="${y - 1}" rx="5.6" ry="3.7" fill="${dk}" opacity=".62"/>
    <ellipse cx="${x - 5}" cy="${y - 15}" rx="9" ry="5" fill="${hi}" opacity=".5"/>
    <ellipse cx="${x - 11}" cy="${y + 6.5}" rx="4" ry="2.4" fill="${hi}" opacity=".5"/>
    <ellipse cx="${x - 1}" cy="${y + 22.4}" rx="3.4" ry="1.6" fill="${hi}" opacity=".4"/>
    <path d="M${x - 5},${y + 19.4} Q${x},${y + 21} ${x + 5},${y + 19.4}" stroke="${dk}" stroke-width="2.4" fill="none" opacity=".6"/>
    <path d="M${x + 1.8},${y - 3} L${x + 4.6},${y + 9} L${x + 1},${y + 11} L${x + 0.8},${y}Z" fill="${dk}" opacity=".75"/>
    <ellipse cx="${x - 12}" cy="${y + 8.5}" rx="4.4" ry="2.4" fill="#b8402e" opacity="${S.fine ? 0.24 : 0.14}"/><ellipse cx="${x + 11.5}" cy="${y + 8.5}" rx="4" ry="2.4" fill="#b8402e" opacity="${S.fine ? 0.24 : 0.14}"/>
  </g>`);

  // Augen: Mandelform, Lidfalte, Iris halb unter dem Oberlid
  const grim = L.expression === 'grimmig', smile = L.expression === 'laecheln';
  const open = grim ? 2.2 : S.fine ? 3.2 : 2.7;
  const eye = (d: number) => {
    const ex = x + d * 7.6, ey = y + 0.4;
    const top = `M${f(ex - d * 4.1)},${f(ey + 0.8)} Q${f(ex - d * 1.6)},${f(ey - open)} ${f(ex + d * 1.2)},${f(ey - open + 0.3)} Q${f(ex + d * 3.6)},${f(ey - open + 1.2)} ${f(ex + d * 4.5)},${f(ey - (S.fine ? 0.7 : 0.1))}`;
    const shape = `<path d="${top} Q${f(ex + d * 1.2)},${f(ey + (smile ? 1.7 : 2.4))} ${f(ex - d * 4.1)},${f(ey + 0.8)}Z"/>`;
    return `<g fill="#ece4d6">${shape}</g>` + inside(shape, `<circle cx="${f(ex)}" cy="${f(ey - 0.2)}" r="2.35" fill="${mix(L.eyes, '#0a0604', 0.45)}"/><circle cx="${f(ex)}" cy="${f(ey)}" r="1.8" fill="${L.eyes}"/><circle cx="${f(ex)}" cy="${f(ey - 0.2)}" r=".95" fill="#0c0704"/><rect x="${f(ex - 6)}" y="${f(ey - open - 0.4)}" width="12" height="1.5" fill="#20100a" opacity=".38"/>`)
      + `<circle cx="${f(ex - 0.8)}" cy="${f(ey - 1)}" r=".55" fill="#fff" opacity=".95"/><path d="${top}" fill="none" stroke="#1d0f08" stroke-width="${S.fine ? 1.35 : 1.05}" stroke-linecap="round"/>`
      + (S.fine ? `<path d="M${f(ex + d * 4.3)},${f(ey - 0.6)} l${d * 1.5},-1.1" stroke="#1d0f08" stroke-width=".9" stroke-linecap="round"/>` : '')
      + `<path d="M${f(ex - d * 3.6)},${f(ey - open + 0.2)} Q${f(ex)},${f(ey - open - 2)} ${f(ex + d * 4)},${f(ey - open + 0.6)}" fill="none" stroke="${dk2}" stroke-width=".7" opacity=".65"/><path d="M${f(ex - d * 2.8)},${f(ey + 2.6)} Q${f(ex + d * 0.6)},${f(ey + 3.6)} ${f(ex + d * 3.6)},${f(ey + 2)}" fill="none" stroke="${dk2}" stroke-width=".6" opacity=".45"/>`;
  };
  o += eye(-1) + eye(1);
  // Brauen: gefüllte, zum Ende schmaler werdende Form
  const brow = mix(L.hair === 'glatze' && L.beard === 'keiner' ? dk2 : L.hairColor, '#1c100a', 0.35);
  const bi = grim ? 2.4 : smile ? -0.6 : 0.3, th = S.fine ? 1.3 : 2.1;
  o += [-1, 1].map((d) => `<path d="M${f(x + d * 3.2)},${f(y - 5.4 + bi)} Q${f(x + d * 8)},${f(y - 8.6 + bi * 0.25)} ${f(x + d * 13.4)},${f(y - 5 - (grim ? 1.4 : 0))} Q${f(x + d * 8.4)},${f(y - 6.9 + bi * 0.3 + th * 0.4)} ${f(x + d * 3.4)},${f(y - 5.4 + bi + th)}Z" fill="${brow}"/>`).join('');
  if (grim) o += `<path d="M${x - 1.4},${y - 6.5} l.3,3.4 M${x + 1.5},${y - 6.3} l-.3,3" stroke="${dk2}" stroke-width=".8" stroke-linecap="round" opacity=".7"/>`;
  // Nase
  const nw = L.build === 'ork' ? 5 : L.build === 'zwerg' || L.build === 'halbling' ? 4.3 : S.fine ? 2.9 : 3.5;
  o += `<g filter="url(#soft)"><path d="M${x - 0.7},${y - 3} L${x - 0.9},${y + 7}" stroke="${hi}" stroke-width="1.6" opacity=".8"/></g><ellipse cx="${x - 0.8}" cy="${y + 8}" rx="1.3" ry="1" fill="${hi}" opacity=".6"/>`
    + `<g fill="none" stroke="${dk2}" stroke-linecap="round"><path d="M${f(x - nw)},${y + 9.6} Q${f(x - nw - 0.6)},${y + 7.4} ${f(x - nw + 1)},${y + 7}" stroke-width=".8" opacity=".75"/><path d="M${f(x + nw)},${y + 9.6} Q${f(x + nw + 0.6)},${y + 7.4} ${f(x + nw - 1)},${y + 7}" stroke-width=".95"/><path d="M${f(x - nw + 1)},${y + 10.3} Q${x},${y + 11.6} ${f(x + nw - 1)},${y + 10.3}" stroke-width=".9"/></g><ellipse cx="${f(x - nw * 0.5)}" cy="${y + 10}" rx="1" ry=".55" fill="#2a100a" opacity=".75"/><ellipse cx="${f(x + nw * 0.5)}" cy="${y + 10}" rx="1" ry=".55" fill="#2a100a" opacity=".85"/>`;
  // Mund mit Ober- und Unterlippe
  const c = smile ? -1.3 : grim ? 0.9 : 0, mw = S.fine ? 4.9 : 5.8, my = y + 16;
  const lip = lum > 0x90 ? mix(sk, '#9c3b30', S.fine ? 0.62 : 0.4) : mix(sk, '#5a1c1c', 0.45);
  o += `<path d="M${f(x - mw)},${f(my + c)} Q${f(x - 2.4)},${f(my - 1.8)} ${x},${f(my - 1.1)} Q${f(x + 2.4)},${f(my - 1.8)} ${f(x + mw)},${f(my + c)} Q${x},${f(my + 0.9 - c * 0.4)} ${f(x - mw)},${f(my + c)}Z" fill="${mix(lip, '#2a0d0a', 0.28)}"/><path d="M${f(x - mw + 0.9)},${f(my + c + 0.1)} Q${x},${f(my + 1 - c * 0.4)} ${f(x + mw - 0.9)},${f(my + c + 0.1)} Q${f(x + 2)},${f(my + 3.1)} ${x},${f(my + 3.1)} Q${f(x - 2)},${f(my + 3.1)} ${f(x - mw + 0.9)},${f(my + c + 0.1)}Z" fill="${lip}"/><path d="M${f(x - mw - 0.5)},${f(my + c)} Q${x},${f(my + 0.9 - c * 0.5)} ${f(x + mw + 0.5)},${f(my + c)}" fill="none" stroke="#35110b" stroke-width=".95" stroke-linecap="round"/><path d="M${x - 1.8},${f(my + 2)} q1.6,.6 3.2,0" stroke="${hi}" stroke-width=".7" fill="none" opacity=".55"/>`;
  if (smile) o += `<path d="M${x - 7.6},${y + 12.4} q-1.4,2.2 -.4,4.2 M${x + 7.6},${y + 12.4} q1.4,2.2 .4,4.2" stroke="${dk}" stroke-width=".8" fill="none" stroke-linecap="round"/>`;
  else if (!S.fine) o += `<path d="M${x - 5.4},${y + 10.4} Q${x - 8},${y + 13} ${x - 8.2},${y + 15.6} M${x + 5.4},${y + 10.4} Q${x + 8},${y + 13} ${x + 8.2},${y + 15.6}" stroke="${dk}" stroke-width=".8" fill="none" stroke-linecap="round" opacity=".7"/>`;
  if (L.build === 'ork') o += [-1, 1].map((d) => `<path d="M${x + d * 7},${y + 17.4} Q${x + d * 7.8},${y + 12.6} ${x + d * 6.4},${y + 10.4} Q${x + d * 4.6},${y + 13} ${x + d * 4.4},${y + 17.2}Z" fill="#e9dfc4" stroke="#4a3a22" stroke-width=".7"/>`).join('');
  if (L.scar) o += `<path d="M${x + 5.5},${y - 13} Q${x + 8.4},${y - 4} ${x + 11},${y + 8}" stroke="${mix(sk, '#7c2a20', 0.6)}" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M${x + 5},${y - 12.6} Q${x + 7.8},${y - 4} ${x + 10.4},${y + 7.6}" stroke="${hi}" stroke-width=".6" fill="none" opacity=".8"/>`;
  if (L.warpaint) o += inside(face, `<g fill="#28476a" opacity=".78"><path d="M${x - 20},${y + 3.6} L${x - 5.5},${y + 4.4} L${x - 6.5},${y + 6.4} L${x - 20},${y + 6.6}Z M${x - 20},${y + 8.6} L${x - 7},${y + 8.2} L${x - 8},${y + 10} L${x - 20},${y + 11.6}Z M${x + 20},${y + 3.6} L${x + 5.5},${y + 4.4} L${x + 6.5},${y + 6.4} L${x + 20},${y + 6.6}Z M${x + 20},${y + 8.6} L${x + 7},${y + 8.2} L${x + 8},${y + 10} L${x + 20},${y + 11.6}Z"/><path d="M${x - 1.2},${y - 24} L${x + 1.2},${y - 24} L${x + 0.6},${y - 9} L${x - 0.6},${y - 9}Z"/></g>`);
  return scaled(A, o);
}

// ---------- Haare ----------

/** Haarform mit einzelnen Strähnen: Linien laufen dem Fall der Haare nach und werden auf die Form beschnitten. */
function hairMass(shape: string, col: string, lines: string[], sheen = ''): string {
  const dark = mix(col, '#120a05', 0.5), light = mix(col, '#fff0cf', 0.32);
  return layer([shape], col, 2.6) + inside(shape, `<g fill="none" stroke-linecap="round">${lines.map((d, i) => `<path d="${d}" stroke="${i % 3 === 1 ? light : dark}" stroke-width="${i % 3 === 1 ? 0.8 : 1}" opacity="${i % 3 === 1 ? 0.6 : 0.55}"/>`).join('')}</g>${sheen ? `<g filter="url(#soft)"><path d="${sheen}" fill="none" stroke="${light}" stroke-width="3.2" opacity=".55"/></g>` : ''}`);
}

/** Büschelige Kontur: verbindet Punkte mit leicht gebogenen Kanten statt harter Zacken. */
function tufts(pts: number[][], x: number, y: number, k = 0.22): string {
  return pts.map(([a, b], i) => {
    if (!i) return `M${f(x + a)},${f(y + b)}`;
    const [pa, pb] = pts[i - 1], dx = a - pa, dy = b - pb, sgn = i % 2 ? 1 : 0.35;
    return `Q${f(x + pa + dx * 0.5 - dy * k * sgn)},${f(y + pb + dy * 0.5 + dx * k * sgn)} ${f(x + a)},${f(y + b)}`;
  }).join(' ') + 'Z';
}

/** Strähnen vom Scheitel fächerförmig zum Haaransatz. */
const fan = (px: number, py: number, x: number, y: number, n: number, w: number, drop: number) =>
  Array.from({ length: n }, (_, i) => { const t = (i / (n - 1)) * 2 - 1; return `M${f(px + t * 2)},${f(py)} Q${f(x + t * (w + 3))},${f(y - 25 + Math.abs(t) * 7)} ${f(x + t * w * 1.08)},${f(y + drop * (0.3 + Math.abs(t)))}`; });

export function hairBack(L: Look, A: Anchors): string {
  const x = A.cx, y = A.hc, s = y + (A.shoulderY - y) / A.head;
  const c = mix(L.hairColor, '#120a05', 0.3);
  if (L.hair === 'lang') {
    const d = `<path d="M${x - 21},${y - 10} C${x - 29},${y + 14} ${x - 28},${s + 4} ${x - 31},${s + 27} Q${x - 27},${s + 37} ${x - 22},${s + 32} Q${x - 16},${s + 43} ${x - 9},${s + 34} L${x + 9},${s + 34} Q${x + 16},${s + 43} ${x + 22},${s + 32} Q${x + 27},${s + 37} ${x + 31},${s + 27} C${x + 28},${s + 4} ${x + 29},${y + 14} ${x + 21},${y - 10}Z"/>`;
    return scaled(A, hairMass(d, c, Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return `M${f(x + t * 21)},${y - 6} Q${f(x + t * 27)},${y + 20} ${f(x + t * 28)},${s + 36}`; })));
  }
  if (L.hair === 'wild') return scaled(A, hairMass(`<path d="M${x - 20},${y - 10} Q${x - 30},${y + 2} ${x - 27},${y + 13} L${x - 23},${y + 11} L${x - 25},${y + 24} L${x - 16},${y + 17} L${x + 16},${y + 17} L${x + 25},${y + 24} L${x + 23},${y + 11} L${x + 27},${y + 13} Q${x + 30},${y + 2} ${x + 20},${y - 10}Z"/>`, c, []));
  if (L.hair === 'locken') return scaled(A, layer([[-25, 2, 7], [-26, 12, 7], [-21, 20, 6.5], [25, 2, 7], [26, 12, 7], [21, 20, 6.5], [-14, 22, 6], [14, 22, 6]].map(([a, b, r]) => `<circle cx="${x + a}" cy="${y + b}" r="${r}"/>`), c, 2.6));
  return '';
}

export function hairFront(L: Look, A: Anchors): string {
  const x = A.cx, y = A.hc, s = y + (A.shoulderY - y) / A.head;
  const col = L.hairColor;
  const sheen = `M${x - 14},${y - 19} Q${x - 4},${y - 27} ${x + 9},${y - 23}`;
  const cap = (hairline: string) => `<path d="M${x - 19.6},${y - 1} C${x - 23.5},${y - 35.5} ${x + 23.5},${y - 35.5} ${x + 19.6},${y - 1} ${hairline}Z"/>`;
  switch (L.hair) {
    case 'glatze':
      return scaled(A, `<g filter="url(#soft)"><ellipse cx="${x - 6}" cy="${y - 20}" rx="7" ry="3" fill="#fff" opacity=".45"/></g><path d="M${x - 9},${y - 11.5} q9,-2 18,0 M${x - 8},${y - 14.5} q8,-1.8 16,0" stroke="${mix(L.skin, '#3a140a', 0.45)}" stroke-width=".6" fill="none" opacity=".6"/>`);
    case 'kurz':
      return scaled(A, hairMass(cap(`L${x + 18.6},${y + 5} L${x + 17},${y + 1} L${x + 16.6},${y - 7} L${x + 14.4},${y - 12} L${x + 11.6},${y - 11} L${x + 8.6},${y - 15.4} L${x + 5},${y - 12.6} L${x + 0.6},${y - 16.4} L${x - 4},${y - 12.8} L${x - 8.4},${y - 15.4} L${x - 12.6},${y - 11} L${x - 16.4},${y - 9} L${x - 17},${y + 1} L${x - 18.6},${y + 5}`), col, fan(x - 5, y - 29, x, y, 19, 19, -7), sheen));
    case 'lang': {
      const lock = (d: number) => `<path d="M${x + d * 3},${y - 25} C${x + d * 20},${y - 27} ${x + d * 23},${y - 8} ${x + d * 22.4},${y + 8} C${x + d * 22},${y + 22} ${x + d * 27},${s + 2} ${x + d * 22},${s + 19} Q${x + d * 18},${s + 11} ${x + d * 17},${s + 21} C${x + d * 12.6},${s + 4} ${x + d * 18.6},${y + 14} ${x + d * 16.6},${y + 1} C${x + d * 15.6},${y - 9} ${x + d * 9},${y - 14} ${x - d * 2},${y - 20}Z"/>`;
      const l2 = (d: number) => Array.from({ length: 7 }, (_, i) => `M${f(x + d * (1 + i))},${y - 26} C${f(x + d * (13 + i * 1.3))},${y - 21 - i * 0.6} ${f(x + d * (16 + i))},${y - 4} ${f(x + d * (17 + i * 0.9))},${y + 9} S${f(x + d * (18 + i * 1.1))},${s} ${f(x + d * (18 + i))},${s + 20}`);
      return scaled(A, hairMass(lock(1), col, l2(1)) + hairMass(lock(-1), col, l2(-1), `M${x - 5},${y - 23} Q${x - 17},${y - 20} ${x - 18.6},${y - 5}`));
    }
    case 'zopf': {
      const seg = Array.from({ length: 7 }, (_, i) => ({ cx: x + 19 + Math.sin(i * 0.5) * 3 - i * 0.5, cy: y + 17 + i * 7.4, r: 6.6 - i * 0.42 }));
      const plait = seg.map((g, i) => `<path d="M${f(g.cx)},${f(g.cy - 4.6)} C${f(g.cx + g.r + 2)},${f(g.cy - 4)} ${f(g.cx + g.r)},${f(g.cy + 4)} ${f(g.cx)},${f(g.cy + 6)} C${f(g.cx - g.r)},${f(g.cy + 4)} ${f(g.cx - g.r - 2)},${f(g.cy - 4)} ${f(g.cx)},${f(g.cy - 4.6)}Z"${i % 2 ? ' opacity=".999"' : ''}/>`);
      const e = seg[6];
      const lines = seg.map((g) => `<path d="M${f(g.cx - g.r)},${f(g.cy - 2)} Q${f(g.cx)},${f(g.cy + 5)} ${f(g.cx + g.r * 0.8)},${f(g.cy - 3)} M${f(g.cx - g.r * 0.6)},${f(g.cy + 1)} Q${f(g.cx)},${f(g.cy + 4)} ${f(g.cx + g.r * 0.5)},${f(g.cy + 1)}"/>`).join('');
      return scaled(A, layer([...plait, `<path d="M${f(e.cx - 3)},${f(e.cy + 7)} Q${f(e.cx - 5)},${f(e.cy + 15)} ${f(e.cx)},${f(e.cy + 20)} Q${f(e.cx + 5)},${f(e.cy + 15)} ${f(e.cx + 3)},${f(e.cy + 7)}Z"/>`], col, 2.4) + `<g fill="none" stroke="${mix(col, '#120a05', 0.5)}" stroke-width="1" opacity=".7">${lines}</g><rect x="${f(e.cx - 3.4)}" y="${f(e.cy + 5)}" width="6.8" height="3.4" rx="1.4" fill="${GOLD}" stroke="#4a3212" stroke-width=".6"/>`
        + hairMass(cap(`Q${x + 20.6},${y + 10} ${x + 20},${y + 18} Q${x + 16},${y + 8} ${x + 16.6},${y - 3} Q${x + 12},${y - 14} ${x - 5},${y - 17.4} Q${x - 14},${y - 12} ${x - 17},${y + 1}`), col, Array.from({ length: 13 }, (_, i) => `M${f(x - 6 - i * 0.9)},${f(y - 17 + i * 1.1)} Q${f(x + 4)},${f(y - 31 + i * 1.4)} ${f(x + 21)},${f(y + 4 - i)}`), sheen));
    }
    case 'dutt':
      return scaled(A, hairMass(`<path d="M${x - 9},${y - 28} C${x - 13},${y - 42} ${x + 13},${y - 42} ${x + 9},${y - 28} Q${x},${y - 23} ${x - 9},${y - 28}Z"/>`, col, [`M${x - 8},${y - 29} Q${x - 4},${y - 41} ${x + 7},${y - 34}`, `M${x - 6},${y - 27} Q${x + 1},${y - 38} ${x + 8},${y - 30}`, `M${x - 9},${y - 33} Q${x},${y - 28} ${x + 9},${y - 33}`])
        + hairMass(cap(`Q${x + 18.4},${y + 6} ${x + 17.4},${y + 9} L${x + 16.8},${y - 4} Q${x + 11},${y - 15.6} ${x},${y - 16.6} Q${x - 11},${y - 15.6} ${x - 16.8},${y - 4} L${x - 17.4},${y + 9} Q${x - 18.4},${y + 6} ${x - 19.6},${y - 1}`), col, Array.from({ length: 15 }, (_, i) => { const t = (i / 14) * 2 - 1; return `M${f(x + t * 18)},${f(y - 16 + Math.abs(t) * 14)} Q${f(x + t * 19)},${f(y - 24)} ${f(x + t * 5)},${y - 30}`; }), sheen));
    case 'irokese':
      return scaled(A, `<path d="M${x - 18},${y - 8} C${x - 19},${y - 30} ${x + 19},${y - 30} ${x + 18},${y - 8} Q${x + 10},${y - 17} ${x},${y - 16} Q${x - 10},${y - 17} ${x - 18},${y - 8}Z" fill="${col}" opacity=".32"/>`
        + hairMass(`<path d="M${x - 5.5},${y - 13} L${x - 7.6},${y - 25} L${x - 9.6},${y - 34} L${x - 5.4},${y - 32} L${x - 5},${y - 42} L${x - 0.6},${y - 36} L${x + 2.6},${y - 45} L${x + 4.6},${y - 35.6} L${x + 9.4},${y - 38} L${x + 7.4},${y - 26} L${x + 5.5},${y - 13} Q${x},${y - 9} ${x - 5.5},${y - 13}Z"/>`, col, Array.from({ length: 9 }, (_, i) => `M${f(x - 4 + i)},${y - 12} Q${f(x - 5.5 + i * 1.4)},${y - 26} ${f(x - 8.6 + i * 2.2)},${y - 41}`)));
    case 'wild':
      return scaled(A, hairMass(`<path d="${tufts([[-19.4, 8], [-21, -1], [-27, 1], [-22.6, -8], [-28, -11], [-22, -17], [-25, -25], [-16.6, -24], [-15, -33], [-7.6, -28], [-3, -36], [2.6, -30], [9, -35.6], [12.6, -27.6], [20.6, -28], [19.4, -20], [27, -16], [22.4, -9], [27, -1], [21, 0], [19.4, 8], [17, -4], [15, -11], [10.6, -8.6], [7.6, -15.4], [2, -9.4], [-2, -15.4], [-7.6, -9.8], [-11, -14.4], [-16.4, -5]], x, y)}"/>`, col, [...fan(x - 2, y - 28, x, y, 17, 23, -9), ...[-22, -14, -5, 5, 14, 22].map((a) => `M${x + a * 0.4},${y - 20} Q${x + a * 0.8},${y - 26} ${x + a * 1.1},${y - 31 + Math.abs(a) * 0.6}`)], sheen));
    case 'locken': {
      const curls = [[-20, 3, 5.4], [-22, -5, 6], [-21, -14, 6.4], [-16, -22, 6.6], [-8, -27, 6.8], [1, -29, 7], [10, -27, 6.8], [17, -21, 6.6], [21.6, -13, 6.4], [22, -4, 6], [20, 4, 5.2], [-12, -16, 5.6], [-4, -18, 5.8], [5, -18, 5.8], [13, -15, 5.6]];
      return scaled(A, layer([...curls.map(([a, b, r]) => `<circle cx="${x + a}" cy="${y + b}" r="${r}"/>`), `<path d="M${x - 19},${y - 10} C${x - 20},${y - 31} ${x + 20},${y - 31} ${x + 19},${y - 10} Q${x},${y - 20} ${x - 19},${y - 10}Z"/>`], col, 2.6)
        + `<g fill="none" stroke-linecap="round">${curls.map(([a, b, r], i) => `<path d="M${f(x + a - r * 0.6)},${f(y + b + r * 0.3)} A${f(r * 0.62)},${f(r * 0.62)} 0 1 1 ${f(x + a + r * 0.35)},${f(y + b + r * 0.45)} A${f(r * 0.34)},${f(r * 0.34)} 0 1 1 ${f(x + a - r * 0.1)},${f(y + b - r * 0.12)}" stroke="${i % 2 ? mix(col, '#fff0cf', 0.28) : mix(col, '#120a05', 0.45)}" stroke-width="1" opacity=".7"/>`).join('')}</g>`);
    }
    default:
      return '';
  }
}

// ---------- Bart ----------

export function beardLayer(L: Look, A: Anchors): string {
  const x = A.cx, y = A.hc, col = L.hairColor;
  const S = shapeOf(L);
  const lips = `<path d="M${x - 4.4},${y + 16.6} Q${x},${y + 15.6} ${x + 4.4},${y + 16.6} Q${x},${y + 20} ${x - 4.4},${y + 16.6}Z" fill="${mix(L.skin, '#9c3b30', 0.45)}"/><path d="M${x - 5},${y + 16.4} Q${x},${y + 17.2} ${x + 5},${y + 16.4}" fill="none" stroke="#35110b" stroke-width=".95" stroke-linecap="round"/>`;
  const stache = (w: number) => hairMass(`<path d="M${x},${y + 11.4} Q${x - 4},${y + 10.6} ${x - 7},${y + 13.4} Q${x - w * 0.8},${y + 16.6} ${x - w},${y + 15.4} Q${x - 8},${y + 19.6} ${x - 3},${y + 16.2} Q${x},${y + 14.8} ${x + 3},${y + 16.2} Q${x + 8},${y + 19.6} ${x + w},${y + 15.4} Q${x + w * 0.8},${y + 16.6} ${x + 7},${y + 13.4} Q${x + 4},${y + 10.6} ${x},${y + 11.4}Z"/>`, col, [-1, 1].flatMap((d) => [0, 1, 2].map((i) => `M${x + d * (0.6 + i)},${y + 12 + i * 0.4} Q${x + d * (5 + i)},${y + 13.4 + i} ${x + d * (w - 1)},${y + 16.4}`)));
  const j = S.jaw;
  const mass = (len: number, tip: string) => `<path d="M${x - 18.6},${y - 2} Q${f(x - j - 5.4)},${y + 12} ${f(x - j - 1.4)},${y + 20} ${tip} ${f(x + j + 1.4)},${y + 20} Q${f(x + j + 5.4)},${y + 12} ${x + 18.6},${y - 2} L${x + 15.6},${y + 6} Q${x + 13},${y + 13} ${x + 8},${y + 12.4} Q${x},${y + 10.4} ${x - 8},${y + 12.4} Q${x - 13},${y + 13} ${x - 15.6},${y + 6}Z"/>${len ? '' : ''}`;
  const fall = (len: number, n: number) => Array.from({ length: n }, (_, i) => { const t = (i / (n - 1)) * 2 - 1; return `M${f(x + t * 17)},${f(y + 12 - Math.abs(t) * 11 + (1 - Math.abs(t)) * 8)} Q${f(x + t * 18)},${f(y + 16 + len * 0.4)} ${f(x + t * 6)},${f(y + 22 + len)}`; });
  switch (L.beard) {
    case 'stoppeln':
      return scaled(A, inside(facePath(x, y, S), `<g filter="url(#soft)"><path d="M${x - 20},${y + 2} L${x - 14},${y + 9} Q${x - 8},${y + 11} ${x},${y + 11.4} Q${x + 8},${y + 11} ${x + 14},${y + 9} L${x + 20},${y + 2} L${x + 20},${y + 28} L${x - 20},${y + 28}Z" fill="${mix(col, '#1a120c', 0.4)}" opacity=".34"/></g><g fill="${mix(col, '#120a05', 0.5)}" opacity=".5">${Array.from({ length: 70 }, (_, i) => { const a = ((i * 37) % 71) / 71 * 2 - 1, b = ((i * 23) % 67) / 67; return `<circle cx="${f(x + a * 16)}" cy="${f(y + 11 + b * 14 - Math.abs(a) * 5)}" r=".32"/>`; }).join('')}</g>`) + lips);
    case 'schnurrbart':
      return scaled(A, stache(13));
    case 'kinnbart':
      return scaled(A, hairMass(`<path d="M${x - 6.4},${y + 20} Q${x - 7},${y + 27} ${x - 2.6},${y + 33} L${x},${y + 36} L${x + 2.6},${y + 33} Q${x + 7},${y + 27} ${x + 6.4},${y + 20} Q${x},${y + 22.6} ${x - 6.4},${y + 20}Z"/>`, col, Array.from({ length: 7 }, (_, i) => `M${x - 6 + i * 2},${y + 20} Q${x - 6 + i * 2},${y + 28} ${x - 1.5 + i * 0.5},${y + 36}`)) + stache(9.6) + lips);
    case 'vollbart':
      return scaled(A, hairMass(mass(16, `L${x - 13},${y + 30} L${x - 9.4},${y + 29.4} L${x - 6.4},${y + 36} L${x - 3},${y + 34} L${x + 0.6},${y + 39} L${x + 3.6},${y + 34} L${x + 7},${y + 35.6} L${x + 9.4},${y + 29.4} L${x + 13},${y + 30} L`), col, fall(16, 21)) + lips + stache(10.4));
    case 'zwergenbart': {
      const Lb = 56;
      return scaled(A, hairMass(mass(Lb, `C${x - 20},${y + 34} ${x - 15},${y + 46} ${x - 9},${y + Lb} L${x - 6},${y + Lb - 3} L${x},${y + Lb + 11} L${x + 6},${y + Lb - 3} L${x + 9},${y + Lb} C${x + 15},${y + 46} ${x + 20},${y + 34}`), col, fall(Lb - 14, 25)) + lips + stache(13)
        + layer([-1, 1].flatMap((d) => [0, 1, 2, 3].map((i) => `<ellipse cx="${x + d * (11.6 - i * 0.7)}" cy="${y + 28 + i * 6}" rx="${3.8 - i * 0.3}" ry="3.8"/>`)), shade(col, 0.05), 2) + [-1, 1].map((d) => `<rect x="${x + d * 9 - 3}" y="${y + 50}" width="6" height="3.6" rx="1.2" fill="${GOLD}" stroke="#4a3212" stroke-width=".6"/>`).join('') + `<rect x="${x - 6}" y="${y + 43}" width="12" height="4.6" rx="1.6" fill="${GOLD}" stroke="#4a3212" stroke-width=".7"/><path d="M${x - 5},${y + 44.4} h9" stroke="#fff3cf" stroke-width=".7" opacity=".7"/>`);
    }
    default:
      return '';
  }
}
