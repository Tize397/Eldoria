// Gegnerbibliothek, fertige Begegnungen und das Anlegen eines Kampfes (reine Funktionen).
import type { Campaign, Combat, CombatUnit, EnemyTemplate } from './types';
import { ARENA_BY_ID, emptyArena, findArena, TERRAIN, type ArenaDef } from './arenas';
import { effectiveStats } from './equipment';
import { uid } from './id';

/** Eingebaute Gegner (SRD-nah). Werden genutzt, wenn die Kampagne keine gleichnamige Vorlage hat. */
export const ENEMY_LIBRARY: Omit<EnemyTemplate, 'id'>[] = [
  { name: 'Goblin', maxHp: 7, ac: 15, speed: 9, initiativeBonus: 2, attacks: 'Krummsäbel +4 (1W6+2), Kurzbogen +4 (1W6+2)', notes: 'Flinke Flucht: Rückzug oder Verstecken als Bonusaktion.' },
  { name: 'Goblin-Boss', maxHp: 21, ac: 17, speed: 9, initiativeBonus: 2, attacks: 'Krummsäbel +4 (1W6+2)', notes: 'Kann einen Treffer auf einen benachbarten Goblin umlenken.' },
  { name: 'Kobold', maxHp: 5, ac: 12, speed: 9, initiativeBonus: 2, attacks: 'Dolch +4 (1W4+2), Schleuder +4 (1W4+2)', notes: 'Rudeltaktik: Vorteil, wenn ein Verbündeter neben dem Ziel steht.' },
  { name: 'Riesenratte', maxHp: 7, ac: 12, speed: 9, initiativeBonus: 2, attacks: 'Biss +4 (1W4+2)', notes: 'Rudeltaktik.' },
  { name: 'Wolf', maxHp: 11, ac: 13, speed: 12, initiativeBonus: 2, attacks: 'Biss +4 (2W4+2)', notes: 'Rudeltaktik; Ziel kann umgeworfen werden.' },
  { name: 'Skelett', maxHp: 13, ac: 13, speed: 9, initiativeBonus: 2, attacks: 'Kurzschwert +4 (1W6+2), Kurzbogen +4 (1W6+2)', notes: 'Anfällig für Wuchtschaden.' },
  { name: 'Zombie', maxHp: 22, ac: 8, speed: 6, initiativeBonus: -2, attacks: 'Hieb +3 (1W6+1)', notes: 'Untote Zähigkeit.' },
  { name: 'Bandit', maxHp: 11, ac: 12, speed: 9, initiativeBonus: 1, attacks: 'Krummsäbel +3 (1W6+1), Leichte Armbrust +3 (1W8+1)', notes: '' },
  { name: 'Banditenanführer', maxHp: 27, ac: 15, speed: 9, initiativeBonus: 3, attacks: 'Krummsäbel +5 (1W6+3), Dolch +5 (1W4+3)', notes: 'Greift zweimal an (Krummsäbel und Dolch).' },
  { name: 'Kultist', maxHp: 9, ac: 12, speed: 9, initiativeBonus: 1, attacks: 'Krummsäbel +3 (1W6+1)', notes: 'Vorteil gegen Bezauberung und Angst.' },
  { name: 'Ork', maxHp: 15, ac: 13, speed: 9, initiativeBonus: 1, attacks: 'Zweihandaxt +5 (1W12+3)', notes: 'Aggressiv: Bonusaktion Bewegung auf einen Feind zu.' },
  { name: 'Riesenspinne', maxHp: 26, ac: 14, speed: 9, initiativeBonus: 3, attacks: 'Biss +5 (1W8+3)', notes: 'Biss: zusätzlich 2W8 Gift (KON-Rettungswurf SG 11 halbiert).' },
];

export interface EncounterDef { id: string; name: string; arena: string; enemies: { name: string; count: number }[]; difficulty: 'leicht' | 'mittel' | 'schwer'; description: string }

export const ENCOUNTERS: EncounterDef[] = [
  { id: 'goblin-wald', name: 'Goblin-Hinterhalt', arena: 'wald-1', enemies: [{ name: 'Goblin', count: 2 }], difficulty: 'leicht', description: 'Zwei Goblins lauern auf einer Lichtung.' },
  { id: 'goblin-hoehle', name: 'In der Goblinhöhle', arena: 'hoehle-2', enemies: [{ name: 'Goblin', count: 3 }, { name: 'Goblin-Boss', count: 1 }], difficulty: 'schwer', description: 'Skrabbs Bande in ihrem Versteck.' },
  { id: 'ratten-keller', name: 'Ratten im Keller', arena: 'kerker-1', enemies: [{ name: 'Riesenratte', count: 3 }], difficulty: 'leicht', description: 'Riesenratten im Tavernenkeller.' },
  { id: 'wolfsrudel', name: 'Wolfsrudel', arena: 'wald-3', enemies: [{ name: 'Wolf', count: 2 }], difficulty: 'mittel', description: 'Hungrige Wölfe im dichten Wald.' },
  { id: 'kneipenschlaegerei', name: 'Kneipenschlägerei', arena: 'taverne-2', enemies: [{ name: 'Bandit', count: 2 }], difficulty: 'leicht', description: 'Zwei Raufbolde suchen Streit.' },
  { id: 'brueckenzoll', name: 'Brückenzoll', arena: 'bruecke-2', enemies: [{ name: 'Bandit', count: 2 }, { name: 'Banditenanführer', count: 1 }], difficulty: 'schwer', description: 'Banditen verlangen Wegzoll an der Brücke.' },
  { id: 'friedhof-nacht', name: 'Nacht auf dem Friedhof', arena: 'friedhof-1', enemies: [{ name: 'Skelett', count: 2 }], difficulty: 'mittel', description: 'Skelette erheben sich aus den Gräbern.' },
  { id: 'zombies-gruft', name: 'Vor der Gruft', arena: 'friedhof-3', enemies: [{ name: 'Zombie', count: 2 }, { name: 'Skelett', count: 1 }], difficulty: 'schwer', description: 'Untote bewachen den Eingang der Gruft.' },
  { id: 'kultisten-ruine', name: 'Kultisten in der Ruine', arena: 'ruine-2', enemies: [{ name: 'Kultist', count: 3 }], difficulty: 'mittel', description: 'Morvans Kultisten bei einem Ritual.' },
  { id: 'kobold-mine', name: 'Kobolde in der Mine', arena: 'mine-1', enemies: [{ name: 'Kobold', count: 4 }], difficulty: 'mittel', description: 'Kobolde verteidigen ihren Stollen.' },
  { id: 'spinne-pass', name: 'Netz am Pass', arena: 'pass-2', enemies: [{ name: 'Riesenspinne', count: 1 }], difficulty: 'schwer', description: 'Eine Riesenspinne lauert zwischen den Felsen.' },
  { id: 'ork-lager', name: 'Orkspäher', arena: 'lager-1', enemies: [{ name: 'Ork', count: 1 }, { name: 'Goblin', count: 1 }], difficulty: 'mittel', description: 'Ein Ork und sein Goblin-Diener am Lagerfeuer.' },
];

export function findTemplate(c: Campaign, name: string): Omit<EnemyTemplate, 'id'> | undefined {
  const n = name.trim().toLowerCase();
  return c.enemies.find((e) => e.name.toLowerCase() === n) ?? ENEMY_LIBRARY.find((e) => e.name.toLowerCase() === n);
}

/** Alle verfügbaren Gegner: Kampagnen-Vorlagen haben Vorrang vor der Bibliothek. */
export function allEnemyTemplates(c: Campaign): Omit<EnemyTemplate, 'id'>[] {
  const names = new Set(c.enemies.map((e) => e.name.toLowerCase()));
  return [...c.enemies, ...ENEMY_LIBRARY.filter((e) => !names.has(e.name.toLowerCase()))];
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

export interface CombatSetup { name?: string; arena?: string; enemies: { name: string; count: number }[]; heroes?: string[] }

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
  setup.enemies.forEach(({ name, count }) => {
    const t = findTemplate(c, name);
    if (!t) return;
    for (let i = 1; i <= count; i++) {
      const p = eSpots[ei] ?? { x: null, y: null };
      if (p.x !== null) taken.add(`${p.x},${p.y}`);
      units.push({ id: uid(), name: count > 1 ? `${t.name} ${i}` : t.name, side: 'enemy', hp: t.maxHp, maxHp: t.maxHp, ac: t.ac, speed: t.speed, initiative: null, x: p.x as number | null, y: p.y as number | null, conditions: [], movedThisTurn: 0, color: ENEMY_COLORS[ei % ENEMY_COLORS.length], initBonus: t.initiativeBonus, attacks: t.attacks, notes: t.notes });
      ei++;
    }
  });
  return { id: uid(), name: setup.name?.trim() || arena.name, cols: arena.cols, rows: arena.rows, units, round: 0, turnIndex: 0, started: false, obstacles: arena.cells.map((x) => ({ x: x.x, y: x.y, t: x.t })), log: [], arenaId: arena.id, ground: arena.ground };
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
