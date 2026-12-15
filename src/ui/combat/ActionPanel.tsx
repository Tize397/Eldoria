// Aktionsleiste im Kampf: alles, was die ausgewählte Einheit in ihrem Zug tun kann.
// Jeder Wurf wird selbst ausgelöst: erst „Angriff würfeln“, bei Treffer „Schaden würfeln“.
// Bonus, RK, Reichweite und Vor-/Nachteil bestimmt die App.
import { useEffect, useState } from 'react';
import { Crosshair, Footprints, Heart, Shield, Sparkles, Swords, FlaskConical, Bot, ArrowRightToLine, Dices, Info, MapPin, Skull } from 'lucide-react';
import type { CombatUnit, RollMode } from '../../core/types';
import { useCampaign, useToast } from '../../state/store';
import { effectiveStats } from '../../core/equipment';
import { formatMeters, fmtMod, spellAttackBonus, spellSaveDc, ABILITY_LABELS, spellMod, deathState, DEATH_LABELS } from '../../core/rules';
import { spellInfo, KIND_LABELS } from '../../core/spells';
import { advanceToward, at, autoEnemyTurn, castSpell, cantripDamage, distance, enemyAttacks, freeSlots, heroAttackOptions, isHostile, potionsOf, rangeFor, rollAttack, rollDamage, rollDeathSave, spellReach, unitStats, usePotion, type ActionOutcome, type PendingDamage } from '../../state/combat';
import { withMod, critExpression } from '../../core/combatActions';
import type { Reach } from '../../core/grid';
import { Badge, cn } from '../components';
import { useShowRoll } from '../RollOverlay';
import { ProbeAssistant } from '../probe';
import { DeathBoxes } from '../shared';

export function ActionPanel({ actor, activeId, targetId, onTarget }: { actor: CombatUnit; activeId?: string; targetId: string | null; onTarget: (id: string | null) => void }) {
  const c = useCampaign();
  const toast = useToast();
  const showRoll = useShowRoll();
  const cb = c.combat!;
  const st = unitStats(c, actor);
  const ch = st.ch;
  const stats = ch ? effectiveStats(ch) : undefined;
  const [mode, setMode] = useState<RollMode>('normal');
  const [last, setLast] = useState<ActionOutcome | null>(null);
  const [pending, setPending] = useState<PendingDamage | null>(null);
  const [probe, setProbe] = useState(false);
  useEffect(() => { setMode(stats?.armorPenalty ? 'nachteil' : 'normal'); setLast(null); setPending(null); }, [actor.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const others = cb.units.filter((u) => u.id !== actor.id && u.x !== null);
  const target = others.find((u) => u.id === targetId);
  const isActive = activeId === actor.id;
  const down = st.hp <= 0;
  const dState = ch ? deathState(ch) : undefined;

  const run = (fn: () => ActionOutcome) => {
    if (pending) { toast('Erst den offenen Schadenswurf würfeln.', 'warn'); return; }
    const r = fn();
    if (!r.ok) { toast(r.text, 'warn'); return; }
    if (r.rolls[0]) showRoll(r.rolls[0]);
    setLast(r);
    setPending(r.pending ?? null);
  };
  const needTarget = (fn: () => ActionOutcome) => () => {
    if (!target) { toast('Bitte zuerst ein Ziel wählen – auf dem Raster antippen oder oben auswählen.', 'warn'); return; }
    run(fn);
  };
  const doDamage = () => {
    if (!pending) return;
    const r = rollDamage(pending);
    if (r.rolls[0]) showRoll(r.rolls[0]);
    setLast(r);
    setPending(null);
  };
  /** Kurzinfo zur Reichweite für einen Knopf: Nahkampf/Fernkampf, Abstand, Nachteil oder außer Reichweite. */
  const rangeHint = (reach: Reach) => {
    if (!target) return <span className="block text-[11px] text-parchment-200/45">{reach.label}</span>;
    const rc = rangeFor(actor.id, target.id, reach);
    if (!rc) return null;
    return <span className={cn('block text-[11px]', !rc.ok ? 'text-blood-400' : rc.mode === 'nachteil' ? 'text-gold-400' : 'text-parchment-200/50')}>{rc.text}</span>;
  };

  return (
    <div className="card p-3" data-testid="action-panel">
      <div className="flex items-center gap-2">
        <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: actor.color }} />
        <div className="min-w-0 flex-1 truncate font-display text-lg text-gold-300">{actor.name}</div>
        <Badge tone="gray"><MapPin size={11} /> {at(actor)}</Badge>
        {isActive ? <Badge tone="gold">am Zug</Badge> : <Badge tone="gray">nicht am Zug</Badge>}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-parchment-200/75">
        <span className="flex items-center gap-1"><Heart size={12} className="text-blood-400" /> {st.hp}/{st.maxHp} TP{st.temp ? ` (+${st.temp})` : ''}</span>
        <span className="flex items-center gap-1"><Shield size={12} /> RK {st.ac}</span>
        <span className="flex items-center gap-1"><Footprints size={12} /> {isActive ? `noch ${formatMeters(Math.max(0, st.speed - actor.movedThisTurn))}` : formatMeters(st.speed)}</span>
        {ch && ch.spellSlots.length > 0 && <span className="flex items-center gap-1"><Sparkles size={12} className="text-arcane-400" /> {ch.spellSlots.map((s) => `G${s.level}: ${s.max - s.used}/${s.max}`).join(' · ')}</span>}
      </div>
      {st.conditions.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{st.conditions.map((x) => <Badge key={x} tone="red">{x}</Badge>)}</div>}
      {stats?.armorPenalty && <p className="mt-2 rounded-lg border border-gold-600/40 bg-gold-500/10 px-2 py-1.5 text-xs text-gold-300">⚠ Rüstung/Schild ohne Übung: Nachteil auf Angriffe, kein Zaubern.</p>}

      {down && ch && (
        <div className="mt-3 rounded-xl border border-blood-500/40 bg-blood-600/10 p-3" data-testid="death-saves">
          <div className="flex items-center gap-2 text-sm text-blood-400"><Skull size={15} /> {ch.name} ist {DEATH_LABELS[dState!]}.</div>
          <DeathBoxes s={ch.deathSaves.successes} f={ch.deathSaves.failures} />
          {dState === 'sterbend' && <button className="btn-primary mt-2 w-full !min-h-[44px]" onClick={() => run(() => rollDeathSave(actor.id))} data-testid="death-save-roll"><Dices size={16} /> Rettungswurf gegen den Tod (W20, ab 10 Erfolg)</button>}
          <p className="mt-2 text-[11px] text-parchment-200/55">Heilung (Trank, Zauber) weckt den Helden sofort. Schaden bei 0 TP zählt als Fehlschlag, ein kritischer Treffer als zwei.</p>
        </div>
      )}
      {down && !ch && <p className="mt-2 rounded-lg border border-blood-500/40 bg-blood-600/15 px-2 py-1.5 text-xs text-blood-400">Besiegt.</p>}

      {!down && (
        <div className="mt-3">
          <div className="label flex items-center gap-1"><Crosshair size={13} /> Ziel</div>
          <select className="input !min-h-[40px]" value={targetId ?? ''} onChange={(e) => onTarget(e.target.value || null)} aria-label="Ziel wählen" data-testid="target-select">
            <option value="">– Ziel wählen –</option>
            {others.map((u) => { const s = unitStats(c, u); return <option key={u.id} value={u.id}>{u.name} ({at(u)}){isHostile(actor, u) ? '' : ' – verbündet'} · RK {s.ac} · {s.hp}/{s.maxHp} TP · {formatMeters(distance(actor, u))}</option>; })}
          </select>
          <div className="mt-2 flex gap-1" role="group" aria-label="Würfelmodus">
            {(['normal', 'vorteil', 'nachteil'] as RollMode[]).map((m) => (
              <button key={m} className={cn('chip flex-1 justify-center', mode === m ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/25 text-parchment-200/60')} onClick={() => setMode(m)} aria-pressed={mode === m}>{m === 'normal' ? 'Normal' : m === 'vorteil' ? 'Vorteil' : 'Nachteil'}</button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-parchment-200/45">Nachteil durch Reichweite oder Feinde direkt daneben rechnet die App selbst dazu.</p>
        </div>
      )}

      {pending && (
        <div className="mt-3 rounded-xl border border-gold-500/60 bg-gold-500/10 p-3" data-testid="pending-damage">
          <div className="text-sm">{pending.half ? 'Rettungswurf geschafft – halber Schaden.' : pending.crit ? 'Kritischer Treffer – doppelte Schadenswürfel!' : 'Treffer!'}</div>
          <button className="btn-primary mt-2 w-full !min-h-[46px]" onClick={doDamage} data-testid="roll-damage"><Dices size={16} /> Schaden würfeln: {pending.crit ? critExpression(pending.damage) : pending.damage}{pending.damageType ? ` ${pending.damageType}` : ''}{pending.half ? ' (halbiert)' : ''}</button>
        </div>
      )}

      {!down && ch && stats && (
        <>
          <Section icon={<Swords size={13} />} title="Waffenangriff">
            {heroAttackOptions(ch).length === 0 && <p className="text-xs text-parchment-200/50">Keine Waffe angelegt.</p>}
            {heroAttackOptions(ch).map((a) => (
              <button key={a.key} disabled={!!pending} className="btn-secondary w-full !min-h-[44px] justify-between !px-3 text-left" onClick={needTarget(() => rollAttack(actor.id, target!.id, { name: a.name, bonus: a.bonus, damage: a.damage, damageType: a.damageType, reach: a.reach }, mode))} data-testid="hero-attack">
                <span className="min-w-0"><span className="block truncate font-medium">{a.name} – Angriff würfeln</span>{rangeHint(a.reach)}{!a.proficient && <span className="block text-[11px] text-gold-400">nicht geübt – ohne Übungsbonus</span>}</span>
                <span className="shrink-0 text-xs tabular-nums text-parchment-200/70">{fmtMod(a.bonus)} · {a.damage}</span>
              </button>
            ))}
          </Section>

          {ch.spells.length > 0 && (
            <Section icon={<Sparkles size={13} />} title={`Zauber${spellAttackBonus(ch) !== null ? ` (Angriff ${fmtMod(spellAttackBonus(ch)!)}, SG ${spellSaveDc(ch)})` : ''}`}>
              {[...ch.spells].filter((s) => s.level === 0 || s.prepared).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).map((s) => {
                const info = spellInfo(s);
                const noSlot = s.level > 0 && freeSlots(ch, s.level) === 0;
                const dmg = info?.damage ? (s.level === 0 ? cantripDamage(info.damage, ch.level) : info.kind === 'heilung' && info.addMod ? withMod(info.damage, spellMod(ch)) : info.damage) : '';
                const step = !info ? 'frei würfeln' : info.kind === 'angriff' ? 'Angriff würfeln' : info.kind === 'rettungswurf' ? `${ABILITY_LABELS[info.save!].short}-Rettungswurf des Ziels` : info.kind === 'auto' ? 'Schaden würfeln' : info.kind === 'heilung' ? 'Heilung würfeln' : 'wirken';
                const detail = !info ? '' : `${KIND_LABELS[info.kind]}${dmg ? ` · ${dmg}` : ''}`;
                const offensive = info && (info.kind === 'angriff' || info.kind === 'rettungswurf' || info.kind === 'auto');
                return (
                  <button key={s.id} disabled={noSlot || !info || stats.armorPenalty || !!pending} className="btn-secondary w-full !min-h-[44px] justify-between !px-3 text-left" title={info?.short} onClick={() => run(() => castSpell(actor.id, s.id, targetId, mode))} data-testid="hero-spell">
                    <span className="min-w-0"><span className="block truncate font-medium">{s.name} – {step} <span className="text-xs font-normal text-parchment-200/50">{s.level === 0 ? 'Zaubertrick' : `Grad ${s.level}`}</span></span>{noSlot && <span className="block text-[11px] text-blood-400">kein Zauberplatz frei</span>}{offensive && info.range && rangeHint(spellReach(info.range))}</span>
                    <span className="shrink-0 text-xs text-parchment-200/70">{detail}</span>
                  </button>
                );
              })}
            </Section>
          )}

          {potionsOf(ch).length > 0 && (
            <Section icon={<FlaskConical size={13} />} title="Tränke">
              {potionsOf(ch).map(({ item, heal }) => (
                <div key={item.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{item.name} ×{item.quantity} <span className="text-xs text-parchment-200/50">({heal})</span></span>
                  <button className="btn-secondary !min-h-[38px] !px-2.5 text-xs" disabled={!!pending} onClick={() => run(() => usePotion(actor.id, item.id))} data-testid="drink-potion">Trinken</button>
                  {target && !isHostile(actor, target) && <button className="btn-ghost !min-h-[38px] !px-2 text-xs" disabled={!!pending} onClick={() => run(() => usePotion(actor.id, item.id, target.id))}>{target.name} geben</button>}
                </div>
              ))}
            </Section>
          )}
        </>
      )}

      {!down && !ch && (
        <>
          <Section icon={<Swords size={13} />} title="Angriffe">
            {enemyAttacks(actor).length === 0 && <p className="text-xs text-parchment-200/50">Keine Angriffe hinterlegt. Format: „Name +4 (1W6+2)“.</p>}
            {enemyAttacks(actor).map((a, i) => (
              <button key={i} disabled={!!pending} className="btn-secondary w-full !min-h-[44px] justify-between !px-3 text-left" onClick={needTarget(() => rollAttack(actor.id, target!.id, { name: a.name, bonus: a.bonus, damage: a.damage, reach: a.reach }, mode))} data-testid="enemy-attack">
                <span className="min-w-0"><span className="block truncate font-medium">{a.name} – Angriff würfeln</span>{rangeHint(a.reach)}</span>
                <span className="shrink-0 text-xs tabular-nums text-parchment-200/70">{fmtMod(a.bonus)} · {a.damage}</span>
              </button>
            ))}
          </Section>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="btn-secondary !min-h-[42px] text-xs" disabled={!target || !!pending} onClick={() => { const m = advanceToward(actor.id, target!.id); if (!m) toast('Kein Schritt möglich (schon daneben, keine Bewegung übrig oder Weg versperrt).', 'info'); }} data-testid="enemy-advance"><ArrowRightToLine size={15} /> Heranrücken</button>
            <button className="btn-primary !min-h-[42px] text-xs" disabled={!!pending} onClick={() => { const t = autoEnemyTurn(actor.id); setLast({ ok: true, text: t.join(' ') || `${actor.name} handelt (siehe Protokoll).`, rolls: [] }); }} data-testid="enemy-auto"><Bot size={15} /> Ganzer Zug automatisch</button>
          </div>
          {actor.notes && <p className="mt-2 flex gap-1.5 text-xs text-parchment-200/60"><Info size={13} className="mt-0.5 shrink-0" /> {actor.notes}</p>}
        </>
      )}

      {!down && <button className="btn-ghost mt-3 w-full !min-h-[40px] text-sm" onClick={() => setProbe(true)} data-testid="combat-probe"><Dices size={15} /> Etwas anderes versuchen (Probe)</button>}

      {last && (
        <div className={cn('mt-3 rounded-xl border px-3 py-2 text-sm', last.hit === false ? 'border-parchment-200/20 bg-ink-950/50' : last.crit ? 'border-moss-400/60 bg-moss-500/10' : 'border-gold-600/40 bg-gold-500/10')} data-testid="action-result">
          {last.text}
          {last.amount ? <div className="mt-1 text-xs text-parchment-200/55">Lebenspunkte wurden angepasst.</div> : null}
        </div>
      )}
      {probe && <ProbeAssistant onClose={() => setProbe(false)} ch={ch} roller={actor.name} />}
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <div className="label flex items-center gap-1">{icon} {title}</div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}
