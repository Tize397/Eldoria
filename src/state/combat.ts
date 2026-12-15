// Kampfaktionen mit Zugriff auf den aktuellen Spielstand.
// Liest immer den frischesten Stand (getState), damit mehrere Schritte hintereinander
// – z. B. automatische Gegnerzüge – korrekt aufeinander aufbauen.
// Angriffe laufen in zwei Schritten: erst „Angriff würfeln“, bei Treffer „Schaden würfeln“.
import { useStore } from './store';
import { changeHp } from './actions';
import type { Campaign, Character, Combat, CombatUnit, DiceRoll, RollMode, Ability } from '../core/types';
import { effectiveStats } from '../core/equipment';
import { ABILITY_LABELS, attackBonus, applyDeathSave, deathState, gridDistanceMeters, initiative as charInit, savingThrowBonus, spellAttackBonus, spellMod, spellSaveDc, SQUARE_METERS, fmtMod, formatMeters } from '../core/rules';
import { spellInfo } from '../core/spells';
import { healOf } from '../core/catalog';
import { parseEnemyAttacks, stepToward, isBlocked, type ParsedAttack } from '../core/encounters';
import { cantripDamage, critExpression, enemySaveBonus, withMod } from '../core/combatActions';
import { cellName, checkRange, combineMode, parseReach, type Reach } from '../core/grid';
import { roll } from '../core/dice';
export { cantripDamage };

const state = () => useStore.getState();
const camp = () => state().campaign;
const update = (fn: (c: Campaign) => void) => state().update(fn);

export interface UnitStats { hp: number; maxHp: number; temp: number; ac: number; speed: number; conditions: string[]; ch?: Character }

export function unitStats(c: Campaign, u: CombatUnit): UnitStats {
  const ch = u.characterId ? c.characters.find((x) => x.id === u.characterId) : undefined;
  if (ch) { const st = effectiveStats(ch); return { hp: ch.hp, maxHp: ch.maxHp, temp: ch.tempHp, ac: st.ac, speed: st.speed, conditions: ch.conditions, ch }; }
  return { hp: u.hp, maxHp: u.maxHp, temp: 0, ac: u.ac, speed: u.speed, conditions: u.conditions };
}

export function turnOrder(cb: Combat): CombatUnit[] {
  return [...cb.units].filter((u) => u.initiative !== null).sort((a, b) => (b.initiative! - a.initiative!) || (a.side === 'player' ? -1 : 1) || a.name.localeCompare(b.name));
}

export function combatLog(text: string) {
  update((c) => { if (!c.combat) return; c.combat.log.unshift(`R${c.combat.round || 0}: ${text}`); if (c.combat.log.length > 200) c.combat.log.length = 200; });
}

function pushRolls(rolls: (DiceRoll | undefined)[]) {
  update((c) => { rolls.forEach((r) => r && c.diceLog.unshift(r)); if (c.diceLog.length > 500) c.diceLog.length = 500; });
}

const unitById = (id: string) => camp().combat?.units.find((x) => x.id === id);
export const at = (u: CombatUnit) => cellName(u.x, u.y);
export const label = (u: CombatUnit) => `${u.name} (${at(u)})`;

/** Lebenspunkte einer Einheit ändern (negativ = Schaden). Helden: direkt im Charakterbogen, inkl. Regeln bei 0 TP. */
export function changeUnitHp(unitId: string, delta: number, opts: { crit?: boolean } = {}) {
  const c = camp();
  const u = c.combat?.units.find((x) => x.id === unitId);
  if (!u || !delta) return;
  if (u.characterId) {
    const note = changeHp(u.characterId, delta, opts);
    if (note) combatLog(`${u.name} ${note}${note.startsWith('Fehlschlag') ? '' : '!'}`);
    return;
  }
  const before = u.hp;
  update((d) => { const y = d.combat?.units.find((z) => z.id === unitId); if (y) y.hp = Math.max(0, Math.min(y.maxHp, y.hp + delta)); });
  if (before > 0 && unitById(unitId)!.hp === 0) combatLog(`${u.name} ist besiegt!`);
}

export const distance = (a: CombatUnit, b: CombatUnit) => (a.x === null || b.x === null || a.y === null || b.y === null) ? Infinity : gridDistanceMeters(a.x, a.y, b.x, b.y);
export const isHostile = (a: CombatUnit, b: CombatUnit) => (a.side === 'enemy') !== (b.side === 'enemy');
export const RANGED = /bogen|armbrust|schleuder|wurf|blasrohr/i;
const alive = (c: Campaign, u: CombatUnit) => unitStats(c, u).hp > 0;

/** Nächster lebender Gegner (aus Sicht der Einheit). */
export function nearestFoe(c: Campaign, u: CombatUnit): CombatUnit | undefined {
  return c.combat?.units.filter((x) => isHostile(u, x) && alive(c, x) && x.x !== null).sort((a, b) => distance(u, a) - distance(u, b))[0];
}

/** Steht ein kampffähiger Feind direkt neben der Einheit? (Nachteil für Fernangriffe) */
export function foeAdjacent(c: Campaign, u: CombatUnit): boolean {
  return !!c.combat?.units.some((x) => isHostile(u, x) && alive(c, x) && distance(u, x) <= SQUARE_METERS + 1e-9);
}

// ---------- Bewegung ----------

/** Einheit versetzen und mit Feldnamen protokollieren. `cost` = verbrauchte Bewegung in Metern. */
export function placeUnit(unitId: string, x: number, y: number, cost: number | null) {
  const u = unitById(unitId);
  if (!u) return;
  const from = at(u);
  update((d) => { const z = d.combat?.units.find((v) => v.id === unitId); if (z) { z.x = x; z.y = y; if (cost) z.movedThisTurn += cost; } });
  const to = cellName(x, y);
  if (u.x === null) combatLog(`${u.name} wird auf ${to} aufgestellt.`);
  else combatLog(`${u.name} zieht von ${from} nach ${to}${cost ? ` (${formatMeters(cost)})` : ' (Korrektur)'}.`);
}

// ---------- Angriffe ----------

export interface HeroAttackOption { key: string; name: string; bonus: number; damage: string; damageType: string; reach: Reach; proficient: boolean; note?: string }

export function heroAttackOptions(ch: Character): HeroAttackOption[] {
  const st = effectiveStats(ch);
  const out: HeroAttackOption[] = st.attacks.map((a) => ({ key: `g-${a.id}`, name: a.name, bonus: a.bonus, damage: withMod(a.damage, a.damageMod), damageType: a.damageType, reach: parseReach(a.range, { ranged: a.ranged, name: a.name }), proficient: a.proficient, note: a.notes }));
  // selbst eingetragene Angriffe aus dem Charakterbogen
  ch.attacks.forEach((a) => {
    if (out.some((o) => o.name === a.name)) return;
    out.push({ key: `a-${a.id}`, name: a.name, bonus: attackBonus(ch, a.ability, a.proficient, a.bonusExtra), damage: a.damage, damageType: a.damageType, reach: parseReach(undefined, { name: a.name, ranged: RANGED.test(a.name) }), proficient: a.proficient });
  });
  return out;
}

export interface EnemyAttackOption extends ParsedAttack { reach: Reach }
export function enemyAttacks(u: CombatUnit): EnemyAttackOption[] {
  return parseEnemyAttacks(u.attacks ?? '').map((a) => ({ ...a, reach: parseReach(undefined, { name: a.name, ranged: RANGED.test(a.name) }) }));
}

export function spellReach(range: string | undefined): Reach {
  if (!range) return { melee: 0, normal: 36, long: 36, ranged: true, label: '36 m' };
  return parseReach(range, { spell: true });
}

/** Ausstehender Schadenswurf nach einem Treffer bzw. misslungenem Rettungswurf. */
export interface PendingDamage { actorId: string; targetId: string; what: string; damage: string; damageType?: string; crit: boolean; half: boolean }

export interface ActionOutcome { ok: boolean; text: string; rolls: DiceRoll[]; amount?: number; hit?: boolean; crit?: boolean; pending?: PendingDamage }

const fail = (text: string): ActionOutcome => ({ ok: false, text, rolls: [] });

/** Reichweite prüfen: liefert Fehlermeldung oder den Würfelmodus samt Beschreibung. */
export function rangeFor(actorId: string, targetId: string, reach: Reach) {
  const c = camp();
  const a = unitById(actorId), t = unitById(targetId);
  if (!a || !t) return null;
  return checkRange(reach, distance(a, t), foeAdjacent(c, a));
}

/** Schritt 1: Angriffswurf gegen die RK des Ziels. Bei Treffer liefert er `pending` für den Schaden. */
export function rollAttack(actorId: string, targetId: string, opt: { name: string; bonus: number; damage: string; damageType?: string; reach: Reach }, mode: RollMode = 'normal'): ActionOutcome {
  const c = camp();
  const a = unitById(actorId), t = unitById(targetId);
  if (!a || !t) return fail('Angreifer oder Ziel fehlt.');
  if (!isHostile(a, t)) return fail(`${t.name} ist ein Verbündeter – bitte einen Gegner als Ziel wählen.`);
  if (!alive(c, t)) return fail(`${t.name} ist bereits kampfunfähig.`);
  const rc = checkRange(opt.reach, distance(a, t), foeAdjacent(c, a));
  if (!rc.ok) return fail(`${opt.name}: ${label(t)} ist ${rc.text}.`);
  const m = combineMode(mode, rc.mode);
  const ac = unitStats(c, t).ac;
  const r = roll(`W20${opt.bonus ? fmtMod(opt.bonus) : ''}`, { label: `${opt.name} → ${t.name}`, roller: a.name, mode: m });
  pushRolls([r]);
  const nat = r.natural ?? 0;
  const crit = nat === 20;
  const hit = crit || (nat !== 1 && r.total >= ac);
  const modeTxt = m === 'normal' ? '' : m === 'vorteil' ? ', mit Vorteil' : ', mit Nachteil';
  const text = `${label(a)} greift ${label(t)} mit ${opt.name} an (${rc.how}, ${formatMeters(distance(a, t))}${modeTxt}): ${r.total}${nat === 1 ? ' (natürliche 1)' : ''} gegen RK ${ac} – ${crit ? 'KRITISCHER TREFFER' : hit ? 'Treffer' : 'verfehlt'}.`;
  combatLog(text);
  return { ok: true, text, rolls: [r], hit, crit, pending: hit && opt.damage ? { actorId, targetId, what: opt.name, damage: opt.damage, damageType: opt.damageType, crit, half: false } : undefined };
}

/** Schritt 2: Schaden würfeln (kritisch = doppelte Würfel, ggf. halbiert) und abziehen. */
export function rollDamage(p: PendingDamage): ActionOutcome {
  const a = unitById(p.actorId), t = unitById(p.targetId);
  if (!a || !t) return fail('Angreifer oder Ziel fehlt.');
  const r = roll(p.crit ? critExpression(p.damage) : p.damage, { label: `Schaden ${p.what}${p.crit ? ' (kritisch)' : ''}`, roller: a.name });
  pushRolls([r]);
  const amount = Math.max(0, p.half ? Math.floor(r.total / 2) : r.total);
  const text = `${t.name} erleidet ${amount}${p.damageType ? ` ${p.damageType}` : ''} Schaden durch ${p.what}${p.half ? ' (halbiert)' : ''}${p.crit ? ' – kritisch' : ''}.`;
  combatLog(text);
  changeUnitHp(t.id, -amount, { crit: p.crit });
  return { ok: true, text, rolls: [r], amount, hit: true, crit: p.crit };
}

/** Komplett (für automatische Gegnerzüge): Angriff und bei Treffer sofort Schaden. */
export function attackWith(actorId: string, targetId: string, opt: { name: string; bonus: number; damage: string; damageType?: string; reach: Reach }, mode: RollMode = 'normal'): ActionOutcome {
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

/**
 * Zauber wirken. Angriffszauber: Angriffswurf (Schaden folgt als eigener Schritt).
 * Rettungswurfzauber: das Ziel würfelt (Schaden folgt als eigener Schritt). Heilung/automatisch: ein Wurf.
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
  const t = targetId ? unitById(targetId) : undefined;
  const offensive = info.kind === 'angriff' || info.kind === 'rettungswurf' || info.kind === 'auto';
  if (offensive && !t) return fail('Bitte zuerst ein Ziel wählen.');
  if (offensive && !isHostile(a, t!)) return fail(`${t!.name} ist ein Verbündeter – bitte einen Gegner als Ziel wählen.`);
  if (offensive && !alive(c, t!)) return fail(`${t!.name} ist bereits kampfunfähig.`);
  const reach = spellReach(info.range);
  const heal = info.kind === 'heilung';
  const healTarget = heal ? (t && !isHostile(a, t) ? t : a) : undefined;
  const target = offensive ? t! : healTarget;
  if (target && target.id !== a.id) {
    const rc = checkRange(reach, distance(a, target), false);
    if (!rc.ok) return fail(`${sp.name}: ${label(target)} ist ${rc.text}.`);
  }
  let slotText = '';
  if (sp.level > 0) {
    const lvl = useSlot(ch.id, sp.level);
    if (lvl === null) return fail(`Kein freier Zauberplatz ab Grad ${sp.level} mehr.`);
    slotText = ` (Zauberplatz Grad ${lvl})`;
  }
  const dmg = info.damage ? (sp.level === 0 ? cantripDamage(info.damage, ch.level) : info.damage) : '';
  const name = `${sp.name}${slotText}`;
  if (info.kind === 'angriff') {
    return rollAttack(actorId, t!.id, { name, bonus: spellAttackBonus(ch) ?? 0, damage: dmg, damageType: info.damageType, reach }, mode);
  }
  if (info.kind === 'rettungswurf') {
    const ab = info.save as Ability;
    const tc = t!.characterId ? c.characters.find((x) => x.id === t!.characterId) : undefined;
    const lbl = ABILITY_LABELS[ab].short;
    const bonus = tc ? savingThrowBonus(tc, ab) : enemySaveBonus(t!.notes, lbl);
    const dc = spellSaveDc(ch) ?? 10;
    const r = roll(`W20${bonus ? fmtMod(bonus) : ''}`, { label: `${lbl}-Rettungswurf gegen ${sp.name}`, roller: t!.name, dc });
    pushRolls([r]);
    const saved = r.total >= dc;
    const text = `${label(a)} wirkt ${name} auf ${label(t!)} (${formatMeters(distance(a, t!))}): ${lbl}-Rettungswurf ${r.total} gegen SG ${dc} – ${saved ? (info.halfOnSave && dmg ? 'geschafft, halber Schaden' : 'widersteht') : 'misslungen'}.`;
    combatLog(text);
    const pending = dmg && (!saved || info.halfOnSave) ? { actorId, targetId: t!.id, what: sp.name, damage: dmg, damageType: info.damageType, crit: false, half: saved } : undefined;
    return { ok: true, text, rolls: [r], hit: !saved, pending };
  }
  if (info.kind === 'auto') {
    const r = roll(dmg, { label: `Schaden ${sp.name}`, roller: a.name });
    pushRolls([r]);
    const text = `${label(a)} wirkt ${name} auf ${label(t!)}: trifft automatisch, ${r.total}${info.damageType ? ` ${info.damageType}` : ''} Schaden.`;
    combatLog(text);
    changeUnitHp(t!.id, -r.total);
    return { ok: true, text, rolls: [r], amount: r.total, hit: true };
  }
  if (heal) {
    const r = roll(info.addMod ? withMod(dmg, spellMod(ch)) : dmg, { label: `Heilung ${sp.name}`, roller: a.name });
    pushRolls([r]);
    const text = `${label(a)} heilt ${healTarget!.id === a.id ? 'sich' : label(healTarget!)} mit ${name}: +${r.total} TP.`;
    combatLog(text);
    changeUnitHp(healTarget!.id, r.total);
    return { ok: true, text, rolls: [r], amount: r.total };
  }
  // Effekt: würfeln, falls ein Wurf dazugehört; Wirkung handelt der Dungeon Master ab
  const extra = dmg ? roll(dmg, { label: sp.name, roller: a.name }) : undefined;
  const text = `${label(a)} wirkt ${name}${t ? ` auf ${label(t)}` : ''}${extra ? ` – Wurf: ${extra.total}` : ''}. ${info.short}`;
  pushRolls([extra]);
  combatLog(text);
  return { ok: true, text, rolls: extra ? [extra] : [] };
}

/** Heiltrank trinken (oder einem Verbündeten direkt daneben geben). Verbraucht 1 Stück. */
export function usePotion(actorId: string, itemId: string, targetId?: string): ActionOutcome {
  const c = camp();
  const a = unitById(actorId);
  const ch = a?.characterId ? c.characters.find((x) => x.id === a.characterId) : undefined;
  const it = ch?.inventory.find((x) => x.id === itemId);
  const heal = it && healOf(it);
  if (!a || !ch || !it || !heal) return fail('Kein Heiltrank.');
  const t = (targetId && c.combat!.units.find((x) => x.id === targetId && !isHostile(a, x))) || a;
  if (t.id !== a.id && distance(a, t) > SQUARE_METERS + 1e-9) return fail(`${label(t)} steht nicht direkt neben ${label(a)}.`);
  const r = roll(heal, { label: `Heilung ${it.name}`, roller: a.name });
  pushRolls([r]);
  update((d) => {
    const owner = d.characters.find((x) => x.id === ch.id);
    const i = owner?.inventory.find((x) => x.id === itemId);
    if (owner && i) { i.quantity -= 1; if (i.quantity <= 0) owner.inventory = owner.inventory.filter((x) => x.id !== itemId); }
  });
  const text = `${label(a)} ${t.id === a.id ? 'trinkt' : `gibt ${label(t)}`} ${it.name}: +${r.total} TP.`;
  combatLog(text);
  changeUnitHp(t.id, r.total);
  return { ok: true, text, rolls: [r], amount: r.total };
}

export function potionsOf(ch: Character) {
  return ch.inventory.filter((i) => i.quantity > 0 && healOf(i)).map((i) => ({ item: i, heal: healOf(i)! }));
}

/** Rettungswurf gegen den Tod für einen Helden bei 0 TP. */
export function rollDeathSave(unitId: string): ActionOutcome {
  const u = unitById(unitId);
  const ch = u?.characterId ? camp().characters.find((x) => x.id === u.characterId) : undefined;
  if (!u || !ch) return fail('Nur Helden würfeln Rettungswürfe gegen den Tod.');
  if (deathState(ch) !== 'sterbend') return fail(`${ch.name} muss gerade keinen Rettungswurf gegen den Tod machen.`);
  const r = roll('W20', { label: 'Rettungswurf gegen den Tod', roller: ch.name, dc: 10 });
  pushRolls([r]);
  let txt = '';
  update((d) => { const x = d.characters.find((y) => y.id === ch.id); if (x) txt = applyDeathSave(x, r.natural ?? r.total); });
  const text = `${ch.name}: Rettungswurf gegen den Tod ${txt}`;
  combatLog(text);
  return { ok: true, text, rolls: [r] };
}

// ---------- Gegneraktionen ----------

/** Gegner bewegt sich so weit wie möglich auf das Ziel zu (kürzester freier Weg) – bis daneben bzw. bis `stopAt` Meter. */
export function advanceToward(unitId: string, targetId: string): number {
  const c = camp();
  const cb = c.combat!;
  const u = cb.units.find((x) => x.id === unitId), t = cb.units.find((x) => x.id === targetId);
  if (!u || !t || u.x === null || u.y === null || t.x === null || t.y === null) return 0;
  const left = Math.max(0, unitStats(c, u).speed - u.movedThisTurn);
  const steps = Math.floor(left / SQUARE_METERS + 1e-9);
  if (steps <= 0 || distance(u, t) <= SQUARE_METERS) return 0;
  const occ = (x: number, y: number) => cb.units.some((o) => o.id !== u.id && o.x === x && o.y === y && alive(c, o));
  const to = stepToward(cb, { x: u.x, y: u.y }, { x: t.x, y: t.y }, steps, occ);
  if (!to || (to.x === u.x && to.y === u.y)) return 0;
  const meters = to.steps * SQUARE_METERS;
  placeUnit(unitId, to.x, to.y, meters);
  return meters;
}

/** Ein kompletter, einfacher Gegnerzug: nächsten Helden suchen, heranrücken, angreifen. */
export function autoEnemyTurn(unitId: string): string[] {
  const out: string[] = [];
  const c = camp();
  const u = c.combat?.units.find((x) => x.id === unitId);
  if (!u || u.side === 'player' || !alive(c, u) || u.x === null) return out;
  const target = nearestFoe(c, u);
  if (!target) { combatLog(`${u.name} findet kein Ziel.`); return out; }
  const atks = enemyAttacks(u);
  const melee = atks.filter((a) => a.reach.melee > 0);
  const ranged = atks.find((a) => a.reach.normal > 0 && !a.reach.melee);
  const twice = /zweimal/i.test(u.notes ?? '');
  const hit = (a: EnemyAttackOption) => { if (alive(camp(), unitById(target.id)!)) out.push(attackWith(unitId, target.id, { name: a.name, bonus: a.bonus, damage: a.damage, reach: a.reach }).text); };
  const near = () => distance(unitById(unitId)!, unitById(target.id)!) <= SQUARE_METERS + 1e-9;
  // Fernkämpfer ohne Nahkampfwaffe oder Ziel weit weg: aus der Distanz schießen
  if (!near() && ranged && (!melee.length || distance(u, target) > unitStats(c, u).speed + SQUARE_METERS)) {
    const rc = rangeFor(unitId, target.id, ranged.reach);
    if (rc?.ok) { hit(ranged); return out; }
  }
  if (!near()) advanceToward(unitId, target.id);
  if (!near()) {
    const rc = ranged ? rangeFor(unitId, target.id, ranged.reach) : null;
    if (ranged && rc?.ok) hit(ranged);
    else combatLog(`${u.name} (${at(unitById(unitId)!)}) erreicht ${label(target)} in diesem Zug nicht.`);
    return out;
  }
  const list = melee.length ? (twice ? melee.slice(0, 2) : [melee[0]]) : atks.slice(0, 1);
  list.forEach(hit);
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

export function startCombatNow(): string | null {
  const cb = camp().combat;
  if (!cb) return 'Kein Kampf.';
  if (cb.units.some((u) => u.initiative === null)) return 'Bitte zuerst für alle Einheiten Initiative festlegen.';
  if (cb.units.some((u) => u.x === null)) return 'Bitte zuerst alle Einheiten auf dem Raster aufstellen.';
  update((d) => { if (!d.combat) return; d.combat.started = true; d.combat.round = 1; d.combat.turnIndex = 0; d.combat.units.forEach((u) => (u.movedThisTurn = 0)); });
  const c = camp();
  combatLog(`Kampf beginnt. Aufstellung: ${c.combat!.units.map(label).join(', ')}. ${turnOrder(c.combat!)[0]?.name} ist am Zug.`);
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
    let idx = cb.turnIndex, round = cb.round;
    for (let i = 0; i < ord.length; i++) {
      idx++;
      if (idx >= ord.length) { idx = 0; round++; }
      if (!skipTurn(c, ord[idx])) break;
    }
    const next = ord[idx];
    update((d) => { if (!d.combat) return; d.combat.turnIndex = idx; d.combat.round = round; const u = d.combat.units.find((y) => y.id === next.id); if (u) u.movedThisTurn = 0; });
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
