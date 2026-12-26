// Aktionsleiste im Kampf: alles, was die ausgewählte Einheit in ihrem Zug tun kann.
// Jeder Wurf wird selbst ausgelöst: erst „Angriff würfeln“, bei Treffer „Schaden würfeln“.
// Bonus, RK, Reichweite, Deckung, Vor-/Nachteil und verbrauchte Aktionen bestimmt die App.
import { useEffect, useState } from 'react';
import { Crosshair, Footprints, Heart, Shield, Sparkles, Swords, FlaskConical, Bot, ArrowRightToLine, Dices, Info, MapPin, Skull, Zap, Flame, Star, Wind } from 'lucide-react';
import type { CombatUnit, RollMode } from '../../core/types';
import { useCampaign, useToast } from '../../state/store';
import { effectiveStats } from '../../core/equipment';
import { formatMeters, fmtMod, spellAttackBonus, spellSaveDc, ABILITY_LABELS, spellMod, deathState, DEATH_LABELS } from '../../core/rules';
import { spellInfo } from '../../core/spells';
import { FEATURE_USES, hasFeature, usesLeft } from '../../core/features';
import { TRAIT_INFO } from '../../core/monsters';
import { activeUnit, addSmite, advanceToward, areaTargets, at, attackCost, autoEnemyTurn, blockedBy, canSee, canSmite, castSpell, cantripDamage, distance, enemyAttacks, freeSlots, heroAttackOptions, isHostile, maneuver, MANEUVERS, moveLeft, potionsOf, rangeFor, rollAttack, rollDamage, rollDeathSave, spellCost, spellReach, unitStats, useFeature, usePotion, type ActionOutcome, type AttackOption, type Maneuver, type PendingDamage } from '../../state/combat';
import { setHeroPoint } from '../../state/world';
import { useStore } from '../../state/store';
import { withMod, critExpression } from '../../core/combatActions';
import type { Reach } from '../../core/grid';
import { Badge, cn } from '../components';
import { useShowRoll } from '../RollOverlay';
import { ProbeAssistant } from '../probe';
import { DeathBoxes } from '../shared';
import { sfx } from '../sound';

/** Klang passend zum Ergebnis. */
export function outcomeSound(r: ActionOutcome) {
  if (r.heal) sfx('heilung'); else if (r.crit) sfx('kritisch'); else if (r.amount) sfx('treffer'); else if (r.hit === false) sfx('daneben'); else if (r.rolls.length) sfx('wurf'); else sfx('zauber');
}

export function ActionPanel({ actor, targetId, onTarget }: { actor: CombatUnit; targetId: string | null; onTarget: (id: string | null) => void }) {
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
  const [more, setMore] = useState(false);
  useEffect(() => { setMode('normal'); setLast(null); setPending(null); }, [actor.id]);

  const others = cb.units.filter((u) => u.id !== actor.id && u.x !== null && canSee(c, actor, u));
  const target = others.find((u) => u.id === targetId);
  const isActive = activeUnit(cb)?.id === actor.id;
  const down = st.hp <= 0;
  const dState = ch ? deathState(ch) : undefined;
  const cond = (n: string) => st.conditions.includes(n);

  const run = (fn: () => ActionOutcome) => {
    if (pending) { toast('Erst den offenen Schadenswurf würfeln.', 'warn'); return; }
    const r = fn();
    if (!r.ok) { toast(r.text, 'warn'); return; }
    if (r.rolls[0]) showRoll(r.rolls[0]);
    outcomeSound(r);
    setLast(r);
    setPending(r.pending ?? null);
    setMode('normal');
  };
  const needTarget = (fn: () => ActionOutcome) => () => {
    if (!target) { toast('Bitte zuerst ein Ziel wählen – auf dem Raster antippen oder oben auswählen.', 'warn'); return; }
    run(fn);
  };
  const doDamage = () => {
    if (!pending) return;
    const r = rollDamage(pending);
    if (r.rolls[0]) showRoll(r.rolls[0]);
    outcomeSound(r);
    setLast(r);
    setPending(null);
  };
  const smite = () => { if (pending) { setPending(addSmite(pending)); sfx('zauber'); } };
  const heroic = () => { if (!ch) return; setHeroPoint(ch.id, false); setMode('vorteil'); toast(`${ch.name} setzt Heldenmut ein: Der nächste Angriff hat Vorteil.`, 'success'); };

  /** Kurzinfo für einen Knopf: Abstand, Deckung, Vor-/Nachteil mit Begründung oder warum es nicht geht. */
  const rangeHint = (reach: Reach) => {
    if (!target || !isHostile(actor, target)) return <span className="block text-[11px] text-parchment-200/45">{reach.label}</span>;
    const rc = rangeFor(actor.id, target.id, reach, mode);
    if (!rc) return null;
    return <span className={cn('block text-[11px] leading-snug', !rc.ok ? 'text-blood-400' : rc.mode === 'nachteil' ? 'text-gold-400' : rc.mode === 'vorteil' ? 'text-moss-400' : 'text-parchment-200/50')}>{rc.text}</span>;
  };
  const attackButton = (key: string, a: AttackOption & { proficient?: boolean }, id: string) => {
    const { cost, why } = attackCost(c, actor, { ...a, melee: a.reach.melee > 0 });
    return (
      <button key={key} disabled={!!pending || !!why} title={why ?? undefined} className="btn-secondary w-full !min-h-[44px] justify-between !px-3 text-left" onClick={needTarget(() => rollAttack(actor.id, target!.id, a, mode))} data-testid={id}>
        <span className="min-w-0"><span className="block truncate font-medium">{a.name} – Angriff würfeln</span>{why && isActive ? <span className="block text-[11px] text-parchment-200/45">{why}</span> : rangeHint(a.reach)}{a.proficient === false && <span className="block text-[11px] text-gold-400">nicht geübt – ohne Übungsbonus</span>}</span>
        <span className="shrink-0 text-right text-xs tabular-nums text-parchment-200/70">{fmtMod(a.bonus)} · {a.damage}<CostTag cost={cost} /></span>
      </button>
    );
  };
  const man = (m: Maneuver, lbl: string, hint: string, disabled = false) => {
    const why = blockedBy(c, actor, 'aktion') && !(ch && hasFeature(ch, 'Durchtriebene Handlung') && !actor.bonusUsed && m !== 'ausweichen');
    return <button key={m} disabled={!!pending || disabled || !!why} title={hint} className="btn-ghost !min-h-[38px] !px-2.5 text-xs" onClick={() => run(() => maneuver(actor.id, m))} data-testid={`man-${m}`}>{lbl}</button>;
  };
  const lightLeft = c.partyResources.find((r) => /fackel/i.test(r.name))?.current ?? 0;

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
        <span className="flex items-center gap-1" data-testid="move-left"><Footprints size={12} /> {isActive ? `noch ${formatMeters(moveLeft(c, actor))}` : formatMeters(st.speed)}</span>
        {ch && ch.spellSlots.length > 0 && <span className="flex items-center gap-1"><Sparkles size={12} className="text-arcane-400" /> {ch.spellSlots.map((s) => `G${s.level}: ${s.max - s.used}/${s.max}`).join(' · ')}</span>}
      </div>
      {cb.started && !down && (
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[11px]" data-testid="action-economy">
          {([['Aktion', !!actor.acted && !(actor.attacksLeft ?? 0), actor.attacksLeft ? `noch ${actor.attacksLeft}× Angriff` : ''], ['Bonusaktion', !!actor.bonusUsed, ''], ['Reaktion', !!actor.reacted, '']] as [string, boolean, string][]).map(([l, used, extra]) => (
            <span key={l} className={cn('rounded-lg border px-1 py-1', used ? 'border-parchment-200/10 text-parchment-200/35 line-through' : 'border-moss-500/40 bg-moss-500/10 text-moss-400')}>{extra || l}</span>
          ))}
        </div>
      )}
      {(st.conditions.length > 0 || actor.concentration || actor.dodging || actor.raging || actor.shielded || actor.blessed || actor.inspired || actor.hexedBy || actor.marked) && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {st.conditions.map((x) => <Badge key={x} tone={x === 'Versteckt' || x === 'Unsichtbar' ? 'green' : 'red'}>{x}</Badge>)}
          {actor.concentration && <Badge tone="gold">Konzentration: {actor.concentration}</Badge>}
          {actor.dodging && <Badge tone="green">weicht aus</Badge>}{actor.raging && <Badge tone="gold">Kampfrausch</Badge>}{actor.shielded && <Badge tone="green">Schild +5</Badge>}{actor.blessed && <Badge tone="green">gesegnet</Badge>}{actor.inspired && <Badge tone="green">inspiriert</Badge>}{actor.hexedBy && <Badge tone="red">verflucht</Badge>}{actor.marked && <Badge tone="red">angeleuchtet</Badge>}
        </div>
      )}
      {stats?.armorPenalty && <p className="mt-2 rounded-lg border border-gold-600/40 bg-gold-500/10 px-2 py-1.5 text-xs text-gold-300">⚠ Rüstung/Schild ohne Übung: Nachteil auf Angriffe, kein Zaubern.</p>}

      {down && ch && (
        <div className="mt-3 rounded-xl border border-blood-500/40 bg-blood-600/10 p-3" data-testid="death-saves">
          <div className="flex items-center gap-2 text-sm text-blood-400"><Skull size={15} /> {ch.name} ist {DEATH_LABELS[dState!]}.</div>
          <DeathBoxes s={ch.deathSaves.successes} f={ch.deathSaves.failures} />
          {dState === 'sterbend' && <button className="btn-primary mt-2 w-full !min-h-[44px]" disabled={!cb.loose && (!isActive || !!actor.acted)} onClick={() => run(() => rollDeathSave(actor.id))} data-testid="death-save-roll"><Dices size={16} /> {actor.acted && isActive ? 'Für diesen Zug gewürfelt' : 'Rettungswurf gegen den Tod (W20, ab 10 Erfolg)'}</button>}
          <p className="mt-2 text-[11px] text-parchment-200/55">Heilung (Trank, Zauber) weckt den Helden sofort. Schaden bei 0 TP zählt als Fehlschlag, ein kritischer Treffer als zwei.</p>
        </div>
      )}
      {down && !ch && <p className="mt-2 rounded-lg border border-blood-500/40 bg-blood-600/15 px-2 py-1.5 text-xs text-blood-400">Besiegt.</p>}

      {!down && (cond('Liegend') || cond('Festgesetzt') || cond('Gepackt')) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {cond('Liegend') && <button className="btn-secondary !min-h-[40px] text-xs" disabled={!isActive || !!pending} onClick={() => run(() => maneuver(actor.id, 'aufstehen'))} data-testid="man-aufstehen">Aufstehen (halbe Bewegung)</button>}
          {(cond('Festgesetzt') || cond('Gepackt')) && <button className="btn-secondary !min-h-[40px] text-xs" disabled={!!blockedBy(c, actor, 'aktion') || !!pending} onClick={() => run(() => maneuver(actor.id, 'befreien'))} data-testid="man-befreien">Losreißen (Aktion, SG {actor.holdDc ?? 12})</button>}
        </div>
      )}

      {!down && (
        <div className="mt-3">
          <div className="label flex items-center gap-1"><Crosshair size={13} /> Ziel</div>
          <select className="input !min-h-[40px]" value={target ? target.id : ''} onChange={(e) => onTarget(e.target.value || null)} aria-label="Ziel wählen" data-testid="target-select">
            <option value="">– Ziel wählen –</option>
            {others.map((u) => { const s = unitStats(c, u); return <option key={u.id} value={u.id}>{u.name} ({at(u)}){isHostile(actor, u) ? '' : ' – verbündet'} · RK {s.ac} · {s.hp}/{s.maxHp} TP · {formatMeters(distance(actor, u))}</option>; })}
          </select>
          <div className="mt-2 flex gap-1" role="group" aria-label="Würfelmodus">
            {(['normal', 'vorteil', 'nachteil'] as RollMode[]).map((m) => (
              <button key={m} className={cn('chip flex-1 justify-center', mode === m ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/25 text-parchment-200/60')} onClick={() => setMode(m)} aria-pressed={mode === m}>{m === 'normal' ? 'Normal' : m === 'vorteil' ? 'Vorteil' : 'Nachteil'}</button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-parchment-200/45">Nur umstellen, wenn der Dungeon Master es ansagt. Lage, Deckung und Zustände rechnet die App.</p>
          {ch?.heroPoint && mode !== 'vorteil' && isActive && <button className="btn-ghost mt-1 w-full !min-h-[38px] text-xs text-gold-300" onClick={heroic} data-testid="hero-point"><Star size={14} /> Heldenmut einsetzen: Vorteil</button>}
        </div>
      )}

      {pending && (
        <div className="mt-3 rounded-xl border border-gold-500/60 bg-gold-500/10 p-3" data-testid="pending-damage">
          <div className="text-sm">{pending.targets.length > 1 ? `Trifft ${pending.targets.map((t) => `${cb.units.find((u) => u.id === t.id)?.name}${t.half ? ' (halb)' : ''}`).join(', ')}.` : pending.targets[0]?.half ? 'Rettungswurf geschafft – halber Schaden.' : pending.crit ? 'Kritischer Treffer – doppelte Schadenswürfel!' : 'Treffer!'}{pending.notes.length > 0 && <span className="text-gold-300"> {pending.notes.join(', ')}</span>}</div>
          {canSmite(c, pending) && <button className="btn-secondary mt-2 w-full !min-h-[40px] text-xs" onClick={smite} data-testid="smite"><Zap size={14} /> Göttliches Niederstrecken (Zauberplatz, +2W8)</button>}
          <button className="btn-primary mt-2 w-full !min-h-[46px]" onClick={doDamage} data-testid="roll-damage"><Dices size={16} /> Schaden würfeln: {pending.crit ? critExpression(pending.damage) : pending.damage}{pending.damageType ? ` ${pending.damageType}` : ''}{pending.targets.every((t) => t.half) ? ' (halbiert)' : ''}</button>
        </div>
      )}

      {!down && ch && stats && (
        <>
          <Section icon={<Swords size={13} />} title="Waffenangriff">
            {heroAttackOptions(ch).map((a) => attackButton(a.key, a, 'hero-attack'))}
          </Section>

          {ch.spells.length > 0 && (
            <Section icon={<Sparkles size={13} />} title={`Zauber${spellAttackBonus(ch) !== null ? ` (Angriff ${fmtMod(spellAttackBonus(ch)!)}, SG ${spellSaveDc(ch)})` : ''}`}>
              {[...ch.spells].filter((s) => s.level === 0 || s.prepared).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).map((s) => {
                const info = spellInfo(s);
                const noSlot = s.level > 0 && freeSlots(ch, s.level) === 0;
                const cost = spellCost(info);
                const why = info ? blockedBy(c, actor, cost) : 'keine Mechanik hinterlegt';
                const dmg = info?.damage ? (s.level === 0 ? cantripDamage(info.damage, ch.level) : info.kind === 'heilung' && info.addMod ? withMod(info.damage, spellMod(ch)) : info.damage) : '';
                const step = !info ? 'frei würfeln' : info.kind === 'angriff' ? 'Angriff würfeln' : info.kind === 'rettungswurf' ? `${ABILITY_LABELS[info.save!].short}-Rettungswurf` : info.kind === 'auto' ? 'Schaden würfeln' : info.kind === 'heilung' ? 'Heilung würfeln' : 'wirken';
                const offensive = info && (info.kind === 'angriff' || info.kind === 'rettungswurf' || info.kind === 'auto' || info.effect === 'schlaf' || info.effect === 'fluch');
                const hits = info?.area && target && isHostile(actor, target) ? areaTargets(c, actor, target, info) : [];
                const friends = hits.filter((u) => !isHostile(actor, u) && u.id !== actor.id);
                return (
                  <button key={s.id} disabled={noSlot || !info || stats.armorPenalty || !!pending || !!why} className="btn-secondary w-full !min-h-[44px] justify-between !px-3 text-left" title={info?.short} onClick={() => run(() => castSpell(actor.id, s.id, target?.id ?? null, mode))} data-testid="hero-spell">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{s.name} – {step}</span>
                      <span className="block text-[11px] leading-snug text-parchment-200/50">{info?.short}</span>
                      {noSlot && <span className="block text-[11px] text-blood-400">kein Zauberplatz frei</span>}
                      {offensive && !info.area && info.range && rangeHint(spellReach(info.range))}
                      {hits.length > 0 && <span className={cn('block text-[11px]', friends.length ? 'text-blood-400' : 'text-moss-400')}>trifft: {hits.map((u) => u.name).join(', ')}{friends.length ? ' – Vorsicht, Freunde im Weg!' : ''}</span>}
                    </span>
                    <span className="shrink-0 text-right text-xs text-parchment-200/70">{dmg || (s.level ? `Grad ${s.level}` : 'Trick')}<CostTag cost={cost} /></span>
                  </button>
                );
              })}
              {(ch.spells.some((s) => s.name === 'Schild') || ch.spells.some((s) => s.name === 'Höllischer Tadel')) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-parchment-200/70">
                  {ch.spells.some((s) => s.name === 'Schild') && <ReactToggle label="Schild automatisch, wenn er einen Treffer abwehrt" on={actor.autoShield !== false} set={(v) => setFlag(actor.id, 'autoShield', v)} />}
                  {ch.spells.some((s) => s.name === 'Höllischer Tadel') && <ReactToggle label="Höllischer Tadel automatisch nach einem Treffer" on={!!actor.autoRebuke} set={(v) => setFlag(actor.id, 'autoRebuke', v)} />}
                </div>
              )}
            </Section>
          )}

          {Object.keys(FEATURE_USES).some((n) => hasFeature(ch, n) && (FEATURE_USES[n].cost === 'aktion' || FEATURE_USES[n].cost === 'bonus' || n === 'Tatendrang')) && (
            <Section icon={<Zap size={13} />} title="Fähigkeiten">
              {Object.keys(FEATURE_USES).filter((n) => hasFeature(ch, n) && (FEATURE_USES[n].cost === 'aktion' || FEATURE_USES[n].cost === 'bonus' || n === 'Tatendrang')).map((n) => {
                const left = usesLeft(ch, n), fu = FEATURE_USES[n];
                const why = blockedBy(c, actor, fu.cost === 'aktion' ? 'aktion' : fu.cost === 'bonus' ? 'bonus' : 'frei');
                return <button key={n} disabled={left <= 0 || !!pending || !!why} className="btn-secondary w-full !min-h-[42px] justify-between !px-3 text-left" onClick={() => run(() => useFeature(actor.id, n, target?.id ?? null))} data-testid="hero-feature"><span className="min-w-0"><span className="block truncate font-medium">{n}</span><span className="block text-[11px] text-parchment-200/50">{fu.hint}</span></span><span className="shrink-0 text-right text-xs text-parchment-200/70">{fu.pool ? `${left} TP` : `${left}×`}<CostTag cost={fu.cost === 'bonus' ? 'bonus' : fu.cost === 'aktion' ? 'aktion' : 'frei'} /></span></button>;
              })}
            </Section>
          )}

          {potionsOf(ch, c).length > 0 && (
            <Section icon={<FlaskConical size={13} />} title="Tränke">
              {potionsOf(ch, c).map(({ item, heal, shared }) => (
                <div key={item.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{item.name} ×{item.quantity} <span className="text-xs text-parchment-200/50">({heal}{shared ? ', Gruppe' : ''})</span></span>
                  <button className="btn-secondary !min-h-[38px] !px-2.5 text-xs" disabled={!!pending || (!!blockedBy(c, actor, 'bonus') && !!blockedBy(c, actor, 'aktion'))} onClick={() => run(() => usePotion(actor.id, item.id))} data-testid="drink-potion">Trinken (Bonus)</button>
                  {target && !isHostile(actor, target) && <button className="btn-ghost !min-h-[38px] !px-2 text-xs" disabled={!!pending || !!blockedBy(c, actor, 'aktion')} onClick={() => run(() => usePotion(actor.id, item.id, target.id))}>{target.name} geben</button>}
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
            {enemyAttacks(actor).map((a, i) => attackButton(String(i), a, 'enemy-attack'))}
          </Section>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="btn-secondary !min-h-[42px] text-xs" disabled={!target || !!pending || !isActive} onClick={() => { const m = advanceToward(actor.id, target!.id); if (!m) toast('Kein Schritt möglich (schon daneben, keine Bewegung übrig oder Weg versperrt).', 'info'); }} data-testid="enemy-advance"><ArrowRightToLine size={15} /> Heranrücken</button>
            <button className="btn-primary !min-h-[42px] text-xs" disabled={!!pending || !isActive || !!actor.acted} onClick={() => { const t = autoEnemyTurn(actor.id); setLast({ ok: true, text: t.join(' ') || `${actor.name} handelt (siehe Protokoll).`, rolls: [] }); }} data-testid="enemy-auto"><Bot size={15} /> Ganzer Zug automatisch</button>
          </div>
          {(actor.traits?.length || actor.notes) && (
            <div className="mt-2 space-y-1 text-xs text-parchment-200/60">
              {actor.traits?.map((t) => <p key={t} className="flex gap-1.5"><Info size={13} className="mt-0.5 shrink-0" /><span><b>{TRAIT_INFO[t].label}:</b> {TRAIT_INFO[t].text}</span></p>)}
              {actor.notes && <p>{actor.notes}</p>}
            </div>
          )}
        </>
      )}

      {!down && (
        <div className="mt-3">
          <button className="label flex items-center gap-1" onClick={() => setMore(!more)} aria-expanded={more} data-testid="more-actions"><Wind size={13} /> Weitere Handlungen {more ? '▴' : '▾'}</button>
          {more && (
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(MANEUVERS) as (keyof typeof MANEUVERS)[]).map((m) => man(m, MANEUVERS[m].label, MANEUVERS[m].hint))}
              {ch && <button className="btn-ghost !min-h-[38px] !px-2.5 text-xs" onClick={() => setProbe(true)} data-testid="combat-probe"><Dices size={14} /> Etwas anderes versuchen</button>}
            </div>
          )}
          {ch && cb.dark && !c.light && <button className="btn-secondary mt-2 w-full !min-h-[42px] text-sm" onClick={() => run(() => maneuver(actor.id, 'fackel'))} data-testid="man-fackel"><Flame size={15} /> Fackel entzünden (noch {lightLeft})</button>}
        </div>
      )}

      {last && (
        <div className={cn('mt-3 rounded-xl border px-3 py-2 text-sm', last.hit === false ? 'border-parchment-200/20 bg-ink-950/50' : last.crit ? 'border-moss-400/60 bg-moss-500/10' : 'border-gold-600/40 bg-gold-500/10')} data-testid="action-result">{last.text}</div>
      )}
      {probe && <ProbeAssistant onClose={() => setProbe(false)} ch={ch} roller={actor.name} />}
    </div>
  );
}

const setFlag = (id: string, k: 'autoShield' | 'autoRebuke', v: boolean) => useStore.getState().update((d) => { const u = d.combat?.units.find((x) => x.id === id); if (u) u[k] = v; });

function ReactToggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={on} onChange={(e) => set(e.target.checked)} /> {label}</label>;
}

function CostTag({ cost }: { cost: string }) {
  if (cost === 'aktion' || cost === 'frei') return null;
  return <span className="block text-[10px] uppercase tracking-wide text-arcane-400">{cost === 'bonus' ? 'Bonusaktion' : 'Reaktion'}</span>;
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <div className="label flex items-center gap-1">{icon} {title}</div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}
