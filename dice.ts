// Würfelsystem. Zufall kommt aus crypto.getRandomValues (mit Rejection Sampling, damit
// jede Augenzahl exakt gleich wahrscheinlich ist). Ergebnisse sind nach dem Wurf eingefroren.
import type { DiceRoll, DiceTerm, RollMode } from './types';
import { uid } from './id';

export const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;

export type RandomSource = (sides: number) => number;

export const cryptoRandom: RandomSource = (sides) => {
  const max = 0x100000000; // 2^32
  const limit = max - (max % sides);
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return (buf[0] % sides) + 1;
  }
};

export interface ParsedExpression {
  dice: { count: number; sides: number }[];
  modifier: number;
}

/** Akzeptiert z. B. "W20+5", "2w6 + 1d4 - 1", "3d8". */
export function parseExpression(input: string): ParsedExpression {
  const s = input.replace(/\s+/g, '').toLowerCase().replace(/w/g, 'd');
  if (!s) throw new Error('Leerer Ausdruck');
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(s)) throw new Error(`Ungültiger Würfelausdruck: „${input}“`);
  const parts = s.match(/[+-]?[^+-]+/g) ?? [];
  const dice: { count: number; sides: number }[] = [];
  let modifier = 0;
  for (const p of parts) {
    const sign = p.startsWith('-') ? -1 : 1;
    const body = p.replace(/^[+-]/, '');
    if (body.includes('d')) {
      if (sign < 0) throw new Error('Abgezogene Würfel werden nicht unterstützt');
      const [c, sd] = body.split('d');
      const count = c === '' ? 1 : parseInt(c, 10);
      const sides = parseInt(sd, 10);
      if (!(DICE_SIDES as readonly number[]).includes(sides)) throw new Error(`W${sides} gibt es nicht (erlaubt: W4, W6, W8, W10, W12, W20, W100)`);
      if (count < 1 || count > 100) throw new Error('Anzahl der Würfel muss zwischen 1 und 100 liegen');
      dice.push({ count, sides });
    } else {
      modifier += sign * parseInt(body, 10);
    }
  }
  if (dice.length === 0) throw new Error('Mindestens ein Würfel nötig');
  return { dice, modifier };
}

export function formatExpression(p: ParsedExpression): string {
  const d = p.dice.map((x) => `${x.count}W${x.sides}`).join(' + ');
  if (!p.modifier) return d;
  return `${d} ${p.modifier > 0 ? '+' : '−'} ${Math.abs(p.modifier)}`;
}

export interface RollOptions {
  label?: string;
  roller?: string;
  mode?: RollMode;
  dc?: number;
  random?: RandomSource;
  now?: Date;
}

/**
 * Führt einen Wurf aus. Vorteil/Nachteil gilt für einen einzelnen W20 (Standardregel):
 * es werden zwei W20 geworfen und der höhere bzw. niedrigere gewertet.
 * Erfolg/Misserfolg wird nur bestimmt, wenn ein Schwierigkeitsgrad (dc) übergeben wurde.
 */
export function roll(expression: string, opts: RollOptions = {}): DiceRoll {
  const rnd = opts.random ?? cryptoRandom;
  const parsed = parseExpression(expression);
  const mode: RollMode = opts.mode ?? 'normal';
  const singleD20 = parsed.dice.length === 1 && parsed.dice[0].count === 1 && parsed.dice[0].sides === 20;
  const effectiveMode: RollMode = singleD20 ? mode : 'normal';

  const terms: DiceTerm[] = parsed.dice.map(({ count, sides }) => {
    if (sides === 20 && count === 1 && effectiveMode !== 'normal') {
      const a = rnd(20);
      const b = rnd(20);
      const kept = effectiveMode === 'vorteil' ? Math.max(a, b) : Math.min(a, b);
      return { count, sides, rolls: [a, b], kept: [kept] };
    }
    const rolls = Array.from({ length: count }, () => rnd(sides));
    return { count, sides, rolls, kept: [...rolls] };
  });

  const total = terms.reduce((s, t) => s + t.kept.reduce((a, b) => a + b, 0), 0) + parsed.modifier;
  const result: DiceRoll = {
    id: uid(),
    timestamp: (opts.now ?? new Date()).toISOString(),
    expression: formatExpression(parsed),
    label: opts.label?.trim() || '',
    roller: opts.roller?.trim() || '',
    mode: effectiveMode,
    terms,
    modifier: parsed.modifier,
    total,
  };
  if (singleD20) result.natural = terms[0].kept[0];
  if (typeof opts.dc === 'number' && Number.isFinite(opts.dc)) {
    result.dc = opts.dc;
    result.success = total >= opts.dc;
  }
  return deepFreeze(result);
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.values(o as object).forEach((v) => deepFreeze(v));
    Object.freeze(o);
  }
  return o;
}
