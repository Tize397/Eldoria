// Regelberechnung (vereinfachtes D&D 5e auf Basis des frei nutzbaren SRD 5.1).
// Reine Funktionen ohne Seiteneffekte – gut testbar und später auch von einer KI-Schnittstelle nutzbar.
import type { Ability, Character, ItemCategory, Rarity, SkillId, MarkerType, QuestStatus, NpcRelation, NpcStatus } from './types';

export const ABILITY_LABELS: Record<Ability, { short: string; long: string }> = {
  str: { short: 'STÄ', long: 'Stärke' },
  dex: { short: 'GES', long: 'Geschicklichkeit' },
  con: { short: 'KON', long: 'Konstitution' },
  int: { short: 'INT', long: 'Intelligenz' },
  wis: { short: 'WEI', long: 'Weisheit' },
  cha: { short: 'CHA', long: 'Charisma' },
};

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function fmtMod(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

export function proficiencyBonus(level: number): number {
  const l = Math.min(20, Math.max(1, Math.floor(level)));
  return 2 + Math.floor((l - 1) / 4);
}

export const SKILLS: { id: SkillId; label: string; ability: Ability }[] = [
  { id: 'akrobatik', label: 'Akrobatik', ability: 'dex' },
  { id: 'arkane_kunde', label: 'Arkane Kunde', ability: 'int' },
  { id: 'athletik', label: 'Athletik', ability: 'str' },
  { id: 'auftreten', label: 'Auftreten', ability: 'cha' },
  { id: 'einschuechtern', label: 'Einschüchtern', ability: 'cha' },
  { id: 'fingerfertigkeit', label: 'Fingerfertigkeit', ability: 'dex' },
  { id: 'geschichte', label: 'Geschichte', ability: 'int' },
  { id: 'heilkunde', label: 'Heilkunde', ability: 'wis' },
  { id: 'heimlichkeit', label: 'Heimlichkeit', ability: 'dex' },
  { id: 'mit_tieren_umgehen', label: 'Mit Tieren umgehen', ability: 'wis' },
  { id: 'motiv_erkennen', label: 'Motiv erkennen', ability: 'wis' },
  { id: 'nachforschungen', label: 'Nachforschungen', ability: 'int' },
  { id: 'naturkunde', label: 'Naturkunde', ability: 'int' },
  { id: 'religion', label: 'Religion', ability: 'int' },
  { id: 'taeuschen', label: 'Täuschen', ability: 'cha' },
  { id: 'ueberlebenskunst', label: 'Überlebenskunst', ability: 'wis' },
  { id: 'ueberzeugen', label: 'Überzeugen', ability: 'cha' },
  { id: 'wahrnehmung', label: 'Wahrnehmung', ability: 'wis' },
];

export function skillBonus(c: Character, skill: SkillId): number {
  const def = SKILLS.find((s) => s.id === skill)!;
  const prof = c.skills[skill] ?? 0;
  return abilityMod(c.abilities[def.ability]) + prof * proficiencyBonus(c.level);
}

export function savingThrowBonus(c: Character, ab: Ability): number {
  return abilityMod(c.abilities[ab]) + (c.savingThrows.includes(ab) ? proficiencyBonus(c.level) : 0);
}

export function initiative(c: Character): number {
  return abilityMod(c.abilities.dex) + (c.initiativeMisc || 0);
}

export function passivePerception(c: Character): number {
  return 10 + skillBonus(c, 'wahrnehmung');
}

export function attackBonus(c: Character, ability: Ability, proficient: boolean, extra: number): number {
  return abilityMod(c.abilities[ability]) + (proficient ? proficiencyBonus(c.level) : 0) + (extra || 0);
}

/** Zauberfoki: ihr magischer Bonus erhöht Zauberangriff und Zauber-SG. */
const FOCUS_IDS = new Set(['zauberstab', 'kristallkugel', 'kristall', 'kampfstab', 'symbol', 'buch']);

export function focusBonus(c: Character): { bonus: number; item?: string } {
  let best = 0, item: string | undefined;
  c.inventory.forEach((i) => {
    if (!i.equipped || i.condition === 'zerstoert' || !i.gearId || !FOCUS_IDS.has(i.gearId)) return;
    if ((i.magicBonus ?? 0) > best) { best = i.magicBonus ?? 0; item = i.name; }
  });
  return { bonus: best, item };
}

export function spellSaveDc(c: Character): number | null {
  if (!c.spellcastingAbility) return null;
  return 8 + proficiencyBonus(c.level) + abilityMod(c.abilities[c.spellcastingAbility]) + focusBonus(c).bonus;
}

export function spellAttackBonus(c: Character): number | null {
  if (!c.spellcastingAbility) return null;
  return proficiencyBonus(c.level) + abilityMod(c.abilities[c.spellcastingAbility]) + focusBonus(c).bonus;
}

/** Zaubermodifikator (für Heilung usw.) */
export function spellMod(c: Character): number {
  return c.spellcastingAbility ? abilityMod(c.abilities[c.spellcastingAbility]) : 0;
}

// Erfahrungspunkte-Schwellen für Stufe 1–20 (SRD)
export const XP_THRESHOLDS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];

export function levelForXp(xp: number): number {
  let lvl = 1;
  for (let i = 0; i < XP_THRESHOLDS.length; i++) if (xp >= XP_THRESHOLDS[i]) lvl = i + 1;
  return lvl;
}

export function nextLevelXp(level: number): number | null {
  return level >= 20 ? null : XP_THRESHOLDS[level];
}

export type HpState = 'ok' | 'angeschlagen' | 'kritisch' | 'bewusstlos';
export function hpState(hp: number, maxHp: number): HpState {
  if (hp <= 0) return 'bewusstlos';
  const r = maxHp > 0 ? hp / maxHp : 0;
  if (r <= 0.25) return 'kritisch';
  if (r <= 0.5) return 'angeschlagen';
  return 'ok';
}

/** Schaden anwenden: zuerst temporäre TP, dann reguläre TP, nie unter 0. */
export function applyDamage(hp: number, tempHp: number, amount: number): { hp: number; tempHp: number } {
  const dmg = Math.max(0, Math.floor(amount));
  const fromTemp = Math.min(tempHp, dmg);
  return { tempHp: tempHp - fromTemp, hp: Math.max(0, hp - (dmg - fromTemp)) };
}

/** Heilung anwenden: nie über das Maximum. */
export function applyHealing(hp: number, maxHp: number, amount: number): number {
  return Math.min(maxHp, Math.max(0, hp) + Math.max(0, Math.floor(amount)));
}

export const CONDITIONS: { name: string; info: string }[] = [
  { name: 'Bezaubert', info: 'Kann den Bezauberer nicht angreifen; dieser hat Vorteil bei sozialen Würfen gegen dich.' },
  { name: 'Schlafend', info: 'Handlungsunfähig, bis Schaden oder ein Verbündeter weckt.' },
  { name: 'Versteckt', info: 'Nächster Angriff mit Vorteil; Gegner müssen dich erst suchen.' },
  { name: 'Betäubt', info: 'Handlungsunfähig, kann sich nicht bewegen. Angriffe gegen dich haben Vorteil.' },
  { name: 'Blind', info: 'Du siehst nichts. Deine Angriffe haben Nachteil, Angriffe gegen dich Vorteil.' },
  { name: 'Erschöpft', info: 'Stufenweise Nachteile (1–6). Lange Rast senkt die Stufe um 1.' },
  { name: 'Festgesetzt', info: 'Bewegungsrate 0. Angriffe gegen dich haben Vorteil, deine Nachteil.' },
  { name: 'Gelähmt', info: 'Handlungsunfähig. Treffer aus 1,5 m sind automatisch kritisch.' },
  { name: 'Gepackt', info: 'Bewegungsrate 0, bis du dich befreist.' },
  { name: 'Handlungsunfähig', info: 'Keine Aktionen und Reaktionen.' },
  { name: 'Liegend', info: 'Nur kriechen. Nahkampfangriffe gegen dich haben Vorteil.' },
  { name: 'Unsichtbar', info: 'Deine Angriffe haben Vorteil, Angriffe gegen dich Nachteil.' },
  { name: 'Vergiftet', info: 'Nachteil bei Angriffs- und Attributswürfen.' },
  { name: 'Verängstigt', info: 'Nachteil, solange die Quelle sichtbar ist; du kannst dich ihr nicht nähern.' },
  { name: 'Versteinert', info: 'Verwandelt in Stein, handlungsunfähig.' },
  { name: 'Taub', info: 'Du hörst nichts.' },
  { name: 'Bewusstlos', info: 'Handlungsunfähig, liegend. Bei 0 TP: Todesrettungswürfe.' },
  { name: 'Konzentration', info: 'Du hältst einen Zauber aufrecht. Bei Schaden: KON-Rettungswurf.' },
];

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  waffe: 'Waffen',
  ruestung: 'Rüstung',
  trank: 'Tränke',
  nahrung: 'Nahrung',
  quest: 'Questgegenstände',
  magisch: 'Magische Gegenstände',
  sonstiges: 'Sonstiges',
};

export const RARITY_LABELS: Record<Rarity, string> = {
  gewoehnlich: 'Gewöhnlich',
  ungewoehnlich: 'Ungewöhnlich',
  selten: 'Selten',
  sehr_selten: 'Sehr selten',
  legendaer: 'Legendär',
};

export const MARKER_LABELS: Record<MarkerType, string> = {
  kingdom: 'Königreich',
  city: 'Stadt',
  village: 'Dorf',
  forest: 'Wald',
  mountain: 'Gebirge',
  river: 'Fluss',
  lake: 'See',
  ruin: 'Ruine',
  dungeon: 'Dungeon',
  special: 'Besonderer Ort',
  room: 'Raum',
  door: 'Tür',
  trap: 'Falle',
  secret: 'Geheimgang',
  treasure: 'Schatz',
  npc: 'Person',
  enemy: 'Gegner',
  note: 'Notiz',
};

export const WORLD_MARKER_TYPES: MarkerType[] = ['kingdom', 'city', 'village', 'forest', 'mountain', 'river', 'lake', 'ruin', 'dungeon', 'special'];
export const LOCAL_MARKER_TYPES: MarkerType[] = ['room', 'door', 'trap', 'secret', 'treasure', 'npc', 'enemy', 'note'];

export const QUEST_STATUS_LABELS: Record<QuestStatus, string> = {
  unbekannt: 'Unbekannt',
  aktiv: 'Aktiv',
  abgeschlossen: 'Abgeschlossen',
  fehlgeschlagen: 'Fehlgeschlagen',
};

export const NPC_RELATION_LABELS: Record<NpcRelation, string> = {
  verbuendet: 'Verbündet',
  freundlich: 'Freundlich',
  neutral: 'Neutral',
  misstrauisch: 'Misstrauisch',
  feindlich: 'Feindlich',
  unbekannt: 'Unbekannt',
};

export const NPC_STATUS_LABELS: Record<NpcStatus, string> = {
  lebendig: 'Lebendig',
  verschollen: 'Verschollen',
  tot: 'Tot',
  unbekannt: 'Unbekannt',
};

/** Rasterabstand in Metern (5e: Diagonalen zählen wie gerade Felder, 1 Feld = 1,5 m). */
export const SQUARE_METERS = 1.5;
export function gridDistanceMeters(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) * SQUARE_METERS;
}

export function formatMeters(m: number): string {
  return `${m.toLocaleString('de-DE', { maximumFractionDigits: 1 })} m`;
}

// ---------- Lebenspunkte und Rettungswürfe gegen den Tod (SRD 5.1) ----------

export type DeathState = 'lebt' | 'sterbend' | 'stabil' | 'tot';

export function deathState(c: Pick<Character, 'hp' | 'deathSaves'>): DeathState {
  if (c.hp > 0) return 'lebt';
  if (c.deathSaves.failures >= 3) return 'tot';
  if (c.deathSaves.successes >= 3) return 'stabil';
  return 'sterbend';
}

export const DEATH_LABELS: Record<DeathState, string> = { lebt: '', sterbend: 'bewusstlos – Rettungswürfe gegen den Tod', stabil: 'bewusstlos, aber stabil', tot: 'tot' };

/**
 * Schaden oder Heilung auf einen Helden anwenden – inklusive der Regeln bei 0 TP:
 * - fällt der Held auf 0, beginnen die Rettungswürfe neu; Restschaden ≥ max. TP = sofort tot
 * - Schaden bei 0 TP = 1 Fehlschlag (kritischer Treffer: 2); Schaden ≥ max. TP = tot
 * - jede Heilung setzt die Rettungswürfe zurück
 */
export function applyHpChange(c: Pick<Character, 'hp' | 'tempHp' | 'maxHp' | 'deathSaves'>, delta: number, opts: { crit?: boolean } = {}): string | null {
  if (!delta) return null;
  if (delta > 0) {
    if (c.deathSaves.failures >= 3) return null; // Tote heilt man nicht mit Tränken
    if (c.hp === 0) c.deathSaves = { successes: 0, failures: 0 };
    c.hp = applyHealing(c.hp, c.maxHp, delta);
    return null;
  }
  const dmg = -delta;
  if (c.hp === 0) {
    if (c.deathSaves.failures >= 3) return null;
    const fromTemp = Math.min(c.tempHp, dmg);
    c.tempHp -= fromTemp;
    const rest = dmg - fromTemp;
    if (!rest) return null;
    const failures = rest >= c.maxHp ? 3 : Math.min(3, c.deathSaves.failures + (opts.crit ? 2 : 1));
    c.deathSaves = { successes: c.deathSaves.successes >= 3 ? 0 : c.deathSaves.successes, failures };
    return failures >= 3 ? 'stirbt' : `Fehlschlag beim Rettungswurf gegen den Tod (${failures}/3)`;
  }
  const before = c.hp;
  const tempBefore = c.tempHp;
  const r = applyDamage(c.hp, c.tempHp, dmg);
  c.hp = r.hp;
  c.tempHp = r.tempHp;
  if (before > 0 && c.hp === 0) {
    const overflow = dmg - Math.min(tempBefore, dmg) - before;
    c.deathSaves = { successes: 0, failures: overflow >= c.maxHp ? 3 : 0 };
    return c.deathSaves.failures >= 3 ? 'stirbt sofort (massiver Schaden)' : 'fällt bewusstlos zu Boden';
  }
  return null;
}

/** Ergebnis eines Rettungswurfs gegen den Tod (natürlicher W20) anwenden. */
export function applyDeathSave(c: Pick<Character, 'hp' | 'deathSaves'>, nat: number): string {
  if (nat === 20) { c.hp = 1; c.deathSaves = { successes: 0, failures: 0 }; return 'Natürliche 20 – steht mit 1 TP wieder auf!'; }
  const ds = { ...c.deathSaves };
  if (nat === 1) ds.failures = Math.min(3, ds.failures + 2);
  else if (nat >= 10) ds.successes = Math.min(3, ds.successes + 1);
  else ds.failures = Math.min(3, ds.failures + 1);
  c.deathSaves = ds;
  if (ds.failures >= 3) return `${nat} – dritter Fehlschlag: tot.`;
  if (ds.successes >= 3) return `${nat} – dritter Erfolg: stabil (bewusstlos, stirbt aber nicht).`;
  return `${nat} – ${nat === 1 ? 'natürliche 1: zwei Fehlschläge' : nat >= 10 ? 'Erfolg' : 'Fehlschlag'} (Erfolge ${ds.successes}/3, Fehlschläge ${ds.failures}/3).`;
}
