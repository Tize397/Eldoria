// Stufenaufstieg und Rasten: Trefferpunkte, Zauberplätze, neue Fähigkeiten.
import type { Ability, Character, Spell } from './types';
import { abilityMod } from './rules';
import { uid } from './id';
import { CLASS_SPELLS, enrichSpell, SPELL_INFO } from './spells';
import { refreshUses } from './features';

const FULL: number[][] = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
const CASTER: Record<string, 'voll' | 'halb' | 'pakt'> = { Kleriker: 'voll', Magier: 'voll', Barde: 'voll', Druide: 'voll', Zauberer: 'voll', Paladin: 'halb', Waldläufer: 'halb', Hexenmeister: 'pakt' };
const HALF_ABILITY: Record<string, Ability> = { Paladin: 'cha', Waldläufer: 'wis' };

/** Zauberplätze je Grad auf einer Stufe. */
export function slotsFor(className: string, level: number): { level: number; max: number }[] {
  const t = CASTER[className];
  if (!t) return [];
  if (t === 'pakt') return [{ level: Math.min(5, Math.ceil(level / 2)), max: level >= 17 ? 4 : level >= 11 ? 3 : level >= 2 ? 2 : 1 }];
  const eff = t === 'voll' ? level : level < 2 ? 0 : Math.ceil(level / 2);
  return eff ? FULL[Math.min(20, eff) - 1].map((max, i) => ({ level: i + 1, max })) : [];
}

export const ASI_LEVELS = [4, 8, 12, 16, 19];

/** Neue Klassenfähigkeiten je Stufe (vereinfacht nach SRD, bis Stufe 5; darüber mit dem Spielleiter). */
export const LEVEL_FEATURES: Record<string, Record<number, [string, string][]>> = {
  Kämpfer: { 2: [['Tatendrang', 'Einmal pro kurzer Rast: sofort eine weitere Aktion.']], 3: [['Verbesserter kritischer Treffer', 'Waffenangriffe sind schon bei einer 19 kritisch.']], 5: [['Zusätzlicher Angriff', 'Zwei Waffenangriffe pro Aktion.']] },
  Barbar: { 2: [['Rücksichtsloser Angriff', 'Vorteil auf eigene Nahkampfangriffe, dafür haben Gegner Vorteil gegen dich.'], ['Gefahrengespür', 'Vorteil auf GES-Rettungswürfe gegen sichtbare Gefahren.']], 3: [['Raserei', 'Im Kampfrausch ein weiterer Nahkampfangriff als Bonusaktion.']], 5: [['Zusätzlicher Angriff', 'Zwei Waffenangriffe pro Aktion.']] },
  Schurke: { 2: [['Durchtriebene Handlung', 'Sprint, Rückzug oder Verstecken als Bonusaktion.']], 3: [['Schnelle Hände', 'Fingerfertigkeit als Bonusaktion.']], 5: [['Unheimliches Ausweichen', 'Reaktion: Schaden eines Treffers halbieren.']] },
  Waldläufer: { 2: [['Zauberwirken', 'Wirkt Naturzauber mit Weisheit.']], 3: [['Koloss-Schlächter', 'Einmal pro Zug +1W8 Schaden gegen verwundete Ziele.']], 5: [['Zusätzlicher Angriff', 'Zwei Waffenangriffe pro Aktion.']] },
  Paladin: { 2: [['Zauberwirken', 'Wirkt heilige Zauber mit Charisma.'], ['Göttliches Niederstrecken', 'Nach einem Nahkampftreffer: Zauberplatz für +2W8 gleißenden Schaden.']], 3: [['Göttliche Gesundheit', 'Immun gegen Krankheiten.']], 5: [['Zusätzlicher Angriff', 'Zwei Waffenangriffe pro Aktion.']] },
  Kleriker: { 2: [['Göttliche Macht fokussieren', 'Einmal pro kurzer Rast: Untote vertreiben oder Verletzte heilen.']], 5: [['Untote vernichten', 'Schwache Untote zerfallen beim Vertreiben.']] },
  Magier: { 2: [['Arkane Tradition', 'Spezialisierung auf eine Schule der Magie.']] },
  Hexenmeister: { 2: [['Schauriges Verderben', 'Schauriger Strahl: +CHA-Mod Schaden.']], 3: [['Gabe des Paktes', 'Dein Patron schenkt dir ein besonderes Zeichen.']] },
  Barde: { 2: [['Tausendsassa', 'Halber Übungsbonus auf ungeübte Fertigkeiten.']], 3: [['Expertise', 'Zwei Fertigkeiten mit doppeltem Übungsbonus.']] },
  Druide: { 2: [['Wildgestalt', 'Zweimal pro kurzer Rast: Tiergestalt annehmen.']] },
  Mönch: { 2: [['Ungerüstete Bewegung', '+3 m Bewegung ohne Rüstung.'], ['Ki', 'Einmal pro kurzer Rast und Stufe: Zusatzschläge oder Ausweichen.']], 5: [['Zusätzlicher Angriff', 'Zwei Waffenangriffe pro Aktion.']] },
  Zauberer: { 2: [['Quell der Magie', 'Zauberpunkte in Höhe deiner Stufe.']], 3: [['Metamagie', 'Zauber mit Zauberpunkten verändern.']] },
};

export const hpGain = (c: Character) => Math.max(1, Math.floor(c.hitDie / 2) + 1 + abilityMod(c.abilities.con));

/** Höchster Zaubergrad, den der Held nach dem Aufstieg wirken kann. */
export const maxSpellLevel = (className: string, level: number) => Math.max(0, ...slotsFor(className, level).map((s) => s.level));

export function learnable(c: Character, level: number): [string, number][] {
  const max = maxSpellLevel(c.className, level);
  return (CLASS_SPELLS[c.className] ?? []).filter(([n, l]) => l <= max && !c.spells.some((s) => s.name === n));
}

export interface LevelUpChoice { abilities?: Partial<Record<Ability, number>>; spell?: string }

/** Wendet einen vollständigen Stufenaufstieg an und liefert, was sich geändert hat. */
export function applyLevelUp(c: Character, choice: LevelUpChoice = {}): string[] {
  const out: string[] = [];
  const level = Math.min(20, c.level + 1);
  if (level === c.level) return out;
  const conBefore = abilityMod(c.abilities.con);
  if (ASI_LEVELS.includes(level) && choice.abilities) {
    let left = 2;
    (Object.entries(choice.abilities) as [Ability, number][]).forEach(([a, n]) => { const v = Math.min(n, left, 20 - c.abilities[a]); if (v > 0) { c.abilities[a] += v; left -= v; } });
    if (left < 2) out.push('Attribute verbessert');
  }
  const conShift = (abilityMod(c.abilities.con) - conBefore) * c.level;
  const gain = hpGain(c) + conShift;
  c.level = level;
  c.maxHp += gain;
  c.hp += gain;
  out.push(`+${gain} Trefferpunkte (jetzt ${c.maxHp})`);
  if (!c.spellcastingAbility && HALF_ABILITY[c.className] && level >= 2) c.spellcastingAbility = HALF_ABILITY[c.className];
  const before = c.spellSlots.map((s) => `${s.level}:${s.max}`).join();
  const slots = slotsFor(c.className, level);
  if (slots.length) {
    c.spellSlots = slots.map((s) => ({ ...s, used: Math.min(s.max, c.spellSlots.find((o) => o.level === s.level)?.used ?? 0) }));
    if (c.spellSlots.map((s) => `${s.level}:${s.max}`).join() !== before) out.push(`Zauberplätze: ${slots.map((s) => `${s.max}× Grad ${s.level}`).join(', ')}`);
  }
  (LEVEL_FEATURES[c.className]?.[level] ?? []).forEach(([name, description]) => {
    if (c.classFeatures.some((f) => f.name === name)) return;
    c.classFeatures.push({ id: uid(), name, description });
    out.push(`Neu: ${name}`);
  });
  if (c.className === 'Mönch' && level === 2) c.speed += 3;
  if (choice.spell) {
    const hit = learnable(c, level).find(([n]) => n === choice.spell);
    if (hit) { c.spells.push(newSpell(hit[0], hit[1])); out.push(`Neuer Zauber: ${hit[0]}`); }
  }
  return out;
}

export function newSpell(name: string, level: number): Spell {
  return enrichSpell({ id: uid(), name, level, description: SPELL_INFO[name]?.short ?? '', prepared: true });
}

// ---------- Rasten ----------

export const hitDiceLeft = (c: Character) => Math.max(0, c.level - (c.hitDiceUsed ?? 0));

/** Zustände, die nur im Kampf bestehen und danach verschwinden. */
export const COMBAT_CONDITIONS = ['Liegend', 'Festgesetzt', 'Gepackt', 'Versteckt', 'Schlafend', 'Konzentration', 'Betäubt', 'Gelähmt', 'Unsichtbar'];

/** Lange Rast: volle TP, halbe Trefferwürfel, alle Zauberplätze und Fähigkeiten. Ohne Essen: Erschöpfung statt Erholung. */
export function applyLongRest(c: Character, fed: boolean): string {
  if (c.deathSaves.failures >= 3) return `${c.name} ist tot und kann nicht rasten.`;
  if (!fed) {
    if (!c.conditions.includes('Erschöpft')) c.conditions.push('Erschöpft');
    return `${c.name} schläft hungrig: keine Heilung, erschöpft.`;
  }
  const healed = c.maxHp - c.hp;
  c.hp = c.maxHp;
  c.tempHp = 0;
  c.deathSaves = { successes: 0, failures: 0 };
  c.hitDiceUsed = Math.max(0, (c.hitDiceUsed ?? 0) - Math.max(1, Math.floor(c.level / 2)));
  c.spellSlots.forEach((s) => (s.used = 0));
  c.conditions = c.conditions.filter((x) => x !== 'Erschöpft' && !COMBAT_CONDITIONS.includes(x));
  refreshUses(c, 'lang');
  return `${c.name} ist ausgeruht${healed ? ` (+${healed} TP)` : ''}, Zauberplätze und Fähigkeiten sind zurück.`;
}

/** Kurze Rast: Heilung durch Trefferwürfel (bereits gewürfelt), Paktmagie und Arkane Erholung. */
export function applyShortRest(c: Character, dice: number, healed: number): string {
  if (c.deathSaves.failures >= 3) return `${c.name} ist tot.`;
  const parts: string[] = [];
  if (dice > 0) {
    const n = Math.min(dice, hitDiceLeft(c));
    c.hitDiceUsed = (c.hitDiceUsed ?? 0) + n;
    if (c.hp === 0) c.deathSaves = { successes: 0, failures: 0 };
    c.hp = Math.min(c.maxHp, c.hp + healed);
    parts.push(`+${healed} TP`);
  }
  if (CASTER[c.className] === 'pakt' && c.spellSlots.some((s) => s.used)) { c.spellSlots.forEach((s) => (s.used = 0)); parts.push('Paktmagie erneuert'); }
  if (c.classFeatures.some((f) => f.name === 'Arkane Erholung') && !(c.featureUses?.['Arkane Erholung']) && c.spellSlots.some((s) => s.used)) {
    let budget = Math.ceil(c.level / 2);
    [...c.spellSlots].sort((a, b) => b.level - a.level).forEach((s) => { while (s.used > 0 && s.level <= budget && s.level < 6) { s.used--; budget -= s.level; } });
    c.featureUses = { ...(c.featureUses ?? {}), 'Arkane Erholung': 1 };
    parts.push('Arkane Erholung');
  }
  refreshUses(c, 'kurz');
  return `${c.name}: ${parts.join(', ') || 'durchgeatmet'}.`;
}
