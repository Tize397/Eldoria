// Feldnamen und Reichweiten auf dem Kampfraster.
// Spalten heißen A, B, C …, Zeilen 1, 2, 3 … – wie beim Schach. „C5“ = Spalte C, Zeile 5.
import { SQUARE_METERS } from './rules';

export function colName(x: number): string {
  let s = '', n = x;
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

export function cellName(x: number | null, y: number | null): string {
  if (x === null || y === null) return '–';
  return `${colName(x)}${y + 1}`;
}

/** „F6“ → {x: 5, y: 5}; ungültig → null */
export function parseCell(s: string): { x: number; y: number } | null {
  const m = s.trim().toUpperCase().match(/^([A-Z]{1,2})\s*(\d{1,2})$/);
  if (!m) return null;
  let x = 0;
  for (const ch of m[1]) x = x * 26 + (ch.charCodeAt(0) - 64);
  return { x: x - 1, y: parseInt(m[2], 10) - 1 };
}

export interface Reach { melee: number; normal: number; long: number; ranged: boolean; label: string }

const num = (v: string) => parseFloat(v.replace(',', '.'));

/** Reichweite aus Angaben wie „24/96 m“, „Wurf 6/18 m“, „Reichweite 3 m“, „36 m“, „Berührung“. */
export function parseReach(range: string | undefined, opts: { ranged?: boolean; spell?: boolean; name?: string } = {}): Reach {
  const r = (range ?? '').toLowerCase();
  const pair = r.match(/(\d+(?:,\d+)?)\s*\/\s*(\d+(?:,\d+)?)/);
  if (pair) {
    const thrown = r.includes('wurf');
    return { melee: thrown ? SQUARE_METERS : 0, normal: num(pair[1]), long: num(pair[2]), ranged: !thrown || !!opts.ranged, label: thrown ? `Nahkampf oder Wurf ${pair[1]}/${pair[2]} m` : `${pair[1]} m (bis ${pair[2]} m mit Nachteil)` };
  }
  const reach = r.match(/reichweite\s*(\d+(?:,\d+)?)/);
  if (reach) return { melee: num(reach[1]), normal: 0, long: 0, ranged: false, label: `Nahkampf bis ${reach[1]} m` };
  if (r.includes('berührung')) return { melee: SQUARE_METERS, normal: 0, long: 0, ranged: false, label: 'Berührung' };
  const single = r.match(/(\d+(?:,\d+)?)\s*m/);
  if (single) return { melee: 0, normal: num(single[1]), long: num(single[1]), ranged: true, label: `${single[1]} m` };
  // Gegnerangriffe ohne Angabe: am Namen erkennen
  const n = (opts.name ?? '').toLowerCase();
  if (/langbogen/.test(n)) return { melee: 0, normal: 45, long: 180, ranged: true, label: '45/180 m' };
  if (/bogen|armbrust/.test(n)) return { melee: 0, normal: 24, long: 96, ranged: true, label: '24/96 m' };
  if (/schleuder/.test(n)) return { melee: 0, normal: 9, long: 36, ranged: true, label: '9/36 m' };
  if (/wurfspeer|speer|dolch|handaxt|wurf/.test(n) && opts.ranged) return { melee: SQUARE_METERS, normal: 6, long: 18, ranged: false, label: 'Nahkampf oder Wurf 6/18 m' };
  if (opts.ranged) return { melee: 0, normal: 24, long: 96, ranged: true, label: '24/96 m' };
  return { melee: SQUARE_METERS, normal: 0, long: 0, ranged: false, label: 'Nahkampf 1,5 m' };
}

export interface RangeCheck { ok: boolean; mode: 'normal' | 'nachteil'; how: 'Nahkampf' | 'Fernkampf' | 'Wurf'; text: string }

/**
 * Darf aus dieser Entfernung angegriffen werden?
 * Nahkampf: Ziel innerhalb der Nahkampfreichweite. Fernkampf: bis zur normalen Reichweite normal,
 * bis zur maximalen mit Nachteil, darüber hinaus nicht. Fernkampf mit Feind direkt daneben: Nachteil.
 */
export function checkRange(reach: Reach, dist: number, enemyAdjacent: boolean): RangeCheck {
  const m = (v: number) => `${v.toLocaleString('de-DE')} m`;
  if (reach.melee && dist <= reach.melee + 1e-9) return { ok: true, mode: 'normal', how: 'Nahkampf', text: `Nahkampf, Abstand ${m(dist)}` };
  if (reach.normal) {
    const how = reach.melee ? 'Wurf' : 'Fernkampf';
    if (dist > reach.long + 1e-9) return { ok: false, mode: 'normal', how, text: `außer Reichweite (${m(dist)}, max. ${m(reach.long)})` };
    const far = dist > reach.normal + 1e-9;
    const close = enemyAdjacent && !reach.melee;
    const why = [far ? `über ${m(reach.normal)}` : '', close ? 'Feind direkt daneben' : ''].filter(Boolean).join(', ');
    return { ok: true, mode: far || close ? 'nachteil' : 'normal', how, text: `${how}, Abstand ${m(dist)}${why ? ` – Nachteil (${why})` : ''}` };
  }
  return { ok: false, mode: 'normal', how: 'Nahkampf', text: `nicht in Nahkampfreichweite (${m(dist)}, max. ${m(reach.melee || SQUARE_METERS)})` };
}

/** Würfelmodus kombinieren: Vorteil und Nachteil heben sich auf. */
export function combineMode(a: 'normal' | 'vorteil' | 'nachteil', b: 'normal' | 'vorteil' | 'nachteil') {
  if (a === b) return a;
  if (a === 'normal') return b;
  if (b === 'normal') return a;
  return 'normal';
}
