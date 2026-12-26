// Gegnerbibliothek, fertige Begegnungen und das Anlegen eines Kampfes (reine Funktionen).
import type { Campaign, Combat, CombatUnit } from './types';
import { ENEMY_LIBRARY, allEnemyTemplates, findTemplate } from './monsters';
import { ARENA_BY_ID, emptyArena, findArena, TERRAIN, type ArenaDef } from './arenas';
import { effectiveStats } from './equipment';
import { uid } from './id';
import { spellAttackBonus } from './rules';

export { ENEMY_LIBRARY, allEnemyTemplates, findTemplate };

export interface EncounterDef { id: string; name: string; arena: string; enemies: { name: string; count: number }[]; difficulty: Difficulty; description: string; /** Erst zeigen, wenn dieser Ort entdeckt ist (Spoilerschutz). */ after?: string }

export const ENCOUNTERS: EncounterDef[] = [
  { id: 'goblin-wald', name: 'Goblin-Hinterhalt', arena: 'wald-1', enemies: [{ name: 'Goblin', count: 2 }], difficulty: 'leicht', description: 'Goblins lauern auf einer Lichtung.' },
  { id: 'ratten-keller', name: 'Ratten im Keller', arena: 'kerker-1', enemies: [{ name: 'Riesenratte', count: 3 }], difficulty: 'leicht', description: 'Riesenratten zwischen alten Fässern.' },
  { id: 'kneipenschlaegerei', name: 'Kneipenschlägerei', arena: 'taverne-2', enemies: [{ name: 'Bandit', count: 2 }], difficulty: 'leicht', description: 'Raufbolde suchen Streit.' },
  { id: 'wolfsrudel', name: 'Wolfsrudel', arena: 'wald-3', enemies: [{ name: 'Wolf', count: 2 }], difficulty: 'mittel', description: 'Hungrige Wölfe im dichten Wald.' },
  { id: 'friedhof-nacht', name: 'Nacht auf dem Friedhof', arena: 'friedhof-1', enemies: [{ name: 'Skelett', count: 2 }], difficulty: 'mittel', description: 'Knochen rasseln zwischen den Gräbern.' },
  { id: 'kobold-mine', name: 'Kobolde in der Mine', arena: 'mine-1', enemies: [{ name: 'Kobold', count: 4 }], difficulty: 'mittel', description: 'Kobolde verteidigen ihren Stollen.' },
  { id: 'ork-lager', name: 'Orkspäher', arena: 'lager-1', enemies: [{ name: 'Ork', count: 1 }, { name: 'Goblin', count: 1 }], difficulty: 'mittel', description: 'Ein Ork und sein Goblin-Diener am Lagerfeuer.' },
  { id: 'spinne-pass', name: 'Netz am Pass', arena: 'pass-2', enemies: [{ name: 'Riesenspinne', count: 1 }], difficulty: 'schwer', description: 'Zwischen den Felsen glitzern Fäden.' },
  { id: 'brueckenzoll', name: 'Brückenzoll', arena: 'bruecke-2', enemies: [{ name: 'Banditenanführer', count: 1 }, { name: 'Bandit', count: 2 }], difficulty: 'schwer', description: 'Banditen verlangen Wegzoll an der Brücke.' },
  { id: 'goblin-hoehle', name: 'In der Goblinhöhle', arena: 'hoehle-2', enemies: [{ name: 'Goblin-Boss', count: 1 }, { name: 'Goblin', count: 2 }], difficulty: 'schwer', description: 'Der Häuptling und seine Leibwache.', after: 'Goblinhöhlen' },
  { id: 'kultisten-ruine', name: 'Kultisten in der Ruine', arena: 'ruine-2', enemies: [{ name: 'Kultist', count: 3 }], difficulty: 'mittel', description: 'Vermummte Gestalten bei einem Ritual.', after: 'Ruinen von Kael-Thorn' },
  { id: 'zombies-gruft', name: 'Vor der Gruft', arena: 'friedhof-3', enemies: [{ name: 'Zombie', count: 2 }, { name: 'Skelett', count: 1 }], difficulty: 'schwer', description: 'Untote bewachen den Eingang.', after: 'Grabmal des Wurmkönigs' },
];

/** Begegnungen, die die Spieler schon kennen dürfen. Der Spielleiter sieht alle. */
export function visibleEncounters(c: Campaign, dm: boolean): EncounterDef[] {
  const known = new Set(c.maps.flatMap((m) => m.markers.filter((x) => x.discovered).map((x) => x.name)));
  return ENCOUNTERS.filter((e) => dm || !e.after || known.has(e.after));
}

// ---------- Schwierigkeit passend zur Gruppe ----------

export type Difficulty = 'leicht' | 'mittel' | 'schwer' | 'tödlich';

const avgDice = (expr: string) => { let t = 0; expr.replace(/\s+/g, '').replace(/([+-]?)(\d*)W(\d+)|([+-]\d+)/gi, (_m, _s, n, s, f) => { t += f ? parseInt(f, 10) : (parseInt(n || '1', 10) * (parseInt(s, 10) + 1)) / 2; return ''; }); return t; };
const hitChance = (bonus: number, ac: number) => Math.min(0.95, Math.max(0.05, (21 + bonus - ac) / 20));

/**
 * Bedrohung = erwarteter Schaden der Gegner während des Kampfes im Verhältnis zu den TP der Gruppe.
 * Die Schwellen sind an simulierten Kämpfen ausgerichtet.
 */
export interface EnemyPick { name: string; count: number; /** Anteil der vollen TP (geschwächter Anführer) */ hp?: number }

export function threat(c: Campaign, enemies: EnemyPick[], heroIds?: string[]): number {
  const heroes = c.characters.filter((h) => !heroIds || heroIds.includes(h.id));
  const foes = enemies.flatMap(({ name, count, hp }) => { const t = findTemplate(c, name); return t ? Array.from({ length: count }, () => ({ ...t, maxHp: Math.ceil(t.maxHp * (hp ?? 1)) })) : []; });
  if (!heroes.length || !foes.length) return 0;
  const ac = foes.reduce((s, f) => s + f.ac, 0) / foes.length;
  const heroAc = heroes.reduce((s, h) => s + effectiveStats(h).ac, 0) / heroes.length;
  const heroDpr = heroes.reduce((s, h) => {
    const st = effectiveStats(h);
    const w = Math.max(0, ...st.attacks.map((a) => hitChance(a.bonus, ac) * (avgDice(a.damage) + a.damageMod))) * (h.classFeatures.some((f) => f.name === 'Zusätzlicher Angriff') ? 2 : 1);
    const sb = spellAttackBonus(h);
    const z = sb === null ? 0 : Math.max(0, ...h.spells.filter((x) => x.kind === 'angriff' && x.level === 0).map((x) => hitChance(sb, ac) * avgDice(x.damage ?? '')));
    const slots = h.spellSlots.reduce((n, x) => n + x.max - x.used, 0);
    return s + Math.max(w, z, 1.5) + Math.min(2, slots) * 1.2;
  }, 0);
  const heroHp = heroes.reduce((s, h) => s + h.hp, 0) || 1;
  // Gegner fallen nacheinander: Schaden jedes Gegners zählt, bis er besiegt ist
  let t = 0, dmg = 0;
  [...foes].sort((a, b) => a.maxHp - b.maxHp).forEach((f) => {
    t += (f.maxHp * (f.traits?.includes('zaeh') ? 1.25 : 1)) / heroDpr;
    const atk = parseEnemyAttacks(f.attacks)[0];
    let dpr = atk ? hitChance(atk.bonus, heroAc) * avgDice(atk.damage) * (f.multi ?? 1) : 0;
    if (f.traits?.includes('gift')) dpr += 3;
    if (f.traits?.includes('rudel') && foes.length > 1) dpr *= 1.25;
    if (parseEnemyAttacks(f.attacks).some((a) => /bogen|armbrust|schleuder/i.test(a.name))) dpr *= 1.1;
    dmg += dpr * t;
  });
  // Übermacht ist gefährlicher als die Summe ihrer Teile: Alle greifen dasselbe Ziel an
  return (dmg / heroHp) * (1 + 0.24 * (foes.length - 1));
}

export function rateThreat(v: number): Difficulty {
  return v < 0.5 ? 'leicht' : v < 0.85 ? 'mittel' : v < 1.4 ? 'schwer' : 'tödlich';
}

const TARGET: Record<Difficulty, number> = { leicht: 0.36, mittel: 0.66, schwer: 1.02, tödlich: 1.7 };

/** Passt die Zahl der Gegner an Größe, Stufe und Zustand der Gruppe an. Anführer bleiben immer dabei. */
export function scaleEnemies(c: Campaign, base: EnemyPick[], want: Difficulty, heroIds?: string[]): EnemyPick[] {
  let cur: EnemyPick[] = base.map((e) => ({ ...e }));
  const total = () => cur.reduce((s, e) => s + e.count, 0);
  const goal = TARGET[want];
  const cap = Math.max(base.length, 2 * c.characters.filter((h) => !heroIds || heroIds.includes(h.id)).length + 1);
  const last = cur.length - 1;
  // Fußvolk (letzter Eintrag) wird verstärkt oder verringert
  for (let i = 0; i < 12; i++) {
    const now = threat(c, cur, heroIds);
    const more = cur.map((e, j) => (j === last ? { ...e, count: e.count + 1 } : e));
    const less = cur.map((e, j) => (j === last ? { ...e, count: e.count - 1 } : e)).filter((e) => e.count > 0);
    const dNow = Math.abs(now - goal);
    if (now < goal && total() < cap && Math.abs(threat(c, more, heroIds) - goal) < dNow) { cur = more; continue; }
    if (now > goal && less.length && less.reduce((s, e) => s + e.count, 0) > 0 && Math.abs(threat(c, less, heroIds) - goal) < dNow) { if (less.length < cur.length) { cur = less; break; } cur = less; continue; }
    break;
  }
  // Einzelner Anführer immer noch zu stark: Er ist angeschlagen
  if (total() === 1) for (let f = 0.9; f >= 0.5 && threat(c, cur, heroIds) > goal * 1.15; f -= 0.1) cur = [{ ...cur[0], hp: Math.round(f * 10) / 10 }];
  return cur;
}

export interface ParsedAttack { name: string; bonus: number; damage: string; extra: string }

/** Liest Angriffe aus Text wie „Krummsäbel +4 (1W6+2), Kurzbogen +4 (1W6+2)“. */
export function parseEnemyAttacks(text: string): ParsedAttack[] {
  const out: ParsedAttack[] = [];
  const re = /([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß .\-]*?)\s*([+-]\d+)\s*\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const dmg = m[3].match(/\d*\s*[WwDd]\s*\d+(\s*[+-]\s*\d+)?/);
    out.push({ name: m[1].replace(/^\d+×\s*/, '').trim(), bonus: parseInt(m[2], 10), damage: dmg ? dmg[0].replace(/\s+/g, '').replace(/[dD]/, 'W').replace('w', 'W') : '', extra: m[3].replace(dmg?.[0] ?? '', '').trim() });
  }
  return out;
}

const ENEMY_COLORS = ['#c2412f', '#b5562a', '#9a3b5a', '#7d2b1f', '#a3473a', '#8a5a2b'];
const PLAYER_COLORS = ['#c99a45', '#6475d6', '#5f9440', '#8ea2f0'];

/** Freie Startfelder in einem Spaltenbereich, von der Mitte nach außen. */
function startCells(arena: ArenaDef, cols: [number, number], taken: Set<string>): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const mid = Math.floor(arena.rows / 2);
  const ys = Array.from({ length: arena.rows }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
  for (let x = cols[1]; x >= cols[0]; x--) for (const y of ys) {
    const k = `${x},${y}`;
    const cell = arena.cells.find((c) => c.x === x && c.y === y);
    if (!taken.has(k) && (!cell || !TERRAIN[cell.t].blocks)) out.push({ x, y });
  }
  if (cols[0] > cols[1]) return out;
  return out;
}

export interface CombatSetup { name?: string; arena?: string; enemies: EnemyPick[]; heroes?: string[]; dark?: boolean }

/** Schauplätze ohne Tageslicht. */
export const DARK_THEMES = new Set(['hoehle', 'kerker', 'mine']);
const INDOOR = new Set(['taverne', 'tempel', ...DARK_THEMES]);

export function isDark(c: Campaign, arenaId: string | undefined): boolean {
  const key = (arenaId ?? '').replace(/-\d+$/, '');
  if (DARK_THEMES.has(key)) return true;
  if (INDOOR.has(key)) return false;
  const h = c.time?.hour ?? 12;
  return h < 5.5 || h >= 21;
}

/** Erstellt einen vollständig aufgestellten Kampf (Helden links, Gegner rechts). */
export function createCombat(c: Campaign, setup: CombatSetup): Combat {
  const arena = (setup.arena && (ARENA_BY_ID[setup.arena] ?? findArena(setup.arena))) || emptyArena(16, 12);
  const taken = new Set(arena.cells.filter((x) => TERRAIN[x.t].blocks).map((x) => `${x.x},${x.y}`));
  const units: CombatUnit[] = [];
  const heroes = c.characters.filter((ch) => !setup.heroes || setup.heroes.includes(ch.id));
  const hSpots = startCells(arena, arena.heroCols, taken);
  heroes.forEach((ch, i) => {
    const p = hSpots[i] ?? { x: null, y: null };
    if (p.x !== null) taken.add(`${p.x},${p.y}`);
    const st = effectiveStats(ch);
    units.push({ id: uid(), name: ch.name, side: 'player', characterId: ch.id, hp: ch.hp, maxHp: ch.maxHp, ac: st.ac, speed: st.speed, initiative: null, x: p.x as number | null, y: p.y as number | null, conditions: [], movedThisTurn: 0, color: PLAYER_COLORS[i % PLAYER_COLORS.length] });
  });
  const eSpots = startCells(arena, arena.enemyCols, taken);
  let ei = 0;
  setup.enemies.forEach(({ name, count, hp }) => {
    const t = findTemplate(c, name);
    if (!t) return;
    for (let i = 1; i <= count; i++) {
      const p = eSpots[ei] ?? { x: null, y: null };
      if (p.x !== null) taken.add(`${p.x},${p.y}`);
      units.push({ id: uid(), name: count > 1 ? `${t.name} ${i}` : t.name, side: 'enemy', hp: Math.ceil(t.maxHp * (hp ?? 1)), maxHp: t.maxHp, ac: t.ac, speed: t.speed, initiative: null, x: p.x as number | null, y: p.y as number | null, conditions: [], movedThisTurn: 0, color: ENEMY_COLORS[ei % ENEMY_COLORS.length], initBonus: t.initiativeBonus, attacks: t.attacks, notes: t.notes, kind: t.name, xp: t.xp, saves: t.saves, traits: t.traits, multi: t.multi, gold: t.gold, undead: t.undead });
      ei++;
    }
  });
  return { id: uid(), name: setup.name?.trim() || arena.name, cols: arena.cols, rows: arena.rows, units, round: 0, turnIndex: 0, started: false, obstacles: arena.cells.map((x) => ({ x: x.x, y: x.y, t: x.t })), log: [], arenaId: arena.id, ground: arena.ground, dark: setup.dark ?? isDark(c, arena.id) };
}

export function isBlocked(cb: Combat, x: number, y: number): boolean {
  const o = cb.obstacles.find((p) => p.x === x && p.y === y);
  if (!o) return false;
  return !o.t || TERRAIN[o.t as keyof typeof TERRAIN]?.blocks !== false;
}

/**
 * Kürzester Weg (8 Richtungen, Diagonale = 1 Feld) zu einem freien Feld neben dem Ziel.
 * Liefert das Feld, das innerhalb von `maxSteps` am weitesten auf diesem Weg liegt.
 */
export function stepToward(cb: Combat, from: { x: number; y: number }, target: { x: number; y: number }, maxSteps: number, occupied: (x: number, y: number) => boolean): { x: number; y: number; steps: number } | null {
  const key = (x: number, y: number) => `${x},${y}`;
  const prev = new Map<string, string | null>([[key(from.x, from.y), null]]);
  const q: [number, number][] = [[from.x, from.y]];
  let goal: string | null = null;
  while (q.length) {
    const [x, y] = q.shift()!;
    if (Math.max(Math.abs(x - target.x), Math.abs(y - target.y)) === 1) { goal = key(x, y); break; }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (nx < 0 || ny < 0 || nx >= cb.cols || ny >= cb.rows || prev.has(k)) continue;
      if (isBlocked(cb, nx, ny) || occupied(nx, ny)) continue;
      prev.set(k, key(x, y));
      q.push([nx, ny]);
    }
  }
  if (!goal) return null;
  const path: string[] = [];
  for (let k: string | null = goal; k; k = prev.get(k) ?? null) path.unshift(k);
  const idx = Math.min(maxSteps, path.length - 1);
  if (idx <= 0) return null;
  const [x, y] = path[idx].split(',').map(Number);
  return { x, y, steps: idx };
}
