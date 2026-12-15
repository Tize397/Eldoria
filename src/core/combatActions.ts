// Reine Kampfregeln: Angriff gegen RK, kritische Treffer, Rettungswürfe, Heilung.
// Die Funktionen würfeln selbst (über roll) und liefern alles, was die Oberfläche anzeigen
// und ins Protokoll schreiben muss. Lebenspunkte ändern sie NICHT – das macht der Aufrufer.
import type { DiceRoll, RollMode } from './types';
import { roll } from './dice';
import { fmtMod } from './rules';

type Rnd = (() => number) | undefined;

/** Verdoppelt die Würfelanzahl für kritische Treffer: „1W8+3“ → „2W8+3“. */
export function critExpression(expr: string): string {
  return expr.replace(/(\d*)\s*[WwDd]\s*(\d+)/g, (_m, n, s) => `${(parseInt(n || '1', 10)) * 2}W${s}`);
}

/** Schadensausdruck mit Modifikator zusammensetzen: („1W8“, 3) → „1W8+3“. */
export function withMod(expr: string, mod: number): string {
  if (!mod) return expr;
  return `${expr}${fmtMod(mod)}`;
}

export interface AttackResult {
  attack: DiceRoll;
  hit: boolean;
  crit: boolean;
  fumble: boolean;
  damage?: DiceRoll;
  amount: number; // Schaden, der abzuziehen ist (0 bei Fehlschlag)
  text: string; // Protokollzeile
}

/** Waffen- oder Zauberangriff: W20 + Bonus gegen RK, bei Treffer Schaden (kritisch = doppelte Würfel). */
export function resolveAttack(o: { attacker: string; target: string; weapon: string; bonus: number; damage: string; targetAc: number; mode?: RollMode; damageType?: string; random?: Rnd }): AttackResult {
  const attack = roll(`W20${o.bonus ? fmtMod(o.bonus) : ''}`, { label: `${o.weapon} → ${o.target}`, roller: o.attacker, mode: o.mode, random: o.random });
  const nat = attack.natural ?? 0;
  const crit = nat === 20;
  const fumble = nat === 1;
  const hit = crit || (!fumble && attack.total >= o.targetAc);
  if (!hit) {
    return { attack, hit, crit, fumble, amount: 0, text: `${o.attacker} greift ${o.target} mit ${o.weapon} an: ${attack.total}${fumble ? ' (natürliche 1)' : ''} gegen RK ${o.targetAc} – verfehlt.` };
  }
  if (!o.damage) {
    return { attack, hit, crit, fumble, amount: 0, text: `${o.attacker} trifft ${o.target} mit ${o.weapon} (${attack.total} gegen RK ${o.targetAc})${crit ? ' – KRITISCH' : ''}.` };
  }
  const damage = roll(crit ? critExpression(o.damage) : o.damage, { label: `Schaden ${o.weapon}${crit ? ' (kritisch)' : ''}`, roller: o.attacker, random: o.random });
  const amount = Math.max(0, damage.total);
  return { attack, hit, crit, fumble, damage, amount, text: `${o.attacker} trifft ${o.target} mit ${o.weapon} (${attack.total} gegen RK ${o.targetAc})${crit ? ' – KRITISCHER TREFFER' : ''}: ${amount}${o.damageType ? ` ${o.damageType}` : ''} Schaden.` };
}

export interface SaveResult {
  save: DiceRoll;
  saved: boolean;
  damage?: DiceRoll;
  amount: number;
  text: string;
}

/** Zauber mit Rettungswurf: Ziel würfelt W20 + Rettungswurfbonus gegen den Zauber-SG. */
export function resolveSave(o: { caster: string; target: string; spell: string; dc: number; saveBonus: number; saveLabel: string; damage?: string; halfOnSave?: boolean; damageType?: string; random?: Rnd }): SaveResult {
  const save = roll(`W20${o.saveBonus ? fmtMod(o.saveBonus) : ''}`, { label: `${o.saveLabel}-Rettungswurf gegen ${o.spell}`, roller: o.target, dc: o.dc, random: o.random });
  const saved = save.total >= o.dc;
  if (!o.damage) {
    return { save, saved, amount: 0, text: `${o.caster} wirkt ${o.spell} auf ${o.target}: Rettungswurf ${save.total} gegen SG ${o.dc} – ${saved ? 'widersteht' : 'betroffen'}.` };
  }
  if (saved && !o.halfOnSave) {
    return { save, saved, amount: 0, text: `${o.caster} wirkt ${o.spell} auf ${o.target}: Rettungswurf ${save.total} gegen SG ${o.dc} – kein Schaden.` };
  }
  const damage = roll(o.damage, { label: `Schaden ${o.spell}`, roller: o.caster, random: o.random });
  const amount = saved ? Math.floor(damage.total / 2) : damage.total;
  return { save, saved, damage, amount, text: `${o.caster} wirkt ${o.spell} auf ${o.target}: Rettungswurf ${save.total} gegen SG ${o.dc} – ${saved ? `halber Schaden: ${amount}` : `${amount}`}${o.damageType ? ` ${o.damageType}` : ''} Schaden.` };
}

/** Schaden oder Heilung ohne Trefferwurf (Magisches Geschoss, Heiltrank, Wunden heilen). */
export function resolvePlain(o: { actor: string; target: string; what: string; expr: string; heal?: boolean; damageType?: string; random?: Rnd }): { roll: DiceRoll; amount: number; text: string } {
  const r = roll(o.expr, { label: `${o.heal ? 'Heilung' : 'Schaden'} ${o.what}`, roller: o.actor, random: o.random });
  const amount = Math.max(0, r.total);
  const text = o.heal
    ? `${o.actor} heilt ${o.target === o.actor ? 'sich' : o.target} mit ${o.what}: +${amount} TP.`
    : `${o.actor} trifft ${o.target} mit ${o.what} automatisch: ${amount}${o.damageType ? ` ${o.damageType}` : ''} Schaden.`;
  return { roll: r, amount, text };
}

/** Rettungswurfbonus eines Gegners. Gegnervorlagen kennen keine Attribute – Standard +0,
 *  außer ein Bonus steht in den Notizen, z. B. „GES-Rettungswurf +2“. */
export function enemySaveBonus(notes: string | undefined, saveLabel: string): number {
  if (!notes) return 0;
  const m = notes.match(new RegExp(`${saveLabel}[- ]Rettungswurf\\s*([+-]\\d+)`, 'i'));
  return m ? parseInt(m[1], 10) : 0;
}

/** Zaubertricks werden ab Stufe 5, 11 und 17 stärker (mehr Würfel). */
export function cantripDamage(expr: string, level: number): string {
  const k = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
  if (k === 1) return expr;
  return expr.replace(/^(\d*)W(\d+)/, (_m, n, s) => `${(parseInt(n || '1', 10)) * k}W${s}`);
}
