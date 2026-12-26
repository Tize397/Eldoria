// Kampfaktionen mit Zugriff auf den aktuellen Spielstand.
// Liest immer den frischesten Stand (getState), damit mehrere Schritte hintereinander
// – z. B. automatische Gegnerzüge – korrekt aufeinander aufbauen.
// Angriffe laufen in zwei Schritten: erst „Angriff würfeln“, bei Treffer „Schaden würfeln“.
import { useStore } from './store';
import { changeHp, updateChar } from './actions';
import type { Campaign, Character, Combat, CombatUnit, DiceRoll, RollMode, Ability, Item } from '../core/types';
import { effectiveStats, gearOf } from '../core/equipment';
import { ABILITY_LABELS, abilityMod, attackBonus, applyDeathSave, deathState, gridDistanceMeters, initiative as charInit, savingThrowBonus, skillBonus, spellAttackBonus, spellMod, spellSaveDc, SQUARE_METERS, fmtMod, formatMeters } from '../core/rules';
import { spellInfo, type SpellInfo } from '../core/spells';
import { healOf } from '../core/catalog';
import { parseEnemyAttacks, stepToward, isBlocked, type ParsedAttack } from '../core/encounters';
import { cantripDamage, critExpression, withMod } from '../core/combatActions';
import { cellName, checkRange, parseReach, type Reach } from '../core/grid';
import { areaCells, conditionMode, helpless, litForHeroes, resolveMode, rooted, saveMode, sightLine } from '../core/tactics';
import { FEATURE_USES, hasFeature, spendUse, usesLeft } from '../core/features';
import { COMBAT_CONDITIONS } from '../core/progression';
import { roll } from '../core/dice';
export { cantripDamage };

const state = () => useStore.getState();
const camp = () => state().campaign;
const update = (fn: (c: Campaign) => void) => state().update(fn);

export interface UnitStats { hp: number; maxHp: number; temp: number; ac: number; speed: number; conditions: string[]; ch?: Character }

export function unitStats(c: Campaign, u: CombatUnit): UnitStats {
  const ch = u.characterId ? c.characters.find((x) => x.id === u.characterId) : undefined;
  const bonus = u.shielded ? 5 : 0;
  if (ch) { const st = effectiveStats(ch); return { hp: ch.hp, maxHp: ch.maxHp, temp: ch.tempHp, ac: st.ac + bonus, speed: st.speed, conditions: ch.conditions, ch }; }
  return { hp: u.hp, maxHp: u.maxHp, temp: 0, ac: u.ac + bonus, speed: u.speed, conditions: u.conditions };
}

export function turnOrder(cb: Combat): CombatUnit[] {
  return [...cb.units].filter((u) => u.initiative !== null).sort((a, b) => (b.initiative! - a.initiative!) || (a.side === 'player' ? -1 : 1) || a.name.localeCompare(b.name));
}

export function activeUnit(cb: Combat): CombatUnit | undefined {
  return cb.started ? turnOrder(cb)[cb.turnIndex] : undefined;
}

export function combatLog(text: string) {
  update((c) => { if (!c.combat) return; c.combat.log.unshift(`R${c.combat.round || 0}: ${text}`); if (c.combat.log.length > 250) c.combat.log.length = 250; });
}

function pushRolls(rolls: (DiceRoll | undefined)[]) {
  update((c) => { rolls.forEach((r) => r && c.diceLog.unshift(r)); if (c.diceLog.length > 500) c.diceLog.length = 500; });
}

const unitById = (id: string) => camp().combat?.units.find((x) => x.id === id);
const setUnit = (id: string, fn: (u: CombatUnit) => void) => update((c) => { const u = c.combat?.units.find((x) => x.id === id); if (u) fn(u); });
export const at = (u: CombatUnit) => cellName(u.x, u.y);
export const label = (u: CombatUnit) => `${u.name} (${at(u)})`;
const pos = (u: CombatUnit) => ({ x: u.x ?? 0, y: u.y ?? 0 });

export function setCondition(unitId: string, name: string, on: boolean) {
  const u = unitById(unitId);
  if (!u) return;
  const put = (list: string[]) => (on ? (list.includes(name) ? list : [...list, name]) : list.filter((x) => x !== name));
  if (u.characterId) updateChar(u.characterId, (ch) => { ch.conditions = put(ch.conditions); });
  else setUnit(unitId, (x) => { x.conditions = put(x.conditions); });
  if (!on && name === 'Festgesetzt') setUnit(unitId, (x) => { x.holdDc = undefined; x.heldBy = undefined; });
}

// ---------- Schaden ----------

const PHYSICAL = /hieb|stich|wucht/i;

/** Schaden nach Anfälligkeiten und Widerständen. */
export function adjustDamage(c: Campaign, u: CombatUnit, amount: number, type = ''): { amount: number; note: string } {
  const st = unitStats(c, u);
  if (u.traits?.includes('wuchtanfaellig') && /wucht/i.test(type)) return { amount: amount * 2, note: 'anfällig, doppelt' };
  if (u.undead && /^gift/i.test(type)) return { amount: 0, note: 'immun' };
  if (u.raging && PHYSICAL.test(type)) return { amount: Math.floor(amount / 2), note: 'Kampfrausch, halbiert' };
  if (st.ch && /feuer/i.test(type) && hasFeature(st.ch, 'Höllische Resistenz')) return { amount: Math.floor(amount / 2), note: 'widerstandsfähig, halbiert' };
  if (st.ch && /gift/i.test(type) && hasFeature(st.ch, 'Zwergische Unverwüstlichkeit')) return { amount: Math.floor(amount / 2), note: 'widerstandsfähig, halbiert' };
  return { amount, note: '' };
}

/** Lebenspunkte einer Einheit ändern (negativ = Schaden). Helden: direkt im Charakterbogen, inkl. Regeln bei 0 TP. */
export function changeUnitHp(unitId: string, delta: number, opts: { crit?: boolean; type?: string } = {}) {
  const c = camp();
  const u = c.combat?.units.find((x) => x.id === unitId);
  if (!u || !delta) return;
  const st = unitStats(c, u);
  if (delta < 0 && st.conditions.includes('Schlafend')) { setCondition(unitId, 'Schlafend', false); combatLog(`${u.name} schreckt aus dem Schlaf.`); }
  if (st.ch) {
    let d = delta;
    if (d < 0 && st.hp > 0 && -d >= st.hp + st.temp && -d - st.hp - st.temp < st.maxHp && usesLeft(st.ch, 'Unerbittliche Ausdauer') > 0) {
      d = -(st.hp + st.temp - 1);
      updateChar(st.ch.id, (ch) => spendUse(ch, 'Unerbittliche Ausdauer'));
      combatLog(`${u.name} weigert sich zu fallen und bleibt mit 1 TP stehen (Unerbittliche Ausdauer).`);
    }
    const note = changeHp(st.ch.id, d, opts);
    if (note) combatLog(`${u.name} ${note}${note.startsWith('Fehlschlag') ? '' : '!'}`);
    if (delta < 0) checkConcentration(unitId, -delta);
    return;
  }
  const before = u.hp;
  let after = Math.max(0, Math.min(u.maxHp, u.hp + delta));
  if (before > 0 && after === 0 && u.traits?.includes('zaeh') && !opts.crit && !/gleißend/i.test(opts.type ?? '')) {
    const dc = 5 - delta;
    const r = roll(`W20${fmtMod(u.saves?.con ?? 0)}`, { label: 'Untote Zähigkeit', roller: u.name, dc });
    pushRolls([r]);
    if (r.success) { after = 1; combatLog(`${u.name} wankt, fällt aber nicht (KON ${r.total} gegen SG ${dc}) – 1 TP.`); }
  }
  setUnit(unitId, (y) => { y.hp = after; });
  if (before > 0 && after === 0) combatLog(`${u.name} ist besiegt!`);
}

/** Schaden inklusive Widerständen; liefert den tatsächlich erlittenen Betrag. */
function hurt(unitId: string, raw: number, type: string | undefined, crit: boolean): { amount: number; note: string } {
  const u = unitById(unitId)!;
  const a = adjustDamage(camp(), u, raw, type);
  if (a.amount > 0) changeUnitHp(unitId, -a.amount, { crit, type });
  return a;
}

// ---------- Konzentration ----------

export function breakConcentration(unitId: string, why?: string) {
  const u = unitById(unitId);
  if (!u?.concentration) return;
  const spell = u.concentration;
  update((c) => {
    c.combat?.units.forEach((x) => {
      if (spell === 'Hexenfluch' && x.hexedBy === unitId) x.hexedBy = undefined;
      if (spell === 'Segen') x.blessed = false;
    });
    const me = c.combat?.units.find((x) => x.id === unitId);
    if (me) me.concentration = undefined;
  });
  if (spell === 'Verstricken') camp().combat!.units.filter((x) => x.heldBy === unitId).forEach((x) => setCondition(x.id, 'Festgesetzt', false));
  if (spell === 'Unsichtbarkeit') camp().combat!.units.forEach((x) => { if (x.side !== 'enemy') setCondition(x.id, 'Unsichtbar', false); });
  combatLog(`${u.name}: ${spell} endet${why ? ` (${why})` : ''}.`);
}

function startConcentration(unitId: string, spell: string) {
  breakConcentration(unitId, 'neuer Zauber');
  setUnit(unitId, (u) => { u.concentration = spell; });
}

function checkConcentration(unitId: string, dmg: number) {
  const u = unitById(unitId);
  if (!u?.concentration) return;
  const st = unitStats(camp(), u);
  if (st.hp <= 0 || !st.ch) return breakConcentration(unitId, 'bewusstlos');
  const dc = Math.max(10, Math.floor(dmg / 2));
  const b = savingThrowBonus(st.ch, 'con') + effectiveStats(st.ch).saveBonus;
  const r = roll(`W20${b ? fmtMod(b) : ''}`, { label: `Konzentration (${u.concentration})`, roller: u.name, dc });
  pushRolls([r]);
  if (r.success) combatLog(`${u.name} hält die Konzentration (${r.total} gegen SG ${dc}).`);
  else breakConcentration(unitId, `Konzentration gebrochen, ${r.total} gegen SG ${dc}`);
}

export const distance = (a: CombatUnit, b: CombatUnit) => (a.x === null || b.x === null || a.y === null || b.y === null) ? Infinity : gridDistanceMeters(a.x, a.y, b.x, b.y);
export const isHostile = (a: CombatUnit, b: CombatUnit) => (a.side === 'enemy') !== (b.side === 'enemy');
export const RANGED = /bogen|armbrust|schleuder|wurf|blasrohr/i;
const alive = (c: Campaign, u: CombatUnit) => unitStats(c, u).hp > 0;
const adjacentTo = (a: CombatUnit, b: CombatUnit) => distance(a, b) <= SQUARE_METERS + 1e-9;

/** Nächster lebender Gegner (aus Sicht der Einheit). Versteckte und Unsichtbare werden übergangen. */
export function nearestFoe(c: Campaign, u: CombatUnit): CombatUnit | undefined {
  const hidden = (x: CombatUnit) => { const k = unitStats(c, x).conditions; return k.includes('Versteckt') || k.includes('Unsichtbar'); };
  return c.combat?.units.filter((x) => isHostile(u, x) && alive(c, x) && x.x !== null && !hidden(x) && canSee(c, u, x)).sort((a, b) => distance(u, a) - distance(u, b) || unitStats(c, a).hp - unitStats(c, b).hp)[0];
}

/** Helden sehen im Dunkeln nur beleuchtete Felder. Gegner im Dunkeln bemerken Lichtträger immer. */
export function canSee(c: Campaign, a: CombatUnit, t: CombatUnit): boolean {
  if (!c.combat?.dark || t.x === null || t.y === null || a.side === 'enemy' || t.revealed) return true;
  return litForHeroes(c, c.combat, t.x, t.y);
}

/** Steht ein kampffähiger Feind direkt neben der Einheit? (Nachteil für Fernangriffe) */
export function foeAdjacent(c: Campaign, u: CombatUnit): boolean {
  return !!c.combat?.units.some((x) => isHostile(u, x) && alive(c, x) && !helpless(unitStats(c, x).conditions) && adjacentTo(u, x));
}

// ---------- Was darf die Einheit gerade tun? ----------

export type Cost = 'aktion' | 'bonus' | 'reaktion' | 'frei';
export interface ActionOutcome { ok: boolean; text: string; rolls: DiceRoll[]; amount?: number; hit?: boolean; crit?: boolean; heal?: boolean; pending?: PendingDamage }
const fail = (text: string): ActionOutcome => ({ ok: false, text, rolls: [] });

/** Liefert den Grund, warum eine Handlung nicht geht – oder null. */
export function blockedBy(c: Campaign, u: CombatUnit, cost: Cost): string | null {
  const cb = c.combat!;
  if (cb.loose) return null;
  if (!cb.started) return 'Der Kampf hat noch nicht begonnen.';
  const h = helpless(unitStats(c, u).conditions);
  if (h) return `${u.name} ist ${h.toLowerCase()} und kann nicht handeln.`;
  if (cost === 'reaktion') return u.reacted ? `${u.name} hat die Reaktion schon verbraucht.` : null;
  if (activeUnit(cb)?.id !== u.id) return `${u.name} ist nicht am Zug.`;
  if (cost === 'aktion' && u.acted) return `${u.name} hat die Aktion in diesem Zug schon verbraucht.`;
  if (cost === 'bonus' && u.bonusUsed) return `${u.name} hat die Bonusaktion in diesem Zug schon verbraucht.`;
  return null;
}

function pay(unitId: string, cost: Cost) {
  setUnit(unitId, (u) => { if (cost === 'aktion') { u.acted = true; u.attacksLeft = 0; } if (cost === 'bonus') u.bonusUsed = true; if (cost === 'reaktion') u.reacted = true; });
}

/** Womit wird dieser Angriff bezahlt? Folgeangriffe, Nebenhand und Kampfkunst inbegriffen. */
export function attackCost(c: Campaign, u: CombatUnit, opt: { offHand?: boolean; name: string; melee?: boolean }): { cost: Cost; why: string | null } {
  const cb = c.combat!;
  if (cb.loose) return { cost: 'frei', why: null };
  const base = blockedBy(c, u, 'frei');
  if (base) return { cost: 'aktion', why: base };
  if ((u.attacksLeft ?? 0) > 0 && !opt.offHand) return { cost: 'frei', why: null };
  if (opt.offHand) return u.attackedWith ? { cost: 'bonus', why: blockedBy(c, u, 'bonus') } : { cost: 'bonus', why: 'Nebenhand erst nach einem Angriff mit der Haupthand.' };
  if (!u.acted) return { cost: 'aktion', why: null };
  const ch = unitStats(c, u).ch;
  const extra = ch && u.attackedWith && ((opt.name === 'Waffenloser Schlag') || (u.raging && opt.melee && hasFeature(ch, 'Raserei')));
  if (extra) return { cost: 'bonus', why: blockedBy(c, u, 'bonus') };
  return { cost: 'aktion', why: blockedBy(c, u, 'aktion') };
}

// ---------- Bewegung ----------

/** Verbleibende Bewegung in Metern (Zustände, Sprint, Verlangsamung). Kriechen kostet doppelt. */
export function moveLeft(c: Campaign, u: CombatUnit): number {
  const st = unitStats(c, u);
  if (rooted(st.conditions)) return 0;
  const left = Math.max(0, st.speed - (u.slowed ? 3 : 0) + (u.dashed ?? 0) - u.movedThisTurn);
  return st.conditions.includes('Liegend') ? left / 2 : left;
}

/** Einheit versetzen und mit Feldnamen protokollieren. `cost` = Bewegung in Metern, null = Korrektur ohne Folgen. */
export function placeUnit(unitId: string, x: number, y: number, cost: number | null) {
  const u = unitById(unitId);
  if (!u) return;
  const c = camp();
  const from = at(u);
  if (u.x !== null && cost !== null && c.combat!.started && !c.combat!.loose && !u.disengaged && !u.traits?.includes('flink')) {
    const ghost = { ...u, x, y };
    for (const f of c.combat!.units) {
      if (!isHostile(u, f) || !alive(c, f) || f.reacted || helpless(unitStats(c, f).conditions) || !adjacentTo(u, f) || adjacentTo(ghost, f)) continue;
      if (!canSee(c, f, u)) continue;
      opportunity(f.id, unitId);
      if (!alive(camp(), unitById(unitId)!)) return;
    }
  }
  const prone = unitStats(c, u).conditions.includes('Liegend');
  setUnit(unitId, (z) => { z.x = x; z.y = y; if (cost) z.movedThisTurn += cost * (prone ? 2 : 1); });
  const to = cellName(x, y);
  if (u.x === null) combatLog(`${u.name} wird auf ${to} aufgestellt.`);
  else combatLog(`${u.name} ${prone && cost ? 'kriecht' : 'zieht'} von ${from} nach ${to}${cost ? ` (${formatMeters(cost)})` : ' (Korrektur)'}.`);
}

/** Gelegenheitsangriff als Reaktion, wenn jemand aus der Nahkampfreichweite läuft. */
function opportunity(attackerId: string, moverId: string) {
  const a = unitById(attackerId)!;
  const ch = unitStats(camp(), a).ch;
  const opt = ch ? heroAttackOptions(ch).filter((o) => o.reach.melee > 0 && !o.offHand).sort((x, y) => y.bonus - x.bonus)[0] : enemyAttacks(a).find((o) => o.reach.melee > 0);
  if (!opt) return;
  setUnit(attackerId, (u) => { u.reacted = true; });
  combatLog(`${unitById(moverId)!.name} verlässt den Nahkampf: Gelegenheitsangriff von ${label(a)}!`);
  attackWith(attackerId, moverId, { ...opt, reaction: true });
}

// ---------- Angriffe ----------

export interface AttackOption { name: string; bonus: number; damage: string; damageType?: string; reach: Reach; offHand?: boolean; finesse?: boolean; weapon?: boolean; reaction?: boolean; spell?: SpellInfo }
export interface HeroAttackOption extends AttackOption { key: string; damageType: string; proficient: boolean; note?: string }

export function heroAttackOptions(ch: Character): HeroAttackOption[] {
  const st = effectiveStats(ch);
  const out: HeroAttackOption[] = st.attacks.map((a) => ({ key: `g-${a.id}`, name: a.name, bonus: a.bonus, damage: withMod(a.damage, a.damageMod), damageType: a.damageType, reach: parseReach(a.range, { ranged: a.ranged, name: a.name }), proficient: a.proficient, note: a.notes, offHand: a.offHand, finesse: a.finesse || a.ranged, weapon: true }));
  // selbst eingetragene Angriffe aus dem Charakterbogen
  ch.attacks.forEach((a) => {
    if (out.some((o) => o.name === a.name)) return;
    const own = a.name === 'Waffenloser Schlag' ? withMod(ch.level >= 5 ? '1W6' : '1W4', abilityMod(ch.abilities[a.ability])) : a.damage;
    out.push({ key: `a-${a.id}`, name: a.name, bonus: attackBonus(ch, a.ability, a.proficient, a.bonusExtra), damage: own, damageType: a.damageType, reach: parseReach(undefined, { name: a.name, ranged: RANGED.test(a.name) }), proficient: a.proficient, weapon: true });
  });
  if (!out.length) out.push({ key: 'faust', name: 'Fausthieb', bonus: attackBonus(ch, 'str', true, 0), damage: String(Math.max(1, 1 + abilityMod(ch.abilities.str))), damageType: 'Wucht', reach: parseReach(undefined, {}), proficient: true, weapon: true });
  return out;
}

export interface EnemyAttackOption extends ParsedAttack { reach: Reach; damageType: string; weapon: boolean }
export function enemyAttacks(u: CombatUnit): EnemyAttackOption[] {
  return parseEnemyAttacks(u.attacks ?? '').map((a) => ({ ...a, damageType: a.extra, weapon: true, reach: parseReach(undefined, { name: a.name, ranged: RANGED.test(a.name) }) }));
}

export function spellReach(range: string | undefined): Reach {
  if (!range) return { melee: 0, normal: 36, long: 36, ranged: true, label: '36 m' };
  return parseReach(range, { spell: true });
}

/** Ausstehender Schadenswurf nach einem Treffer bzw. misslungenem Rettungswurf. */
export interface PendingDamage { actorId: string; targets: { id: string; half: boolean }[]; what: string; damage: string; damageType?: string; crit: boolean; notes: string[]; melee?: boolean; weapon?: boolean; after?: SpellInfo['after']; bite?: boolean }

export interface AttackPreview { ok: boolean; mode: RollMode; text: string; pro: string[]; contra: string[]; cover: 0 | 2 | 5; how: string; autoCrit: boolean }

/** Alles, was vor dem Wurf feststeht: Reichweite, Sicht, Deckung, Vorteil und Nachteil. */
export function previewAttack(c: Campaign, a: CombatUnit, t: CombatUnit, reach: Reach, manual: RollMode = 'normal', ignoreCover = false): AttackPreview {
  const none = { mode: 'normal' as RollMode, pro: [], contra: [], cover: 0 as const, how: '', autoCrit: false };
  const cb = c.combat!;
  if (!canSee(c, a, t)) return { ok: false, text: `${t.name} ist im Dunkeln nicht zu sehen`, ...none };
  const rc = checkRange(reach, distance(a, t), foeAdjacent(c, a));
  if (!rc.ok) return { ok: false, text: rc.text, ...none };
  const melee = rc.how === 'Nahkampf';
  const sight = sightLine(cb, pos(a), pos(t), (u) => alive(c, u));
  if (!sight.visible) return { ok: false, text: `keine Sichtlinie zu ${t.name}`, ...none };
  const as = unitStats(c, a), ts = unitStats(c, t);
  const { pro, contra, autoCrit } = conditionMode({ conds: as.conditions, unit: a }, { conds: ts.conditions, unit: t }, melee);
  if (rc.mode === 'nachteil') contra.push(distance(a, t) > reach.normal + 1e-9 ? `über ${formatMeters(reach.normal)}` : 'Feind direkt daneben');
  if (manual === 'vorteil') pro.push('angesagt');
  if (manual === 'nachteil') contra.push('angesagt');
  if (a.traits?.includes('rudel') && cb.units.some((x) => x.id !== a.id && !isHostile(a, x) && alive(c, x) && adjacentTo(x, t))) pro.push('Rudeltaktik');
  if (cb.dark && a.side === 'enemy' && a.x !== null && a.y !== null) {
    if (a.traits?.includes('dunkelsicht')) { if (!a.revealed && !litForHeroes(c, cb, a.x, a.y)) pro.push('Angriff aus der Dunkelheit'); }
    else if (!c.light && !adjacentTo(a, t)) contra.push('sieht im Dunkeln schlecht');
  }
  if (as.ch && effectiveStats(as.ch).armorPenalty) contra.push('ungeübte Rüstung');
  const cover = ignoreCover ? 0 : sight.cover;
  const mode = resolveMode(pro, contra);
  const bits = [`${rc.how}, ${formatMeters(distance(a, t))}`];
  if (cover) bits.push(`Deckung +${cover} (${sight.why})`);
  if (mode === 'vorteil') bits.push(`Vorteil: ${pro.join(', ')}`);
  if (mode === 'nachteil') bits.push(`Nachteil: ${contra.join(', ')}`);
  if (pro.length && contra.length) bits.push('Vor- und Nachteil heben sich auf');
  return { ok: true, mode, text: bits.join(' · '), pro, contra, cover, how: rc.how, autoCrit };
}

/** Reichweite und Umstände für die Anzeige auf den Knöpfen. */
export function rangeFor(actorId: string, targetId: string, reach: Reach, manual: RollMode = 'normal') {
  const a = unitById(actorId), t = unitById(targetId);
  return a && t ? previewAttack(camp(), a, t, reach, manual) : null;
}

/** Schritt 1: Angriffswurf gegen die RK des Ziels. Bei Treffer liefert er `pending` für den Schaden. */
export function rollAttack(actorId: string, targetId: string, opt: AttackOption, manual: RollMode = 'normal'): ActionOutcome {
  let c = camp();
  const a = unitById(actorId), t = unitById(targetId);
  if (!a || !t) return fail('Angreifer oder Ziel fehlt.');
  if (!isHostile(a, t)) return fail(`${t.name} ist ein Verbündeter – bitte einen Gegner als Ziel wählen.`);
  if (!alive(c, t)) return fail(`${t.name} ist bereits kampfunfähig.`);
  const pv = previewAttack(c, a, t, opt.reach, manual);
  if (!pv.ok) return fail(`${opt.name}: ${pv.text}.`);
  const melee = pv.how === 'Nahkampf';
  const as = unitStats(c, a);
  if (!opt.reaction && !opt.spell) {
    const { cost, why } = attackCost(c, a, { ...opt, melee });
    if (why) return fail(why);
    const more = as.ch ? (hasFeature(as.ch, 'Zusätzlicher Angriff') ? 1 : 0) : (a.multi ?? 1) - 1;
    setUnit(actorId, (u) => {
      if (cost === 'aktion') { u.acted = true; u.attacksLeft = more; }
      else if (cost === 'bonus') u.bonusUsed = true;
      else if (u.attacksLeft) u.attacksLeft--;
      u.attackedWith = true;
    });
  }
  const ac = unitStats(c, t).ac + pv.cover;
  const expr = `W20${opt.bonus ? fmtMod(opt.bonus) : ''}`;
  let r = roll(expr, { label: `${opt.name} → ${t.name}`, roller: a.name, mode: pv.mode });
  const rolls: DiceRoll[] = [r];
  let lucky = '';
  if (r.natural === 1 && as.ch && hasFeature(as.ch, 'Glückspilz')) { r = roll(expr, { label: `${opt.name} → ${t.name} (Glückspilz)`, roller: a.name }); rolls.push(r); lucky = ' (Glückspilz: 1 neu gewürfelt)'; }
  let total = r.total;
  const plus: string[] = [];
  if (a.blessed) { const b = roll('1W4', { label: 'Segen', roller: a.name }); rolls.push(b); total += b.total; plus.push(`Segen +${b.total}`); }
  if (a.inspired) { const b = roll('1W6', { label: 'Bardische Inspiration', roller: a.name }); rolls.push(b); total += b.total; plus.push(`Inspiration +${b.total}`); }
  pushRolls(rolls);
  const nat = r.natural ?? 0;
  let crit = nat === 20 || (nat === 19 && !!opt.weapon && !!as.ch && hasFeature(as.ch, 'Verbesserter kritischer Treffer'));
  let hit = crit || (nat !== 1 && total >= ac);
  if (hit && pv.autoCrit) crit = true;
  // verbrauchte Wirkungen
  setUnit(actorId, (u) => { u.rattled = false; u.inspired = false; u.revealed = true; });
  setUnit(targetId, (u) => { u.marked = false; });
  if (as.conditions.includes('Versteckt')) setCondition(actorId, 'Versteckt', false);
  if (as.conditions.includes('Unsichtbar')) { setCondition(actorId, 'Unsichtbar', false); if (a.concentration === 'Unsichtbarkeit') breakConcentration(actorId, 'Angriff'); }
  // Reaktion „Schild“
  c = camp();
  const ts = unitStats(c, t);
  let shield = '';
  if (hit && !crit && ts.ch && t.autoShield !== false && !t.reacted && total < ac + 5 && !helpless(ts.conditions) && ts.ch.spells.some((s) => s.name === 'Schild' && s.prepared) && freeSlots(ts.ch, 1) > 0 && !effectiveStats(ts.ch).armorPenalty) {
    useSlot(ts.ch.id, 1);
    setUnit(targetId, (u) => { u.reacted = true; u.shielded = true; });
    hit = false;
    shield = ` ${t.name} reißt den Zauber „Schild“ hoch (RK ${ac + 5}) – abgewehrt!`;
  }
  const modeTxt = pv.mode === 'normal' ? '' : pv.mode === 'vorteil' ? `, Vorteil: ${pv.pro.join(', ')}` : `, Nachteil: ${pv.contra.join(', ')}`;
  const text = `${label(a)} greift ${label(t)} mit ${opt.name} an (${pv.how}, ${formatMeters(distance(a, t))}${modeTxt}): ${total}${plus.length ? ` (${plus.join(', ')})` : ''}${nat === 1 ? ' (natürliche 1)' : ''}${lucky} gegen RK ${ac}${pv.cover ? ` mit Deckung` : ''} – ${shield ? 'eigentlich getroffen.' + shield : crit ? 'KRITISCHER TREFFER.' : hit ? 'Treffer.' : 'verfehlt.'}`;
  combatLog(text);
  if (!hit || !opt.damage) return { ok: true, text, rolls, hit, crit: hit && crit };
  // Zusatzschaden
  const notes: string[] = [];
  let damage = opt.damage;
  const now = unitById(actorId)!;
  if (as.ch && opt.weapon) {
    const ally = c.combat!.units.some((x) => x.id !== a.id && !isHostile(a, x) && alive(c, x) && adjacentTo(x, t));
    if (hasFeature(as.ch, 'Hinterhältiger Angriff') && opt.finesse && !now.sneaked && pv.mode !== 'nachteil' && (pv.mode === 'vorteil' || ally)) {
      damage = `${damage}+${Math.ceil(as.ch.level / 2)}W6`; notes.push('Hinterhältiger Angriff'); setUnit(actorId, (u) => { u.sneaked = true; });
    }
    if (hasFeature(as.ch, 'Koloss-Schlächter') && !now.sneaked && ts.hp < ts.maxHp) { damage = `${damage}+1W8`; notes.push('Koloss-Schlächter'); setUnit(actorId, (u) => { u.sneaked = true; }); }
    if (a.raging && melee) { damage = `${damage}+2`; notes.push('Kampfrausch +2'); }
  }
  if (t.hexedBy === actorId) { damage = `${damage}+1W6`; notes.push('Hexenfluch'); }
  return { ok: true, text, rolls, hit, crit, pending: { actorId, targets: [{ id: targetId, half: false }], what: opt.name, damage: mergeMods(damage), damageType: opt.damageType, crit, notes, melee, weapon: opt.weapon, after: opt.spell?.after, bite: !as.ch } };
}

/** „1W8+3+1W6+2“ → „1W8+1W6+5“: Würfel behalten, feste Boni zusammenfassen. */
export function mergeMods(expr: string): string {
  const dice: string[] = [];
  let mod = 0;
  expr.replace(/\s+/g, '').replace(/([+-]?)(\d*W\d+|\d+)/gi, (_m, s, v) => { if (/W/i.test(v)) dice.push(v); else mod += (s === '-' ? -1 : 1) * parseInt(v, 10); return ''; });
  return dice.length ? `${dice.join('+')}${mod ? fmtMod(mod) : ''}` : String(mod);
}

/** Paladin: Zauberplatz verbrennen und Schaden erhöhen – nach einem Nahkampftreffer, vor dem Schadenswurf. */
export function canSmite(c: Campaign, p: PendingDamage): boolean {
  const u = c.combat?.units.find((x) => x.id === p.actorId);
  const ch = u && unitStats(c, u).ch;
  return !!ch && !!p.melee && !!p.weapon && hasFeature(ch, 'Göttliches Niederstrecken') && freeSlots(ch, 1) > 0 && !p.notes.includes('Göttliches Niederstrecken');
}
export function addSmite(p: PendingDamage): PendingDamage {
  const ch = unitStats(camp(), unitById(p.actorId)!).ch!;
  const lvl = useSlot(ch.id, 1);
  return lvl === null ? p : { ...p, damage: mergeMods(`${p.damage}+${1 + lvl}W8`), notes: [...p.notes, 'Göttliches Niederstrecken'] };
}

/** Schritt 2: Schaden würfeln (kritisch = doppelte Würfel, ggf. halbiert) und abziehen. */
export function rollDamage(p: PendingDamage): ActionOutcome {
  const a = unitById(p.actorId);
  if (!a || !camp().combat) return fail('Angreifer fehlt.');
  const flat = /^\d+$/.test(p.damage);
  const r = flat ? undefined : roll(p.crit ? critExpression(p.damage) : p.damage, { label: `Schaden ${p.what}${p.crit ? ' (kritisch)' : ''}`, roller: a.name });
  const base = r ? r.total : parseInt(p.damage, 10);
  if (r) pushRolls([r]);
  const parts: string[] = [];
  let sum = 0;
  p.targets.forEach(({ id, half }) => {
    const t = unitById(id);
    if (!t || !alive(camp(), t)) { if (!t?.characterId) return; }
    let raw = Math.max(0, half ? Math.floor(base / 2) : base);
    const ts = unitStats(camp(), t!);
    let dodge = '';
    if (ts.ch && p.bite && !t!.reacted && hasFeature(ts.ch, 'Unheimliches Ausweichen') && !helpless(ts.conditions)) { raw = Math.floor(raw / 2); dodge = ', im letzten Moment weggedreht'; setUnit(id, (u) => { u.reacted = true; }); }
    const wasUp = ts.hp > 0;
    const res = hurt(id, raw, p.damageType, p.crit);
    sum += res.amount;
    parts.push(`${t!.name} erleidet ${res.amount}${p.damageType ? ` ${p.damageType}` : ''} Schaden${half ? ' (halbiert)' : ''}${res.note ? ` (${res.note})` : ''}${dodge}`);
    if (wasUp && alive(camp(), unitById(id)!)) afterHit(p, id);
  });
  const text = `${p.what}: ${parts.join('; ')}${p.crit ? ' – kritisch' : ''}${p.notes.length ? ` [${p.notes.join(', ')}]` : ''}.`;
  combatLog(text);
  return { ok: true, text, rolls: r ? [r] : [], amount: sum, hit: true, crit: p.crit };
}

/** Zusatzwirkungen nach einem Treffer: Gift, Umwerfen, Zurückstoßen, Markieren, Höllischer Tadel. */
function afterHit(p: PendingDamage, targetId: string) {
  const a = unitById(p.actorId)!, t = unitById(targetId)!;
  if (p.after === 'markiert') setUnit(targetId, (u) => { u.marked = true; });
  if (p.after === 'langsam') setUnit(targetId, (u) => { u.slowed = true; });
  if (p.after === 'abgelenkt') setUnit(targetId, (u) => { u.rattled = true; });
  if (p.after === 'heran') push(a, t, -2);
  if (p.after === 'weg' && !p.targets.find((x) => x.id === targetId)?.half) push(a, t, 2);
  if (p.bite && p.melee && a.traits?.includes('umwerfen') && !unitStats(camp(), t).conditions.includes('Liegend')) {
    if (!save(t, 'str', 11, 'Umwerfen').ok) { setCondition(targetId, 'Liegend', true); combatLog(`${t.name} wird umgeworfen und liegt am Boden.`); }
  }
  if (p.bite && p.melee && a.traits?.includes('gift')) {
    const s = save(t, 'con', 11, 'Gift');
    const g = roll('2W6', { label: 'Gift', roller: a.name });
    pushRolls([g]);
    const res = hurt(targetId, s.ok ? Math.floor(g.total / 2) : g.total, 'Gift', false);
    combatLog(`Gift brennt in ${t.name}s Adern: ${res.amount} Schaden${s.ok ? ' (halbiert)' : ''}.`);
  }
  const ts = unitStats(camp(), unitById(targetId)!);
  const me = unitById(targetId)!;
  if (p.bite && ts.ch && ts.hp > 0 && me.autoRebuke && !me.reacted && ts.ch.spells.some((s) => s.name === 'Höllischer Tadel') && freeSlots(ts.ch, 1) > 0 && distance(me, a) <= 18) {
    useSlot(ts.ch.id, 1);
    setUnit(targetId, (u) => { u.reacted = true; });
    const s = save(a, 'dex', spellSaveDc(ts.ch) ?? 10, 'Höllischer Tadel');
    const g = roll('2W10', { label: 'Höllischer Tadel', roller: me.name });
    pushRolls([g]);
    const res = hurt(a.id, s.ok ? Math.floor(g.total / 2) : g.total, 'Feuer', false);
    combatLog(`${me.name} antwortet mit Höllischem Tadel: ${a.name} erleidet ${res.amount} Feuer Schaden.`);
  }
}

/** Ziel schieben (n > 0) oder ziehen (n < 0), bis etwas im Weg ist. */
function push(a: CombatUnit, t: CombatUnit, n: number) {
  if (a.x === null || a.y === null || t.x === null || t.y === null) return;
  const s = Math.sign(n), dx = Math.sign(t.x - a.x) * s, dy = Math.sign(t.y - a.y) * s;
  let { x, y } = pos(t);
  const cb = camp().combat!;
  for (let i = 0; i < Math.abs(n); i++) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= cb.cols || ny >= cb.rows || isBlocked(cb, nx, ny) || cb.units.some((u) => u.id !== t.id && u.x === nx && u.y === ny && alive(camp(), u))) break;
    x = nx; y = ny;
  }
  if (x === t.x && y === t.y) return;
  setUnit(t.id, (u) => { u.x = x; u.y = y; });
  combatLog(`${t.name} wird nach ${cellName(x, y)} ${n > 0 ? 'gestoßen' : 'gezogen'}.`);
}

/** Rettungswurf einer Einheit, inklusive Zuständen und Volksfähigkeiten. */
function save(u: CombatUnit, ab: Ability, dc: number, against: string): { ok: boolean; roll?: DiceRoll; text: string } {
  const st = unitStats(camp(), u);
  const lbl = ABILITY_LABELS[ab].short;
  const m = saveMode(st.conditions, ab);
  if (m === 'auto') { const text = `${u.name}: ${lbl}-Rettungswurf misslingt automatisch`; combatLog(`${text} (${against}).`); return { ok: false, text }; }
  const bonus = st.ch ? savingThrowBonus(st.ch, ab) + effectiveStats(st.ch).saveBonus : u.saves?.[ab] ?? 0;
  const pro: string[] = [], contra: string[] = [];
  if (m === 'nachteil') contra.push('festgesetzt');
  if (st.ch && against === 'Gift' && hasFeature(st.ch, 'Zwergische Unverwüstlichkeit')) pro.push('Zwerg');
  if (st.ch && ab === 'dex' && hasFeature(st.ch, 'Gefahrengespür')) pro.push('Gefahrengespür');
  if (u.dodging && ab === 'dex') pro.push('weicht aus');
  const r = roll(`W20${bonus ? fmtMod(bonus) : ''}`, { label: `${lbl}-Rettungswurf gegen ${against}`, roller: u.name, dc, mode: resolveMode(pro, contra) });
  pushRolls([r]);
  const text = `${u.name}: ${lbl}-Rettungswurf ${r.total} gegen SG ${dc} – ${r.success ? 'geschafft' : 'misslungen'}`;
  combatLog(`${text} (${against}).`);
  return { ok: !!r.success, roll: r, text };
}

/** Komplett (für automatische Gegnerzüge und Reaktionen): Angriff und bei Treffer sofort Schaden. */
export function attackWith(actorId: string, targetId: string, opt: AttackOption, mode: RollMode = 'normal'): ActionOutcome {
  const r = rollAttack(actorId, targetId, opt, mode);
  if (!r.ok || !r.pending) return r;
  const d = rollDamage(r.pending);
  return { ...r, text: `${r.text} ${d.text}`, rolls: [...r.rolls, ...d.rolls], amount: d.amount };
}

// ---------- Zauber ----------

/** Freien Zauberplatz (niedrigster passender Grad) verbrauchen. Liefert den Grad oder null. */
function useSlot(charId: string, minLevel: number): number | null {
  const ch = camp().characters.find((x) => x.id === charId);
  const slot = ch?.spellSlots.filter((s) => s.level >= minLevel && s.used < s.max).sort((a, b) => a.level - b.level)[0];
  if (!slot) return null;
  update((d) => { const s = d.characters.find((x) => x.id === charId)?.spellSlots.find((y) => y.level === slot.level); if (s) s.used++; });
  return slot.level;
}

export function freeSlots(ch: Character, minLevel: number) {
  return ch.spellSlots.filter((s) => s.level >= minLevel).reduce((n, s) => n + Math.max(0, s.max - s.used), 0);
}

export const spellCost = (i: SpellInfo | undefined): Cost => i?.cost ?? 'aktion';

/** Wen trifft ein Flächenzauber? Kegel und Wellen lassen den Zauberer aus, Kugeln nicht. */
export function areaTargets(c: Campaign, a: CombatUnit, t: CombatUnit, info: SpellInfo): CombatUnit[] {
  if (!info.area || a.x === null || t.x === null) return [];
  const cells = areaCells(c.combat!, pos(a), pos(t), info.area);
  return c.combat!.units.filter((u) => u.x !== null && alive(c, u) && cells.has(`${u.x},${u.y}`));
}

/**
 * Zauber wirken. Angriffszauber: Angriffswurf (Schaden folgt als eigener Schritt).
 * Rettungswurfzauber: jedes Ziel würfelt (Schaden folgt als eigener Schritt). Heilung/automatisch: ein Wurf.
 */
export function castSpell(actorId: string, spellId: string, targetId: string | null, mode: RollMode = 'normal'): ActionOutcome {
  const c = camp();
  const a = unitById(actorId);
  const ch = a?.characterId ? c.characters.find((x) => x.id === a.characterId) : undefined;
  const sp = ch?.spells.find((s) => s.id === spellId);
  if (!a || !ch || !sp) return fail('Zauber nicht gefunden.');
  const info = spellInfo(sp);
  if (!info) return fail(`Für „${sp.name}“ ist keine Spielmechanik hinterlegt – bitte frei würfeln.`);
  if (effectiveStats(ch).armorPenalty) return fail(`${ch.name} trägt Rüstung oder Schild ohne Übung und kann deshalb nicht zaubern.`);
  const cost = spellCost(info);
  const why = blockedBy(c, a, cost);
  if (why) return fail(why);
  const t = targetId ? unitById(targetId) : undefined;
  const offensive = info.kind === 'angriff' || info.kind === 'rettungswurf' || info.kind === 'auto' || info.effect === 'schlaf' || info.effect === 'fluch';
  if (offensive && !t) return fail('Bitte zuerst ein Ziel wählen.');
  if (offensive && !isHostile(a, t!)) return fail(`${t!.name} ist ein Verbündeter – bitte einen Gegner als Ziel wählen.`);
  if (offensive && !alive(c, t!)) return fail(`${t!.name} ist bereits kampfunfähig.`);
  const reach = spellReach(info.range);
  const heal = info.kind === 'heilung';
  const friend = t && !isHostile(a, t) ? t : a;
  const target = offensive ? t! : friend;
  if (target.id !== a.id && (offensive || heal || info.effect === 'unsichtbar')) {
    const pv = previewAttack(c, a, target, reach, 'normal', true);
    if (!pv.ok) return fail(`${sp.name}: ${pv.text}.`);
  }
  let slotText = '', slotLevel = sp.level;
  if (sp.level > 0) {
    const lvl = useSlot(ch.id, sp.level);
    if (lvl === null) return fail(`Kein freier Zauberplatz ab Grad ${sp.level} mehr.`);
    slotLevel = lvl;
    slotText = ` (Zauberplatz Grad ${lvl})`;
  }
  pay(actorId, cost);
  if (offensive || info.kind === 'effekt') setCondition(actorId, 'Versteckt', false);
  const dmg = info.damage ? (sp.level === 0 ? cantripDamage(info.damage, ch.level) : info.damage) : '';
  const name = `${sp.name}${slotText}`;
  if (info.concentration) startConcentration(actorId, sp.name);

  if (info.kind === 'angriff') {
    const extra = sp.name === 'Schauriger Strahl' && hasFeature(ch, 'Schauriges Verderben') ? abilityMod(ch.abilities.cha) : 0;
    return rollAttack(actorId, t!.id, { name, bonus: spellAttackBonus(ch) ?? 0, damage: withMod(dmg, extra), damageType: info.damageType, reach, spell: info }, mode);
  }
  if (info.kind === 'rettungswurf') {
    const ab = info.save as Ability;
    const dc = spellSaveDc(ch) ?? 10;
    const list = info.area ? areaTargets(c, a, t!, info) : [t!];
    combatLog(`${label(a)} wirkt ${name}${info.area ? ` in Richtung ${label(t!)}` : ` auf ${label(t!)}`}${list.length > 1 ? ` und trifft ${list.map((x) => x.name).join(', ')}` : ''}.`);
    const res = list.map((x) => ({ u: x, s: save(x, ab, dc, sp.name) }));
    if (info.condition) res.filter((x) => !x.s.ok).forEach(({ u }) => { setCondition(u.id, info.condition!, true); setUnit(u.id, (z) => { z.holdDc = dc; z.heldBy = actorId; }); });
    const hitList = res.filter((x) => !x.s.ok || info.halfOnSave).map((x) => ({ id: x.u.id, half: x.s.ok }));
    const text = `${sp.name}: ${res.map((x) => x.s.text).join('; ') || 'niemand steht in der Fläche'}${info.condition && res.some((x) => !x.s.ok) ? ` – ${info.condition.toLowerCase()}!` : '.'}`;
    return { ok: true, text, rolls: res.flatMap((x) => (x.s.roll ? [x.s.roll] : [])), hit: res.some((x) => !x.s.ok), pending: dmg && hitList.length ? { actorId, targets: hitList, what: sp.name, damage: dmg, damageType: info.damageType, crit: false, notes: [], after: info.after } : undefined };
  }
  if (info.kind === 'auto') {
    const r = roll(dmg, { label: `Schaden ${sp.name}`, roller: a.name });
    pushRolls([r]);
    const res = hurt(t!.id, r.total, info.damageType, false);
    const text = `${label(a)} wirkt ${name} auf ${label(t!)}: trifft automatisch, ${res.amount}${info.damageType ? ` ${info.damageType}` : ''} Schaden.`;
    combatLog(text);
    return { ok: true, text, rolls: [r], amount: res.amount, hit: true };
  }
  if (heal) {
    const life = sp.level > 0 && hasFeature(ch, 'Göttliche Domäne: Leben') ? 2 + slotLevel : 0;
    const r = roll(withMod(dmg, (info.addMod ? spellMod(ch) : 0) + life), { label: `Heilung ${sp.name}`, roller: a.name });
    pushRolls([r]);
    const text = `${label(a)} heilt ${friend.id === a.id ? 'sich' : label(friend)} mit ${name}: +${r.total} TP${life ? ` (davon ${life} durch die Domäne des Lebens)` : ''}.`;
    combatLog(text);
    changeUnitHp(friend.id, r.total);
    return { ok: true, text, rolls: [r], amount: r.total, heal: true };
  }
  // Effekte
  let text = '';
  const rolls: DiceRoll[] = [];
  if (info.effect === 'schlaf') {
    const r = roll(dmg, { label: sp.name, roller: a.name });
    rolls.push(r); pushRolls([r]);
    let pool = r.total;
    const asleep: string[] = [];
    areaTargets(c, a, t!, info).filter((u) => u.id !== a.id && !u.undead && !(unitStats(c, u).ch && hasFeature(unitStats(c, u).ch!, 'Feenblut'))).sort((x, y) => unitStats(c, x).hp - unitStats(c, y).hp).forEach((u) => {
      const hp = unitStats(c, u).hp;
      if (hp > pool) { pool = 0; return; }
      pool -= hp; asleep.push(u.name); setCondition(u.id, 'Schlafend', true);
    });
    text = `${label(a)} wirkt ${name} (${r.total} TP): ${asleep.length ? `${asleep.join(', ')} ${asleep.length > 1 ? 'schlafen' : 'schläft'} ein` : 'niemand schläft ein'}.`;
  } else if (info.effect === 'fluch') { setUnit(t!.id, (u) => { u.hexedBy = actorId; }); text = `${label(a)} belegt ${label(t!)} mit dem Hexenfluch: +1W6 Schaden bei jedem Treffer.`; }
  else if (info.effect === 'segen') {
    const list = c.combat!.units.filter((u) => !isHostile(a, u) && alive(c, u) && distance(a, u) <= 9 + 1e-9).slice(0, 3);
    update((d) => d.combat!.units.forEach((u) => { if (list.some((x) => x.id === u.id)) u.blessed = true; }));
    text = `${label(a)} segnet ${list.map((u) => u.name).join(', ')}: +1W4 auf Angriffe.`;
  } else if (info.effect === 'schild') { setUnit(actorId, (u) => { u.shielded = true; }); text = `${label(a)} wirkt Schild: +5 RK bis zum nächsten eigenen Zug.`; }
  else if (info.effect === 'nebelschritt') { setUnit(actorId, (u) => { u.disengaged = true; u.dashed = (u.dashed ?? 0) + 9; }); text = `${label(a)} löst sich in Nebel auf: 9 m zusätzliche Bewegung ohne Gelegenheitsangriffe.`; }
  else if (info.effect === 'unsichtbar') { setCondition(friend.id, 'Unsichtbar', true); text = `${label(friend)} wird unsichtbar.`; }
  else if (info.effect === 'licht') { update((d) => { d.light = { kind: 'Lichtzauber', hoursLeft: 1 }; }); text = `${label(a)} lässt einen Gegenstand hell aufleuchten.`; }
  else { const extra = dmg ? roll(dmg, { label: sp.name, roller: a.name }) : undefined; if (extra) { rolls.push(extra); pushRolls([extra]); } text = `${label(a)} wirkt ${name}${t ? ` auf ${label(t)}` : ''}${extra ? ` – Wurf: ${extra.total}` : ''}. ${info.short}`; }
  combatLog(text);
  return { ok: true, text, rolls };
}

// ---------- Weitere Handlungen ----------

export type Maneuver = 'sprint' | 'ausweichen' | 'rueckzug' | 'verstecken' | 'aufstehen' | 'befreien' | 'fackel';
export const MANEUVERS: Record<Exclude<Maneuver, 'aufstehen' | 'befreien' | 'fackel'>, { label: string; hint: string }> = {
  sprint: { label: 'Sprint', hint: 'doppelte Bewegung' },
  ausweichen: { label: 'Ausweichen', hint: 'Angriffe gegen dich mit Nachteil' },
  rueckzug: { label: 'Rückzug', hint: 'weggehen ohne Gelegenheitsangriff' },
  verstecken: { label: 'Verstecken', hint: 'nächster Angriff mit Vorteil' },
};

export function maneuver(actorId: string, what: Maneuver): ActionOutcome {
  const c = camp();
  const u = unitById(actorId);
  if (!u) return fail('Einheit fehlt.');
  const st = unitStats(c, u);
  if (what === 'aufstehen') {
    const need = st.speed / 2;
    if (rooted(st.conditions) || st.speed - u.movedThisTurn < need - 1e-9) return fail('Nicht genug Bewegung zum Aufstehen.');
    setCondition(actorId, 'Liegend', false);
    setUnit(actorId, (x) => { x.movedThisTurn += need; });
    combatLog(`${u.name} steht auf (${formatMeters(need)}).`);
    return { ok: true, text: `${u.name} steht wieder.`, rolls: [] };
  }
  if (what === 'fackel') {
    const r = c.partyResources.find((x) => /fackel/i.test(x.name));
    if (c.light) return fail('Es brennt bereits ein Licht.');
    if (!r || r.current < 1) return fail('Keine Fackeln mehr.');
    update((d) => { const x = d.partyResources.find((y) => y.id === r.id)!; x.current--; d.light = { kind: 'Fackel', hoursLeft: 1 }; });
    combatLog(`${u.name} entzündet eine Fackel. Schatten weichen zurück.`);
    return { ok: true, text: 'Die Fackel brennt: Licht im Umkreis von 12 m.', rolls: [] };
  }
  const cunning = st.ch && hasFeature(st.ch, 'Durchtriebene Handlung') && what !== 'ausweichen' && what !== 'befreien';
  const cost: Cost = cunning && !u.bonusUsed ? 'bonus' : 'aktion';
  const why = blockedBy(c, u, cost);
  if (why) return fail(why);
  if (what === 'befreien') {
    const dc = u.holdDc ?? 12;
    const b = st.ch ? Math.max(skillBonus(st.ch, 'athletik'), skillBonus(st.ch, 'akrobatik')) : u.saves?.str ?? 0;
    pay(actorId, 'aktion');
    const r = roll(`W20${b ? fmtMod(b) : ''}`, { label: 'Befreien', roller: u.name, dc });
    pushRolls([r]);
    if (r.success) { setCondition(actorId, 'Festgesetzt', false); setCondition(actorId, 'Gepackt', false); }
    const text = `${u.name} versucht sich zu befreien: ${r.total} gegen SG ${dc} – ${r.success ? 'frei!' : 'es hält.'}`;
    combatLog(text);
    return { ok: true, text, rolls: [r], hit: r.success };
  }
  if (what === 'verstecken') {
    const cb = c.combat!;
    const inBush = cb.obstacles.some((o) => o.t === 'busch' && o.x === u.x && o.y === u.y);
    const seen = cb.units.some((x) => isHostile(u, x) && alive(c, x) && x.x !== null && (() => { const s = sightLine(cb, pos(x), pos(u), (z) => alive(c, z)); return s.visible && s.cover < 5; })());
    if (seen && !inBush && !(cb.dark && !c.light)) return fail('Zum Verstecken brauchst du Gebüsch, gute Deckung oder Dunkelheit.');
    pay(actorId, cost);
    const b = st.ch ? skillBonus(st.ch, 'heimlichkeit') : 2;
    const r = roll(`W20${b ? fmtMod(b) : ''}`, { label: 'Heimlichkeit (Verstecken)', roller: u.name, dc: 12 });
    pushRolls([r]);
    if (r.success) setCondition(actorId, 'Versteckt', true);
    const text = `${u.name} versucht sich zu verstecken: ${r.total} gegen SG 12 – ${r.success ? 'verschwunden!' : 'entdeckt.'}`;
    combatLog(text);
    return { ok: true, text, rolls: [r], hit: r.success };
  }
  pay(actorId, cost);
  setUnit(actorId, (x) => { if (what === 'sprint') x.dashed = (x.dashed ?? 0) + st.speed; if (what === 'ausweichen') x.dodging = true; if (what === 'rueckzug') x.disengaged = true; });
  const text = `${u.name}: ${MANEUVERS[what as keyof typeof MANEUVERS].label} – ${MANEUVERS[what as keyof typeof MANEUVERS].hint}.`;
  combatLog(text);
  return { ok: true, text, rolls: [] };
}

/** Klassen- und Volksfähigkeiten mit begrenzten Einsätzen. */
export function useFeature(actorId: string, name: string, targetId: string | null): ActionOutcome {
  const c = camp();
  const u = unitById(actorId);
  const ch = u && unitStats(c, u).ch;
  const f = FEATURE_USES[name];
  if (!u || !ch || !f) return fail('Fähigkeit nicht verfügbar.');
  if (usesLeft(ch, name) <= 0) return fail(`${name} ist verbraucht – nach einer ${f.rest === 'kurz' ? 'kurzen' : 'langen'} Rast wieder da.`);
  const cost: Cost = f.cost === 'aktion' ? 'aktion' : f.cost === 'bonus' ? 'bonus' : 'frei';
  const why = blockedBy(c, u, cost);
  if (why) return fail(why);
  const t = targetId ? unitById(targetId) : undefined;
  const friend = t && !isHostile(u, t) ? t : undefined;
  const done = (text: string, rolls: DiceRoll[] = [], extra: Partial<ActionOutcome> = {}): ActionOutcome => { pay(actorId, cost); combatLog(text); return { ok: true, text, rolls, ...extra }; };
  switch (name) {
    case 'Durchschnaufen': {
      const r = roll(`1W10+${ch.level}`, { label: name, roller: u.name });
      pushRolls([r]); updateChar(ch.id, (x) => spendUse(x, name)); changeUnitHp(actorId, r.total);
      return done(`${u.name} schnauft durch: +${r.total} TP.`, [r], { amount: r.total, heal: true });
    }
    case 'Tatendrang':
      if (!u.acted) return fail('Erst die normale Aktion nutzen.');
      updateChar(ch.id, (x) => spendUse(x, name));
      setUnit(actorId, (x) => { x.acted = false; });
      return done(`${u.name} mobilisiert alle Kräfte: eine weitere Aktion!`);
    case 'Kampfrausch':
      if (u.raging) return fail('Der Kampfrausch läuft bereits.');
      updateChar(ch.id, (x) => spendUse(x, name));
      setUnit(actorId, (x) => { x.raging = true; });
      return done(`${u.name} verfällt in Kampfrausch: +2 Schaden, Waffenschaden halbiert.`);
    case 'Handauflegen': {
      const who = friend ?? u;
      if (who.id !== u.id && !adjacentTo(u, who)) return fail(`${who.name} steht nicht direkt daneben.`);
      const s = unitStats(c, who), n = Math.min(usesLeft(ch, name), s.maxHp - s.hp);
      if (n <= 0) return fail(`${who.name} ist unverletzt.`);
      updateChar(ch.id, (x) => spendUse(x, name, n)); changeUnitHp(who.id, n);
      return done(`${u.name} legt ${who.id === u.id ? 'sich' : who.name} die Hände auf: +${n} TP.`, [], { amount: n, heal: true });
    }
    case 'Bardische Inspiration':
      if (!friend) return fail('Bitte einen Verbündeten als Ziel wählen.');
      updateChar(ch.id, (x) => spendUse(x, name));
      setUnit(friend.id, (x) => { x.inspired = true; });
      return done(`${u.name} beflügelt ${friend.name}: +1W6 auf den nächsten Angriff.`);
    case 'Odemwaffe': {
      if (!t || !isHostile(u, t)) return fail('Bitte einen Gegner als Richtung wählen.');
      const info: SpellInfo = { kind: 'rettungswurf', area: { shape: 'kegel', size: 4.5 }, short: '' };
      const list = areaTargets(c, u, t, info);
      if (!list.length) return fail(`${t.name} ist zu weit weg (4,5-m-Kegel).`);
      const dc = 8 + abilityMod(ch.abilities.con) + Math.ceil(ch.level / 4) + 1;
      updateChar(ch.id, (x) => spendUse(x, name));
      const res = list.map((x) => ({ x, s: save(x, 'dex', dc, name) }));
      return done(`${u.name} speit Feuer: ${res.map((r) => r.s.text).join('; ')}.`, [], { hit: true, pending: { actorId, targets: res.map((r) => ({ id: r.x.id, half: r.s.ok })), what: name, damage: ch.level >= 6 ? '3W6' : '2W6', damageType: 'Feuer', crit: false, notes: [] } });
    }
    default: return fail('Diese Fähigkeit wirkt von selbst oder bei einer Rast.');
  }
}

/** Heiltränke aus dem eigenen Rucksack und dem Gruppeninventar. */
export function potionsOf(ch: Character, c: Campaign = camp()): { item: Item; heal: string; shared: boolean }[] {
  const pick = (list: Item[], shared: boolean) => list.filter((i) => i.quantity > 0 && healOf(i)).map((i) => ({ item: i, heal: healOf(i)!, shared }));
  return [...pick(ch.inventory, false), ...pick(c.partyInventory, true)];
}

/** Heiltrank: selbst trinken = Bonusaktion, einem Verbündeten daneben einflößen = Aktion. */
export function usePotion(actorId: string, itemId: string, targetId?: string): ActionOutcome {
  const c = camp();
  const a = unitById(actorId);
  const ch = a?.characterId ? c.characters.find((x) => x.id === a.characterId) : undefined;
  const p = ch && potionsOf(ch, c).find((x) => x.item.id === itemId);
  if (!a || !ch || !p) return fail('Kein Heiltrank.');
  const t = (targetId && c.combat!.units.find((x) => x.id === targetId && !isHostile(a, x))) || a;
  if (t.id !== a.id && !adjacentTo(a, t)) return fail(`${label(t)} steht nicht direkt neben ${label(a)}.`);
  const cost: Cost = t.id === a.id && !a.bonusUsed ? 'bonus' : 'aktion';
  const why = blockedBy(c, a, cost);
  if (why) return fail(why);
  pay(actorId, cost);
  const r = roll(p.heal, { label: `Heilung ${p.item.name}`, roller: a.name });
  pushRolls([r]);
  update((d) => {
    const take = (list: Item[]) => { const i = list.find((x) => x.id === itemId); if (!i) return list; i.quantity -= 1; return i.quantity <= 0 ? list.filter((x) => x.id !== itemId) : list; };
    const owner = d.characters.find((x) => x.id === ch.id);
    if (p.shared) d.partyInventory = take(d.partyInventory); else if (owner) owner.inventory = take(owner.inventory);
  });
  const text = `${label(a)} ${t.id === a.id ? 'trinkt' : `gibt ${label(t)}`} ${p.item.name}: +${r.total} TP.`;
  combatLog(text);
  changeUnitHp(t.id, r.total);
  return { ok: true, text, rolls: [r], amount: r.total, heal: true };
}

/** Rettungswurf gegen den Tod für einen Helden bei 0 TP (einmal pro Zug). */
export function rollDeathSave(unitId: string): ActionOutcome {
  const u = unitById(unitId);
  const ch = u?.characterId ? camp().characters.find((x) => x.id === u.characterId) : undefined;
  if (!u || !ch) return fail('Nur Helden würfeln Rettungswürfe gegen den Tod.');
  if (deathState(ch) !== 'sterbend') return fail(`${ch.name} muss gerade keinen Rettungswurf gegen den Tod machen.`);
  const cb = camp().combat!;
  if (cb.started && !cb.loose) {
    if (activeUnit(cb)?.id !== u.id) return fail(`${u.name} würfelt den Rettungswurf im eigenen Zug.`);
    if (u.acted) return fail('Der Rettungswurf für diesen Zug ist schon gewürfelt.');
  }
  const r = roll('W20', { label: 'Rettungswurf gegen den Tod', roller: ch.name, dc: 10 });
  pushRolls([r]);
  let txt = '';
  update((d) => { const x = d.characters.find((y) => y.id === ch.id); if (x) txt = applyDeathSave(x, r.natural ?? r.total); });
  setUnit(unitId, (x) => { x.acted = true; });
  const text = `${ch.name}: Rettungswurf gegen den Tod ${txt}`;
  combatLog(text);
  return { ok: true, text, rolls: [r], hit: r.success };
}

// ---------- Gegneraktionen ----------

/** Einheit bewegt sich so weit wie möglich auf das Ziel zu (kürzester freier Weg), bis daneben. */
export function advanceToward(unitId: string, targetId: string): number {
  const c = camp();
  const cb = c.combat!;
  const u = cb.units.find((x) => x.id === unitId), t = cb.units.find((x) => x.id === targetId);
  if (!u || !t || u.x === null || u.y === null || t.x === null || t.y === null) return 0;
  const steps = Math.floor(moveLeft(c, u) / SQUARE_METERS + 1e-9);
  if (steps <= 0 || distance(u, t) <= SQUARE_METERS) return 0;
  const occ = (x: number, y: number) => cb.units.some((o) => o.id !== u.id && o.x === x && o.y === y && alive(c, o));
  const to = stepToward(cb, { x: u.x, y: u.y }, { x: t.x, y: t.y }, steps, occ);
  if (!to || (to.x === u.x && to.y === u.y)) return 0;
  const meters = to.steps * SQUARE_METERS;
  placeUnit(unitId, to.x, to.y, meters);
  return meters;
}

/** Ein kompletter Gegnerzug: aufstehen, befreien, nächsten Helden suchen, heranrücken, angreifen. */
export function autoEnemyTurn(unitId: string): string[] {
  const out: string[] = [];
  const c = camp();
  let u = unitById(unitId);
  if (!u || u.side === 'player' || !alive(c, u) || u.x === null || u.acted) return out;
  const h = helpless(u.conditions);
  if (h) { combatLog(`${label(u)} ist ${h.toLowerCase()} und setzt aus.`); return out; }
  if (u.conditions.includes('Liegend')) { maneuver(unitId, 'aufstehen'); u = unitById(unitId)!; }
  const target = nearestFoe(c, u);
  if (!target) {
    const hidden = c.combat!.units.filter((x) => isHostile(u!, x) && alive(c, x) && unitStats(c, x).conditions.includes('Versteckt'));
    if (!hidden.length) { combatLog(`${label(u)} findet kein Ziel.`); return out; }
    const r = roll('W20+1', { label: 'Suchen', roller: u.name, dc: 13 });
    pushRolls([r]); pay(unitId, 'aktion');
    if (r.success) setCondition(hidden[0].id, 'Versteckt', false);
    combatLog(`${label(u)} sucht die Umgebung ab (${r.total}) – ${r.success ? `und entdeckt ${hidden[0].name}!` : 'vergeblich.'}`);
    return out;
  }
  const atks = enemyAttacks(u);
  const melee = atks.filter((a) => a.reach.melee > 0);
  const ranged = atks.find((a) => a.reach.normal > 0 && !a.reach.melee);
  const near = () => { const me = unitById(unitId), t = unitById(target.id); return !!me && !!t && adjacentTo(me, t); };
  const canHit = (a: EnemyAttackOption) => previewAttack(camp(), unitById(unitId)!, unitById(target.id)!, a.reach).ok;
  const hit = (a: EnemyAttackOption) => { const me = unitById(unitId); if (me && alive(camp(), me) && alive(camp(), unitById(target.id)!)) { const r = attackWith(unitId, target.id, a); if (r.ok) out.push(r.text); } };
  if (rooted(u.conditions) && !near() && !(ranged && canHit(ranged))) { out.push(maneuver(unitId, 'befreien').text); return out; }
  // Netz auswerfen, solange das Ziel noch beweglich ist
  if (u.traits?.includes('netz') && !u.webUsed && !near() && distance(u, target) <= 9 + 1e-9 && sightLine(c.combat!, pos(u), pos(target)).visible && !unitStats(c, target).conditions.includes('Festgesetzt')) {
    pay(unitId, 'aktion');
    setUnit(unitId, (x) => { x.webUsed = true; });
    combatLog(`${label(u)} schleudert ein klebriges Netz auf ${label(target)}.`);
    const s = save(target, 'dex', 12, 'Netz');
    if (!s.ok) { setCondition(target.id, 'Festgesetzt', true); setUnit(target.id, (x) => { x.holdDc = 12; }); combatLog(`${target.name} hängt im Netz fest (Befreien: Aktion, SG 12).`); }
    advanceToward(unitId, target.id);
    return [...out, s.text];
  }
  // Fernkämpfer ohne Nahkampfwaffe oder Ziel weit weg: aus der Distanz schießen
  if (!near() && ranged && (!melee.length || distance(u, target) > moveLeft(c, u) + SQUARE_METERS) && canHit(ranged)) { hit(ranged); return out; }
  if (!near()) {
    if (u.traits?.includes('aggressiv') && distance(u, target) > u.speed + SQUARE_METERS) setUnit(unitId, (x) => { x.dashed = x.speed; });
    advanceToward(unitId, target.id);
  }
  const me = unitById(unitId);
  if (!me || !alive(camp(), me)) return out;
  if (!near()) {
    if (ranged && canHit(ranged)) hit(ranged);
    else {
      setUnit(unitId, (x) => { x.acted = true; x.dashed = (x.dashed ?? 0) + x.speed; });
      const far = advanceToward(unitId, target.id);
      if (!far) combatLog(`${label(unitById(unitId)!)} erreicht ${label(target)} in diesem Zug nicht.`);
    }
    return out;
  }
  const n = u.multi ?? 1;
  const list = melee.length ? melee : atks;
  for (let i = 0; i < n; i++) if (list.length) hit(list[i % list.length]);
  return out;
}

// ---------- Zugablauf ----------

export function rollInitiativeAll(onlyMissing: boolean): string[] {
  const c = camp();
  const cb = c.combat;
  if (!cb) return [];
  const res: string[] = [];
  const rolls: DiceRoll[] = [];
  const inits: Record<string, number> = {};
  cb.units.forEach((u) => {
    if (onlyMissing && u.initiative !== null) return;
    const ch = u.characterId ? c.characters.find((x) => x.id === u.characterId) : undefined;
    const bonus = ch ? charInit(ch) : (u.initBonus ?? 0);
    const r = roll(`W20${bonus ? fmtMod(bonus) : ''}`, { label: 'Initiative', roller: u.name });
    rolls.push(r);
    inits[u.id] = r.total;
    res.push(`${u.name} ${r.total}`);
  });
  pushRolls(rolls);
  update((d) => d.combat?.units.forEach((u) => { if (inits[u.id] !== undefined) u.initiative = inits[u.id]; }));
  return res;
}

/** Zu Beginn des eigenen Zuges: alles wieder verfügbar. */
function freshTurn(u: CombatUnit) {
  u.movedThisTurn = 0; u.acted = false; u.attacksLeft = 0; u.bonusUsed = false; u.reacted = false; u.sneaked = false; u.attackedWith = false;
  u.dodging = false; u.disengaged = false; u.dashed = 0; u.shielded = false;
}

export function startCombatNow(): string | null {
  const cb = camp().combat;
  if (!cb) return 'Kein Kampf.';
  if (cb.units.some((u) => u.initiative === null)) return 'Bitte zuerst für alle Einheiten Initiative festlegen.';
  if (cb.units.some((u) => u.x === null)) return 'Bitte zuerst alle Einheiten auf dem Raster aufstellen.';
  update((d) => { if (!d.combat) return; d.combat.started = true; d.combat.round = 1; d.combat.turnIndex = 0; d.combat.units.forEach(freshTurn); });
  const c = camp();
  combatLog(`Kampf beginnt${c.combat!.dark ? (c.light ? ' im Schein eures Lichts' : ' in Dunkelheit') : ''}. Aufstellung: ${c.combat!.units.map(label).join(', ')}. ${turnOrder(c.combat!)[0]?.name} ist am Zug.`);
  return null;
}

/** Muss die Einheit in der Zugreihenfolge übersprungen werden? (besiegte Gegner, tote oder stabile Helden) */
function skipTurn(c: Campaign, u: CombatUnit): boolean {
  const st = unitStats(c, u);
  if (st.ch) return st.hp <= 0 && deathState(st.ch) !== 'sterbend';
  return st.hp <= 0;
}

/** Zum nächsten Zug wechseln. Mit `autoEnemies` führt die App Gegnerzüge selbst aus, bis wieder ein Held dran ist. */
export function advanceTurn(autoEnemies: boolean): string | undefined {
  for (let guard = 0; guard < 60; guard++) {
    const c = camp();
    const cb = c.combat;
    if (!cb) return;
    const ord = turnOrder(cb);
    if (!ord.length) return;
    const prev = ord[cb.turnIndex];
    let idx = cb.turnIndex, round = cb.round;
    for (let i = 0; i < ord.length; i++) {
      idx++;
      if (idx >= ord.length) { idx = 0; round++; }
      if (!skipTurn(c, ord[idx])) break;
    }
    const next = ord[idx];
    update((d) => {
      if (!d.combat) return;
      d.combat.turnIndex = idx; d.combat.round = round;
      const p = d.combat.units.find((y) => y.id === prev?.id);
      if (p) { p.slowed = false; p.rattled = false; }
      const u = d.combat.units.find((y) => y.id === next.id);
      if (u) freshTurn(u);
    });
    const st = unitStats(camp(), next);
    combatLog(`${round !== cb.round ? `Runde ${round}. ` : ''}${label(next)} ist am Zug${st.ch && st.hp <= 0 ? ' – bewusstlos, Rettungswurf gegen den Tod' : ''}.`);
    const heroesUp = camp().combat!.units.some((u) => u.side !== 'enemy' && alive(camp(), u));
    const enemiesUp = camp().combat!.units.some((u) => u.side === 'enemy' && alive(camp(), u));
    if (!autoEnemies || next.side !== 'enemy' || !heroesUp || !enemiesUp) return next.id;
    autoEnemyTurn(next.id);
  }
  return undefined;
}

/** Freie Felder, die eine Einheit in diesem Zug erreichen kann (Weg um Hindernisse herum). Wert = Schritte. */
export function reachableCells(cb: Combat, c: Campaign, u: CombatUnit, meters: number): Map<string, number> {
  const res = new Map<string, number>();
  if (u.x === null || u.y === null) return res;
  const max = Math.floor(meters / SQUARE_METERS + 1e-9);
  const occupant = (x: number, y: number) => cb.units.find((o) => o.id !== u.id && o.x === x && o.y === y && unitStats(c, o).hp > 0);
  const seen = new Map<string, number>([[`${u.x},${u.y}`, 0]]);
  let frontier: [number, number][] = [[u.x, u.y]];
  for (let s = 1; s <= max && frontier.length; s++) {
    const nf: [number, number][] = [];
    frontier.forEach(([x, y]) => {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
        if (nx < 0 || ny < 0 || nx >= cb.cols || ny >= cb.rows || seen.has(k) || isBlocked(cb, nx, ny)) continue;
        seen.set(k, s);
        const o = occupant(nx, ny);
        if (o && isHostile(u, o)) continue; // durch Feinde hindurch geht es nicht
        nf.push([nx, ny]); // durch Verbündete hindurch, dort aber nicht stehenbleiben
        if (!o) res.set(k, s);
      }
    });
    frontier = nf;
  }
  return res;
}

// ---------- Kampfende ----------

export interface Rewards { defeated: string[]; xpTotal: number; xpEach: number; gold: number; items: string[] }

/** Erfahrung und Beute für besiegte Gegner. Das Gold wird gewürfelt – einmal beim Öffnen des Dialogs. */
export function computeRewards(c: Campaign): Rewards {
  const cb = c.combat!;
  const down = cb.units.filter((u) => u.side === 'enemy' && u.hp <= 0);
  const heroes = cb.units.filter((u) => u.characterId && deathState(c.characters.find((h) => h.id === u.characterId) ?? { hp: 1, deathSaves: { successes: 0, failures: 0 } }) !== 'tot');
  const xpTotal = down.reduce((s, u) => s + (u.xp ?? 0), 0);
  const gold = down.reduce((s, u) => s + (u.gold ? roll(u.gold).total : 0), 0);
  const items: string[] = [];
  const count = (re: RegExp) => down.filter((u) => re.test(u.kind ?? u.name)).length;
  if (count(/^Wolf/)) items.push(...Array.from({ length: count(/^Wolf/) }, () => 'Wolfsfell'));
  if (count(/Riesenspinne/)) items.push('Spinnenseide');
  if (count(/anführer|Boss/i)) items.push('Heiltrank');
  return { defeated: down.map((u) => u.name), xpTotal, xpEach: heroes.length ? Math.floor(xpTotal / heroes.length) : 0, gold, items };
}

/** Nach dem Kampf: nur im Kampf gültige Zustände verschwinden. */
export function clearCombatStates(d: Campaign) {
  const ids = new Set(d.combat?.units.map((u) => u.characterId));
  d.characters.forEach((h) => { if (ids.has(h.id)) h.conditions = h.conditions.filter((x) => !COMBAT_CONDITIONS.includes(x)); });
}

export const isWearing = (ch: Character, id: string) => ch.inventory.some((i) => i.equipped && gearOf(i)?.id === id);
