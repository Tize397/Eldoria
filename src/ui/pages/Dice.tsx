import { useMemo, useState } from 'react';
import { Dices, RotateCcw, Lock, Wand2 } from 'lucide-react';
import { ProbeAssistant } from '../probe';
import type { RollMode } from '../../core/types';
import { DICE_SIDES, formatExpression, parseExpression } from '../../core/dice';
import { useCampaign } from '../../state/store';
import { Card, Field, NumberInput, PageHeader, cn, formatDate } from '../components';
import { RollBreakdown, useRoller } from '../RollOverlay';

function DieShape({ sides, size = 44 }: { sides: number; size?: number }) {
  const s = size;
  const shapes: Record<number, string> = {
    4: `${s / 2},4 ${s - 4},${s - 6} 4,${s - 6}`,
    6: `6,6 ${s - 6},6 ${s - 6},${s - 6} 6,${s - 6}`,
    8: `${s / 2},2 ${s - 4},${s / 2} ${s / 2},${s - 2} 4,${s / 2}`,
    10: `${s / 2},2 ${s - 3},${s * 0.42} ${s / 2},${s - 2} 3,${s * 0.42}`,
    12: `${s / 2},2 ${s - 4},${s * 0.3} ${s - 8},${s - 4} 8,${s - 4} 4,${s * 0.3}`,
    20: `${s / 2},2 ${s - 4},${s * 0.27} ${s - 4},${s * 0.73} ${s / 2},${s - 2} 4,${s * 0.73} 4,${s * 0.27}`,
  };
  if (sides === 100) return <svg width={s} height={s} aria-hidden><circle cx={s / 2} cy={s / 2} r={s / 2 - 3} fill="none" stroke="currentColor" strokeWidth={2} /><circle cx={s / 2} cy={s / 2} r={s / 4} fill="none" stroke="currentColor" strokeWidth={1.2} /></svg>;
  return <svg width={s} height={s} aria-hidden><polygon points={shapes[sides]} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" /></svg>;
}

export function DicePage() {
  const c = useCampaign();
  const roller = useRoller();
  const [pool, setPool] = useState<Record<number, number>>({});
  const [mod, setMod] = useState(0);
  const [mode, setMode] = useState<RollMode>('normal');
  const [dcText, setDcText] = useState('');
  const [label, setLabel] = useState('');
  const [who, setWho] = useState('');
  const [free, setFree] = useState('');
  const [filter, setFilter] = useState('');
  const [probe, setProbe] = useState(false);

  const poolExpr = useMemo(() => {
    const dice = Object.entries(pool).filter(([, n]) => n > 0).map(([s, n]) => ({ count: n, sides: Number(s) }));
    if (!dice.length) return '';
    return formatExpression({ dice, modifier: mod });
  }, [pool, mod]);
  const isSingleD20 = Object.entries(pool).filter(([, n]) => n > 0).length === 1 && pool[20] === 1;
  const dc = parseInt(dcText, 10);

  const doRoll = (expr: string) => {
    const r = roller(expr, { label, roller: who, mode, dc: Number.isFinite(dc) ? dc : undefined });
    if (r) setPool({});
  };

  let freeError = '';
  if (free.trim()) {
    try { parseExpression(free); } catch (e) { freeError = (e as Error).message; }
  }

  const log = c.diceLog.filter((r) => !filter || `${r.label} ${r.roller} ${r.expression}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div>
      <PageHeader title="Würfel" subtitle="Tippe Würfel an, um sie in den Becher zu legen. Jeder Wurf wird unveränderlich protokolliert." actions={<button className="btn-primary" onClick={() => setProbe(true)} data-testid="probe-open"><Wand2 size={16} /> Was willst du tun?</button>} />
      {probe && <ProbeAssistant onClose={() => setProbe(false)} />}
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-5">
          <Card title="Würfelbecher">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {DICE_SIDES.map((s) => (
                <button key={s} onClick={() => setPool({ ...pool, [s]: (pool[s] ?? 0) + 1 })} onContextMenu={(e) => { e.preventDefault(); setPool({ ...pool, [s]: Math.max(0, (pool[s] ?? 0) - 1) }); }} className={cn('relative flex flex-col items-center gap-1 rounded-2xl border py-3 transition active:scale-95', pool[s] ? 'border-gold-400 bg-gold-500/10 text-gold-300' : 'border-gold-700/25 text-parchment-200/80 hover:border-gold-600/50')} data-testid={`die-${s}`} aria-label={`W${s} hinzufügen`}>
                  <DieShape sides={s} />
                  <span className="text-sm font-semibold">W{s}</span>
                  {!!pool[s] && <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-gold-500 px-1 text-xs font-bold text-ink-950">{pool[s]}</span>}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Modifikator"><NumberInput value={mod} min={-30} max={30} onChange={setMod} ariaLabel="Modifikator" /></Field>
              <Field label="Schwierigkeitsgrad (optional)" hint="Nur mit SG wird Erfolg/Misserfolg angezeigt."><input className="input" inputMode="numeric" placeholder="z. B. 12" value={dcText} onChange={(e) => setDcText(e.target.value.replace(/\D/g, ''))} data-testid="dice-dc" /></Field>
              <Field label="Wofür? (optional)"><input className="input" placeholder="z. B. Wahrnehmung" value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
              <Field label="Wer würfelt?">
                <select className="input" value={who} onChange={(e) => setWho(e.target.value)}>
                  <option value="">–</option>
                  {c.characters.map((ch) => <option key={ch.id} value={ch.name}>{ch.name}</option>)}
                  <option value="Spielleiter">Spielleiter</option>
                </select>
              </Field>
            </div>
            <div className="mt-4">
              <div className="label">Vorteil / Nachteil (gilt für einen einzelnen W20)</div>
              <div className="grid grid-cols-3 gap-2">
                {(['normal', 'vorteil', 'nachteil'] as RollMode[]).map((m) => (
                  <button key={m} onClick={() => setMode(m)} className={cn('btn-secondary', mode === m && '!border-gold-400 !bg-gold-500/10 text-gold-300')}>{m === 'normal' ? 'Normal' : m === 'vorteil' ? 'Vorteil' : 'Nachteil'}</button>
                ))}
              </div>
              {mode !== 'normal' && !isSingleD20 && poolExpr && <p className="mt-1 text-xs text-gold-400">Vorteil/Nachteil wirkt nur, wenn genau ein W20 im Becher liegt.</p>}
            </div>
            <div className="mt-5 flex gap-2">
              <button className="btn-ghost" onClick={() => { setPool({}); setMod(0); }} disabled={!poolExpr && mod === 0}><RotateCcw size={16} /> Leeren</button>
              <button className="btn-primary flex-1 !min-h-[52px] text-base" disabled={!poolExpr} onClick={() => doRoll(poolExpr)} data-testid="roll-button">
                <Dices size={20} /> {poolExpr ? `${poolExpr} würfeln` : 'Würfel wählen'}
              </button>
            </div>
          </Card>
          <Card title="Freie Eingabe">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!freeError && free.trim()) doRoll(free); }}>
              <input className="input" placeholder="z. B. 2W6+3 oder 1W20+5" value={free} onChange={(e) => setFree(e.target.value)} aria-label="Würfelausdruck" data-testid="free-expr" />
              <button className="btn-primary" disabled={!free.trim() || !!freeError}>Würfeln</button>
            </form>
            {freeError && <p className="mt-2 text-sm text-blood-400">{freeError}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {['W20', '2W6', '1W8+2', '4W6', 'W100'].map((q) => <button key={q} className="chip min-h-[32px] border-gold-700/30 text-parchment-200/80" onClick={() => doRoll(q)}>{q}</button>)}
            </div>
          </Card>
        </div>
        <Card title="Würfelhistorie" actions={<span className="flex items-center gap-1 text-xs text-parchment-200/50"><Lock size={12} /> unveränderlich</span>}>
          <input className="input mb-3" placeholder="Historie filtern…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Historie filtern" />
          {log.length === 0 && <p className="text-sm text-parchment-200/50">Noch keine Würfe.</p>}
          <ol className="max-h-[70vh] space-y-2 overflow-y-auto pr-1" data-testid="dice-log">
            {log.slice(0, 200).map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-xl border border-gold-700/15 bg-ink-950/40 px-3 py-2">
                <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border font-display text-lg', r.natural === 20 ? 'border-moss-400 text-moss-400' : r.natural === 1 ? 'border-blood-400 text-blood-400' : 'border-gold-600/50 text-gold-300')}>{r.total}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{r.label || r.expression}{r.roller && <span className="text-parchment-200/50"> · {r.roller}</span>}</div>
                  <div className="truncate text-xs text-parchment-200/55"><RollBreakdown r={r} />{r.mode !== 'normal' && ` · ${r.mode === 'vorteil' ? 'Vorteil' : 'Nachteil'}`}{r.success !== undefined && <span className={r.success ? 'text-moss-400' : 'text-blood-400'}> · {r.success ? 'Erfolg' : 'Misserfolg'} (SG {r.dc})</span>}</div>
                </div>
                <time className="shrink-0 text-[11px] text-parchment-200/40">{formatDate(r.timestamp, true)}</time>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
