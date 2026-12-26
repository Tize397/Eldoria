import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { X } from 'lucide-react';
import type { DiceRoll, RollMode } from '../core/types';
import { rollAndLog } from '../state/actions';
import { useToast } from '../state/store';
import { cn } from './components';

const useRollFx = create<{ current: DiceRoll | null; key: number; show: (r: DiceRoll) => void; hide: () => void }>((set, get) => ({
  current: null,
  key: 0,
  show: (r) => set({ current: r, key: get().key + 1 }),
  hide: () => set({ current: null }),
}));

/** Zeigt einen bereits gewürfelten Wurf animiert an (ohne ihn erneut zu protokollieren). */
export const useShowRoll = () => useRollFx((s) => s.show);

/** Würfelt, protokolliert und zeigt das Ergebnis animiert an. */
export function useRoller() {
  const show = useRollFx((s) => s.show);
  const toast = useToast();
  return (expression: string, opts: { label?: string; roller?: string; mode?: RollMode; dc?: number } = {}) => {
    try {
      const r = rollAndLog(expression, opts);
      show(r);
      return r;
    } catch (e) {
      toast((e as Error).message, 'error');
      return null;
    }
  };
}

export function RollBreakdown({ r }: { r: DiceRoll }) {
  return (
    <span className="tabular-nums">
      {r.terms.map((t, i) => (
        <span key={i}>
          {i > 0 && ' + '}
          {t.count}W{t.sides} [
          {t.rolls.map((v, j) => {
            const dropped = t.kept.length < t.rolls.length && !(t.kept[0] === v && t.rolls.indexOf(v) === j);
            return (
              <span key={j} className={cn(dropped && 'line-through opacity-50', t.sides === 20 && v === 20 && !dropped && 'text-moss-400 font-semibold', t.sides === 20 && v === 1 && !dropped && 'text-blood-400 font-semibold')}>
                {j > 0 && ', '}
                {v}
              </span>
            );
          })}
          ]
        </span>
      ))}
      {r.modifier !== 0 && ` ${r.modifier > 0 ? '+' : '−'} ${Math.abs(r.modifier)}`}
    </span>
  );
}

export function RollOverlay() {
  const { current, key, hide } = useRollFx();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!current) return;
    setSettled(false);
    const t1 = setTimeout(() => setSettled(true), 600);
    const t2 = setTimeout(hide, 5000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [key, current, hide]);
  if (!current) return null;
  const nat = current.natural;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex justify-center px-4" data-testid="roll-overlay">
      <div className="pointer-events-auto flex w-full max-w-sm items-center gap-4 rounded-2xl border border-gold-500/50 bg-ink-850/95 p-4 shadow-2xl backdrop-blur animate-fadein">
        <div key={key} className={cn('flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 font-display text-3xl animate-roll', nat === 20 ? 'border-moss-400 text-moss-400' : nat === 1 ? 'border-blood-400 text-blood-400' : 'border-gold-400 text-gold-300')} data-testid="roll-total">
          {settled ? current.total : '?'}
        </div>
        <div className="min-w-0 flex-1 text-sm">
          <div className="truncate font-medium text-parchment-100">{current.label || current.expression}{current.roller && <span className="text-parchment-200/60"> – {current.roller}</span>}</div>
          <div className="text-xs text-parchment-200/70"><RollBreakdown r={current} /></div>
          {current.mode !== 'normal' && <div className="text-xs text-gold-400">{current.mode === 'vorteil' ? 'Mit Vorteil' : 'Mit Nachteil'}</div>}
          {settled && nat === 20 && <div className="text-xs font-semibold text-moss-400">Natürliche 20!</div>}
          {settled && nat === 1 && <div className="text-xs font-semibold text-blood-400">Natürliche 1!</div>}
          {settled && current.success !== undefined && <div className={cn('text-xs font-semibold', current.success ? 'text-moss-400' : 'text-blood-400')}>{current.success ? 'Erfolg' : 'Misserfolg'} (SG {current.dc})</div>}
        </div>
        <button onClick={hide} aria-label="Ergebnis schließen" className="self-start text-parchment-200/50"><X size={16} /></button>
      </div>
    </div>
  );
}
