// Taktikregeln auf dem Raster: Sichtlinie, Deckung, Licht, Zustände, Flächen.
import type { Ability, Campaign, Character, Combat, CombatUnit, RollMode } from './types';
import { TERRAIN, type Terrain } from './arenas';
import { SQUARE_METERS } from './rules';

/** Gelände, durch das man nicht hindurchsehen kann. */
const OPAQUE = new Set<Terrain>(['wand', 'fels', 'zelt', 'saeule', 'statue']);
/** Dreiviertel-Deckung (+5 RK) bzw. halbe Deckung (+2 RK) auf der Schusslinie. */
const COVER5 = new Set<Terrain>(['baum', 'stand']);
const COVER2 = new Set<Terrain>(['tisch', 'fass', 'kiste', 'grab', 'altar', 'brunnen', 'erz', 'boot', 'gitter']);

export interface Sight { visible: boolean; cover: 0 | 2 | 5; why: string }

type P = { x: number; y: number };

function cellsOnLine(a: P, b: P, off: number): P[] {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ox = (-dy / len) * off, oy = (dx / len) * off;
  const n = Math.ceil(len * 6);
  const seen = new Set<string>();
  const out: P[] = [];
  for (let i = 1; i < n; i++) {
    const x = Math.floor(a.x + 0.5 + ox + (dx * i) / n), y = Math.floor(a.y + 0.5 + oy + (dy * i) / n);
    const k = `${x},${y}`;
    if (seen.has(k) || (x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    seen.add(k);
    out.push({ x, y });
  }
  return out;
}

/** Sichtlinie von Feldmitte zu Feldmitte; leicht versetzte Linien zählen zugunsten des Schützen. */
export function sightLine(cb: Pick<Combat, 'obstacles' | 'units'>, a: P, b: P, alive: (u: CombatUnit) => boolean = (u) => u.hp > 0): Sight {
  if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1) return { visible: true, cover: 0, why: '' };
  const map = new Map(cb.obstacles.map((o) => [`${o.x},${o.y}`, (o.t ?? 'wand') as Terrain]));
  let best: Sight = { visible: false, cover: 5, why: 'keine Sichtlinie' };
  for (const off of [0, 0.28, -0.28]) {
    let cover: 0 | 2 | 5 = 0, why = '', blocked = false;
    for (const c of cellsOnLine(a, b, off)) {
      const t = map.get(`${c.x},${c.y}`);
      if (t && OPAQUE.has(t)) { blocked = true; break; }
      if (t && COVER5.has(t) && cover < 5) { cover = 5; why = TERRAIN[t].label; }
      else if (t && COVER2.has(t) && cover < 2) { cover = 2; why = TERRAIN[t].label; }
      else if (cover < 2 && cb.units.some((u) => u.x === c.x && u.y === c.y && alive(u))) { cover = 2; why = 'andere Figur im Weg'; }
    }
    if (blocked) continue;
    if (!best.visible || cover < best.cover) best = { visible: true, cover, why };
    if (best.visible && best.cover === 0) break;
  }
  if (best.visible && best.cover < 2 && map.get(`${b.x},${b.y}`) === 'busch') return { visible: true, cover: 2, why: 'Gebüsch' };
  return best;
}

// ---------- Licht ----------

export const LIGHT_BRIGHT = 6; // Meter helles Licht um Fackelträger
export const LIGHT_DIM = 12; // Meter Dämmerlicht
export const DARKVISION = 18;

export const hasDarkvision = (ch: Pick<Character, 'traits'>) => ch.traits.some((t) => t.name === 'Dunkelsicht');

const meters = (a: P, b: P) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * SQUARE_METERS;

/** Kann mindestens ein Held dieses Feld sehen? Bei Helligkeit immer; im Dunkeln braucht es Licht oder Dunkelsicht. */
export function litForHeroes(c: Pick<Campaign, 'characters' | 'light'>, cb: Combat, x: number, y: number): boolean {
  if (!cb.dark) return true;
  const p = { x, y };
  if (cb.obstacles.some((o) => o.t === 'feuer' && meters(o, p) <= LIGHT_DIM)) return true;
  return cb.units.some((u) => {
    if (u.side === 'enemy' || u.x === null || u.y === null) return false;
    const d = meters({ x: u.x, y: u.y }, p);
    if (d <= SQUARE_METERS + 1e-9) return true;
    if (c.light && d <= LIGHT_DIM) return true;
    const ch = u.characterId ? c.characters.find((h) => h.id === u.characterId) : undefined;
    return !!ch && hasDarkvision(ch) && d <= DARKVISION;
  });
}

// ---------- Zustände ----------

const HELPLESS = new Set(['Betäubt', 'Gelähmt', 'Handlungsunfähig', 'Versteinert', 'Bewusstlos', 'Schlafend']);
const ROOTED = new Set(['Festgesetzt', 'Gepackt', 'Gelähmt', 'Betäubt', 'Versteinert', 'Bewusstlos', 'Schlafend']);
const EASY = new Set(['Betäubt', 'Blind', 'Festgesetzt', 'Gelähmt', 'Versteinert', 'Bewusstlos', 'Schlafend']);
const CLUMSY = new Set(['Blind', 'Festgesetzt', 'Vergiftet', 'Verängstigt', 'Liegend']);

export const helpless = (conds: string[]) => conds.find((x) => HELPLESS.has(x));
export const rooted = (conds: string[]) => conds.find((x) => ROOTED.has(x));

export interface ModeReason { mode: RollMode; pro: string[]; contra: string[]; autoCrit: boolean }

/** Vorteil und Nachteil aus Zuständen und kurzen Wirkungen. Beides zusammen hebt sich auf. */
export function conditionMode(a: { conds: string[]; unit: CombatUnit }, t: { conds: string[]; unit: CombatUnit }, melee: boolean): Omit<ModeReason, 'mode'> {
  const pro: string[] = [], contra: string[] = [];
  a.conds.forEach((x) => { if (CLUMSY.has(x)) contra.push(`${a.unit.name} ist ${x.toLowerCase()}`); });
  if (a.conds.includes('Unsichtbar')) pro.push(`${a.unit.name} ist unsichtbar`);
  if (a.conds.includes('Versteckt')) pro.push(`${a.unit.name} greift aus dem Versteck an`);
  if (a.unit.rattled) contra.push(`${a.unit.name} ist abgelenkt`);
  t.conds.forEach((x) => { if (EASY.has(x)) pro.push(`${t.unit.name} ist ${x.toLowerCase()}`); });
  if (t.conds.includes('Liegend')) (melee ? pro : contra).push(`${t.unit.name} liegt am Boden`);
  if (t.conds.includes('Unsichtbar')) contra.push(`${t.unit.name} ist unsichtbar`);
  if (t.unit.dodging && !helpless(t.conds)) contra.push(`${t.unit.name} weicht aus`);
  if (t.unit.marked) pro.push(`${t.unit.name} leuchtet schwach`);
  const autoCrit = melee && t.conds.some((x) => x === 'Gelähmt' || x === 'Bewusstlos' || x === 'Schlafend');
  return { pro, contra, autoCrit };
}

export function resolveMode(pro: string[], contra: string[]): RollMode {
  if (pro.length && !contra.length) return 'vorteil';
  if (contra.length && !pro.length) return 'nachteil';
  return 'normal';
}

/** Rettungswurf bei Zuständen: automatischer Fehlschlag oder Nachteil. */
export function saveMode(conds: string[], ab: Ability): 'auto' | RollMode {
  if ((ab === 'str' || ab === 'dex') && conds.some((x) => ['Gelähmt', 'Betäubt', 'Bewusstlos', 'Schlafend', 'Versteinert'].includes(x))) return 'auto';
  if (ab === 'dex' && conds.includes('Festgesetzt')) return 'nachteil';
  return 'normal';
}

// ---------- Flächen ----------

export interface AreaDef { shape: 'kegel' | 'welle' | 'kugel'; size: number } // Meter

/** Felder, die ein Flächenzauber trifft. Kegel und Welle gehen vom Zauberer aus, Kugeln treffen um das Ziel. */
export function areaCells(cb: Pick<Combat, 'cols' | 'rows' | 'obstacles' | 'units'>, from: P, to: P, area: AreaDef): Set<string> {
  const out = new Set<string>();
  const n = Math.round(area.size / SQUARE_METERS);
  if (area.shape === 'kugel') {
    for (let x = to.x - n; x <= to.x + n; x++) for (let y = to.y - n; y <= to.y + n; y++) {
      if (x < 0 || y < 0 || x >= cb.cols || y >= cb.rows || Math.hypot(x - to.x, y - to.y) > n + 0.3) continue;
      if ((x === to.x && y === to.y) || sightLine({ obstacles: cb.obstacles, units: [] }, to, { x, y }).visible) out.add(`${x},${y}`);
    }
    return out;
  }
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const ux = (to.x - from.x) / len, uy = (to.y - from.y) / len;
  for (let x = from.x - n; x <= from.x + n; x++) for (let y = from.y - n; y <= from.y + n; y++) {
    if ((x === from.x && y === from.y) || x < 0 || y < 0 || x >= cb.cols || y >= cb.rows) continue;
    const vx = x - from.x, vy = y - from.y;
    const along = vx * ux + vy * uy, side = Math.abs(vx * -uy + vy * ux);
    const inside = area.shape === 'kegel' ? along > 0 && side <= along * 0.55 + 0.35 && Math.max(Math.abs(vx), Math.abs(vy)) <= n : along > 0.3 && along <= n + 0.3 && side <= 1.5;
    if (inside && sightLine({ obstacles: cb.obstacles, units: [] }, from, { x, y }).visible) out.add(`${x},${y}`);
  }
  return out;
}
