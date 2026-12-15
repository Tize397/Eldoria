// Kampfaktionen mit Zugriff auf den aktuellen Spielstand.
// Liest immer den frischesten Stand (getState), damit mehrere Schritte hintereinander
// – z. B. automatische Gegnerzüge – korrekt aufeinander aufbauen.
import { useStore } from './store';
import { changeHp } from './actions';
import type { Campaign, Character, Combat, CombatUnit, DiceRoll, RollMode, Ability } from '../core/types';
import { effectiveStats } from '../core/equipment';
import { ABILITY_LABELS, attackBonus, gridDistanceMeters, initiative as charInit, savingThrowBonus, spellAttackBonus, spellMod, spellSaveDc, SQUARE_METERS, fmtMod } from '../core/rules';
import { spellInfo } from '../core/spells';
import { healOf } from '../core/catalog';
import { parseEnemyAttacks, stepToward, isBlocked, type ParsedAttack } from '../core/encounters';
import { cantripDamage, enemySaveBonus, resolveAttack, resolvePlain, resolveSave, withMod } from '../core/combatActions';
export { cantripDamage };
import { roll } from '../core/dice';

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
  update((c) => { if (!c.combat) return; c.combat.log.unshift(`R${c.combat.round || 0}: ${text}`); if (c.combat.log.length > 150) c.combat.log.length = 150; });
}

function pushRolls(rolls: (DiceRoll | undefined)[]) {
  update((c) => { rolls.forEach((r) => r && c.diceLog.unshift(r)); if (c.diceLog.length > 500) c.diceLog.length = 500; });
}

/** Lebenspunkte einer Einheit ändern (negativ = Schaden). Helden: direkt im Charakterbogen. */
export function changeUnitHp(unitId: string, delta: number) {
  const c = camp();
  const u = c.combat?.units.find((x) => x.id === unitId);
  if (!u || !delta) return;
  const before = unitStats(c, u).hp;
  if (u.characterId) changeHp(u.characterId, delta);
  else update((d) => { const y = d.combat?.units.find((z) => z.id === unitId); if (y) y.hp = Math.max(0, Math.min(y.maxHp, y.hp + delta)); });
  const after = unitStats(camp(), camp().combat!.units.find((x) => x.id === unitId)!).hp;
  if (before > 0 && after === 0) combatLog(`${u.name} ${u.side === 'enemy' ? 'ist besiegt' : 'geht bewusstlos zu Boden'}!`);
}

export const distance = (a: CombatUnit, b: CombatUnit) => (a.x === null || b.x === null || a.y === null || b.y === null) ? Infinity : gridDistanceMeters(a.x, a.y, b.x, b.y);
export const isHostile = (a: CombatUnit, b: CombatUnit) => (a.side === 'enemy') !== (b.side === 'enemy');
export const RANGED = /bogen|armbrust|schleuder|wurf|blasrohr/i;

/** Nächster lebender Gegner (aus Sicht der Einheit). */
export function nearestFoe(c: Campaign, u: CombatUnit): CombatUnit | undefined {
  return c.combat?.units.filter((x) => isHostile(u, x) && unitStats(c, x).hp > 0 && x.x !== null).sort((a, b) => distance(u, a) - distance(u, b))[0];
}

// ---------- Heldenaktionen ----------

export interface HeroAttackOption { key: string; name: string; bonus: number; damage: string; damageType: string; ranged: boolean; proficient: boolean; note?: string }

export function heroAttackOptions(ch: Character): HeroAttackOption[] {
  const st = effectiveStats(ch);
  const out: HeroAttackOption[] = st.attacks.map((a) => ({ key: `g-${a.id}`, name: a.name, bonus: a.bonus, damage: withMod(a.damage, a.damageMod), damageType: a.damageType, ranged: RANGED.test(a.name), proficient: a.proficient, note: a.notes }));
  // selbst eingetragene Angriffe aus dem Charakterbogen
  ch.attacks.forEach((a) => {
    if (out.some((o) => o.name === a.name)) return;
    out.push({ key: `a-${a.id}`, name: a.name, bonus: attackBonus(ch, a.ability, a.proficient, a.bonusExtra), damage: a.damage, damageType: a.damageType, ranged: RANGED.test(a.name), proficient: a.proficient });
  });
  return out;
}

export interface ActionOutcome { ok: boolean; text: string; rolls: DiceRoll[]; amount?: number; hit?: boolean; crit?: boolean }

export function attackWith(actorId: string, targetId: string, opt: { name: string; bonus: number; damage: string; damageType?: string }, mode: RollMode = 'normal'): ActionOutcome {
  const c = camp();
  const cb = c.combat;
  const a = cb?.units.find((x) => x.id === actorId), t = cb?.units.find((x) => x.id === targetId);
  if (!a || !t) return { ok: false, text: 'Angreifer oder Ziel fehlt.', rolls: [] };
  if (!isHostile(a, t)) return { ok: false, text: `${t.name} ist ein Verbündeter – bitte einen Gegner als Ziel wählen.`, rolls: [] };
  const ts = unitStats(c, t);
  const r = resolveAttack({ attacker: a.name, target: t.name, weapon: opt.name, bonus: opt.bonus, damage: opt.damage, damageType: opt.damageType, targetAc: ts.ac, mode });
  pushRolls([r.attack, r.damage]);
  combatLog(r.text);
  if (r.amount) changeUnitHp(t.id, -r.amount);
  return { ok: true, text: r.text, rolls: [r.attack, ...(r.damage ? [r.damage] : [])], amount: r.amount, hit: r.hit, crit: r.crit };
}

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

export function castSpell(actorId: string, spellId: string, targetId: string | null, mode: RollMode = 'normal'): ActionOutcome {
  const c = camp();
  const a = c.combat?.units.find((x) => x.id === actorId);
  const ch = a?.characterId ? c.characters.find((x) => x.id === a.characterId) : undefined;
  const sp = ch?.spells.find((s) => s.id === spellId);
  if (!a || !ch || !sp) return { ok: false, text: 'Zauber nicht gefunden.', rolls: [] };
  const info = spellInfo(sp);
  if (!info) return { ok: false, text: `Für „${sp.name}“ ist keine Spielmechanik hinterlegt – bitte frei würfeln.`, rolls: [] };
  const stats = effectiveStats(ch);
  if (stats.armorPenalty) return { ok: false, text: `${ch.name} trägt Rüstung oder Schild ohne Übung und kann deshalb nicht zaubern.`, rolls: [] };
  const t = targetId ? c.combat!.units.find((x) => x.id === targetId) : undefined;
  if ((info.kind === 'angriff' || info.kind === 'rettungswurf' || info.kind === 'auto') && !t) return { ok: false, text: 'Bitte zuerst ein Ziel wählen.', rolls: [] };
  if ((info.kind === 'angriff' || info.kind === 'rettungswurf' || info.kind === 'auto') && !isHostile(a, t!)) return { ok: false, text: `${t!.name} ist ein Verbündeter – bitte einen Gegner als Ziel wählen.`, rolls: [] };
  let slotText = '';
  if (sp.level > 0) {
    const lvl = useSlot(ch.id, sp.level);
    if (lvl === null) return { ok: false, text: `Kein freier Zauberplatz ab Grad ${sp.level} mehr.`, rolls: [] };
    slotText = ` (Zauberplatz Grad ${lvl})`;
  }
  const dmg = info.damage ? (sp.level === 0 ? cantripDamage(info.damage, ch.level) : info.damage) : '';
  const name = `${sp.name}${slotText}`;
  if (info.kind === 'angriff') {
    return attackWith(actorId, t!.id, { name, bonus: spellAttackBonus(ch) ?? 0, damage: dmg, damageType: info.damageType }, mode);
  }
  if (info.kind === 'rettungswurf') {
    const ab = info.save as Ability;
    const tc = t!.characterId ? c.characters.find((x) => x.id === t!.characterId) : undefined;
    const label = ABILITY_LABELS[ab].short;
    const bonus = tc ? savingThrowBonus(tc, ab) : enemySaveBonus(t!.notes, label);
    const r = resolveSave({ caster: a.name, target: t!.name, spell: name, dc: spellSaveDc(ch) ?? 10, saveBonus: bonus, saveLabel: label, damage: dmg || undefined, halfOnSave: info.halfOnSave, damageType: info.damageType });
    pushRolls([r.save, r.damage]);
    combatLog(r.text);
    if (r.amount) changeUnitHp(t!.id, -r.amount);
    return { ok: true, text: r.text, rolls: [r.save, ...(r.damage ? [r.damage] : [])], amount: r.amount, hit: !r.saved };
  }
  if (info.kind === 'auto') {
    const r = resolvePlain({ actor: a.name, target: t!.name, what: name, expr: dmg, damageType: info.damageType });
    pushRolls([r.roll]);
    combatLog(r.text);
    changeUnitHp(t!.id, -r.amount);
    return { ok: true, text: r.text, rolls: [r.roll], amount: r.amount, hit: true };
  }
  if (info.kind === 'heilung') {
    const target = t && !isHostile(a, t) ? t : a;
    const r = resolvePlain({ actor: a.name, target: target.name, what: name, expr: info.addMod ? withMod(dmg, spellMod(ch)) : dmg, heal: true });
    pushRolls([r.roll]);
    combatLog(r.text);
    changeUnitHp(target.id, r.amount);
    return { ok: true, text: r.text, rolls: [r.roll], amount: r.amount };
  }
  // Effekt: würfeln, falls ein Wurf dazugehört; Wirkung handelt der Dungeon Master ab
  const extra = dmg ? roll(dmg, { label: sp.name, roller: a.name }) : undefined;
  const text = `${a.name} wirkt ${name}${t ? ` auf ${t.name}` : ''}${extra ? ` – Wurf: ${extra.total}` : ''}. ${info.short}`;
  pushRolls([extra]);
  combatLog(text);
  return { ok: true, text, rolls: extra ? [extra] : [] };
}

/** Heiltrank trinken (oder einem Verbündeten geben). Verbraucht 1 Stück. */
export function usePotion(actorId: string, itemId: string, targetId?: string): ActionOutcome {
  const c = camp();
  const a = c.combat?.units.find((x) => x.id === actorId);
  const ch = a?.characterId ? c.characters.find((x) => x.id === a.characterId) : undefined;
  const it = ch?.inventory.find((x) => x.id === itemId);
  const heal = it && healOf(it);
  if (!a || !ch || !it || !heal) return { ok: false, text: 'Kein Heiltrank.', rolls: [] };
  const t = (targetId && c.combat!.units.find((x) => x.id === targetId && !isHostile(a, x))) || a;
  const r = resolvePlain({ actor: a.name, target: t.name, what: it.name, expr: heal, heal: true });
  pushRolls([r.roll]);
  update((d) => {
    const owner = d.characters.find((x) => x.id === ch.id);
    const i = owner?.inventory.find((x) => x.id === itemId);
    if (owner && i) { i.quantity -= 1; if (i.quantity <= 0) owner.inventory = owner.inventory.filter((x) => x.id !== itemId); }
  });
  combatLog(r.text);
  changeUnitHp(t.id, r.amount);
  return { ok: true, text: r.text, rolls: [r.roll], amount: r.amount };
}

export function potionsOf(ch: Character) {
  return ch.inventory.filter((i) => i.quantity > 0 && healOf(i)).map((i) => ({ item: i, heal: healOf(i)! }));
}

// ---------- Gegneraktionen ----------

export function enemyAttacks(u: CombatUnit): ParsedAttack[] {
  return parseEnemyAttacks(u.attacks ?? '');
}

/** Gegner bewegt sich so weit wie möglich auf das Ziel zu (kürzester freier Weg). */
export function advanceToward(unitId: string, targetId: string): number {
  const c = camp();
  const cb = c.combat!;
  const u = cb.units.find((x) => x.id === unitId), t = cb.units.find((x) => x.id === targetId);
  if (!u || !t || u.x === null || u.y === null || t.x === null || t.y === null) return 0;
  const left = Math.max(0, unitStats(c, u).speed - u.movedThisTurn);
  const steps = Math.floor(left / SQUARE_METERS + 1e-9);
  if (steps <= 0 || distance(u, t) <= SQUARE_METERS) return 0;
  const occ = (x: number, y: number) => cb.units.some((o) => o.id !== u.id && o.x === x && o.y === y && unitStats(c, o).hp > 0);
  const to = stepToward(cb, { x: u.x, y: u.y }, { x: t.x, y: t.y }, steps, occ);
  if (!to || (to.x === u.x && to.y === u.y)) return 0;
  const meters = to.steps * SQUARE_METERS;
  update((d) => { const y = d.combat?.units.find((z) => z.id === unitId); if (y) { y.x = to.x; y.y = to.y; y.movedThisTurn += meters; } });
  combatLog(`${u.name} rückt ${meters.toLocaleString('de-DE')} m auf ${t.name} zu.`);
  return meters;
}

/** Ein kompletter, einfacher Gegnerzug: nächsten Helden suchen, heranrücken, angreifen. */
export function autoEnemyTurn(unitId: string): string[] {
  const out: string[] = [];
  let c = camp();
  const u = c.combat?.units.find((x) => x.id === unitId);
  if (!u || u.side === 'player' || unitStats(c, u).hp <= 0 || u.x === null) return out;
  const target = nearestFoe(c, u);
  if (!target) { combatLog(`${u.name} findet kein Ziel.`); return out; }
  const atks = enemyAttacks(u);
  const melee = atks.find((a) => !RANGED.test(a.name));
  const ranged = atks.find((a) => RANGED.test(a.name));
  const adjacent = () => { c = camp(); const uu = c.combat!.units.find((x) => x.id === unitId)!; const tt = c.combat!.units.find((x) => x.id === target.id)!; return distance(uu, tt) <= SQUARE_METERS + 1e-9; };
  if (!adjacent()) {
    if (ranged && (!melee || distance(u, target) > unitStats(c, u).speed + SQUARE_METERS)) {
      out.push(attackWith(unitId, target.id, { name: ranged.name, bonus: ranged.bonus, damage: ranged.damage }).text);
      return out;
    }
    advanceToward(unitId, target.id);
  }
  if (!adjacent()) {
    if (ranged) out.push(attackWith(unitId, target.id, { name: ranged.name, bonus: ranged.bonus, damage: ranged.damage }).text);
    else combatLog(`${u.name} erreicht ${target.name} in diesem Zug nicht.`);
    return out;
  }
  const list = /zweimal/i.test(u.notes ?? '') ? atks.filter((a) => !RANGED.test(a.name) || a === atks[0]).slice(0, 2) : [melee ?? atks[0]];
  list.filter(Boolean).forEach((a) => {
    if (unitStats(camp(), camp().combat!.units.find((x) => x.id === target.id)!).hp <= 0) return;
    out.push(attackWith(unitId, target.id, { name: a!.name, bonus: a!.bonus, damage: a!.damage }).text);
  });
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
  combatLog(`Kampf beginnt. ${turnOrder(camp().combat!)[0]?.name} ist am Zug.`);
  return null;
}

/** Zum nächsten Zug wechseln. Besiegte Gegner werden übersprungen.
 *  Mit `autoEnemies` führt die App Gegnerzüge selbst aus, bis wieder ein Held dran ist. */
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
      const u = ord[idx];
      if (u.side === 'player' || unitStats(c, u).hp > 0) break;
    }
    const next = ord[idx];
    update((d) => { if (!d.combat) return; d.combat.turnIndex = idx; d.combat.round = round; const u = d.combat.units.find((y) => y.id === next.id); if (u) u.movedThisTurn = 0; });
    combatLog(`${next.name} ist am Zug${round !== cb.round ? ` – Runde ${round}` : ''}.`);
    const heroesUp = camp().combat!.units.some((u) => u.side !== 'enemy' && unitStats(camp(), u).hp > 0);
    const enemiesUp = camp().combat!.units.some((u) => u.side === 'enemy' && unitStats(camp(), u).hp > 0);
    if (!autoEnemies || next.side !== 'enemy' || !heroesUp || !enemiesUp) return next.id;
    autoEnemyTurn(next.id);
  }
  return undefined;
}

/** Freie Felder, die eine Einheit in diesem Zug erreichen kann (Weg um Hindernisse herum). */
export function reachableCells(cb: Combat, c: Campaign, u: CombatUnit, meters: number): Map<string, number> {
  const res = new Map<string, number>();
  if (u.x === null || u.y === null) return res;
  const max = Math.floor(meters / SQUARE_METERS + 1e-9);
  const occ = (x: number, y: number) => cb.units.some((o) => o.id !== u.id && o.x === x && o.y === y && unitStats(c, o).hp > 0);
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
        if (occ(nx, ny)) continue; // durch Verbündete hindurch nicht stehenbleiben
        res.set(k, s);
        nf.push([nx, ny]);
      }
    });
    frontier = nf;
  }
  return res;
}
