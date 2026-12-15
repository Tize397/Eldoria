import { useState } from 'react';
import { Heart, Minus, Plus, Shield, Zap, Footprints, Trash2 } from 'lucide-react';
import type { Character } from '../core/types';
import { fmtMod, initiative, hpState, deathState, DEATH_LABELS, applyDeathSave } from '../core/rules';
import { changeHp, deleteCharacter, updateChar } from '../state/actions';
import { useRoller } from './RollOverlay';
import { useToast } from '../state/store';
import { Badge, HpBar, HpWarning, Modal, cn } from './components';
import { CharacterFigure } from './figure';
import { effectiveStats } from '../core/equipment';

/** Lebenspunkte-Steuerung: ±1 sowie Schaden/Heilung mit frei wählbarem Betrag. */
export function HpControl({ ch, compact }: { ch: Character; compact?: boolean }) {
  const [amount, setAmount] = useState('');
  const n = parseInt(amount, 10);
  const valid = Number.isFinite(n) && n > 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-parchment-200/60"><Heart size={13} className="text-blood-400" /> Lebenspunkte</span>
        <span className="font-display text-lg tabular-nums text-parchment-50" data-testid={`hp-${ch.name}`}>
          {ch.hp}<span className="text-sm text-parchment-200/50"> / {ch.maxHp}</span>
          {ch.tempHp > 0 && <span className="ml-1 text-sm text-arcane-400">+{ch.tempHp}</span>}
        </span>
      </div>
      <HpBar hp={ch.hp} maxHp={ch.maxHp} tempHp={ch.tempHp} />
      <HpWarning hp={ch.hp} maxHp={ch.maxHp} />
      {ch.hp === 0 && <DeathSaveBlock ch={ch} />}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className="btn-icon" onClick={() => changeHp(ch.id, -1)} aria-label={`${ch.name}: 1 Lebenspunkt abziehen`} disabled={deathState(ch) === 'tot' || deathState(ch) === 'stabil'}>
          <Minus size={18} />
        </button>
        <button className="btn-icon" onClick={() => changeHp(ch.id, 1)} aria-label={`${ch.name}: 1 Lebenspunkt hinzufügen`} disabled={ch.hp >= ch.maxHp}>
          <Plus size={18} />
        </button>
        {!compact && (
          <>
            <input className="input !w-20 text-center" inputMode="numeric" placeholder="Wert" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} aria-label={`${ch.name}: Betrag für Schaden oder Heilung`} />
            <button className="btn-danger !px-3" disabled={!valid} onClick={() => { changeHp(ch.id, -n); setAmount(''); }}>Schaden</button>
            <button className="btn-secondary !px-3 text-moss-400" disabled={!valid} onClick={() => { changeHp(ch.id, n); setAmount(''); }}>Heilen</button>
          </>
        )}
      </div>
    </div>
  );
}

export function StatPill({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-gold-700/25 bg-ink-950/50 px-2 py-2">
      <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-parchment-200/55">{icon}{label}</span>
      <span className="font-display text-lg text-parchment-50 tabular-nums">{value}</span>
    </div>
  );
}

export function CharacterSummaryCard({ ch, showHpControls = true, deletable = true }: { ch: Character; showHpControls?: boolean; deletable?: boolean }) {
  const st = hpState(ch.hp, ch.maxHp);
  const stats = effectiveStats(ch);
  return (
    <div className={cn('card relative flex gap-3 p-4 transition', (st === 'kritisch' || st === 'bewusstlos') && 'border-blood-500/60 shadow-[0_0_0_1px_rgba(194,65,47,0.4),0_8px_30px_rgba(194,65,47,0.15)]')} data-testid="character-card">
      <a href={`#/held/${ch.id}`} className="-my-1 flex w-[92px] shrink-0 items-end justify-center rounded-xl bg-gradient-to-b from-ink-800/0 via-ink-800/60 to-ink-950 sm:w-[112px]" title={`${ch.name} – Charakterbogen öffnen`}>
        <CharacterFigure ch={ch} className="h-[200px] w-auto sm:h-[230px]" />
      </a>
      <div className="min-w-0 flex-1">
        <a href={`#/held/${ch.id}`} className="block">
          <div className="truncate font-display text-lg text-gold-300">{ch.name}</div>
          <div className="truncate text-sm text-parchment-200/70">{ch.race} {ch.className} · Stufe {ch.level}</div>
          {ch.player && <div className="truncate text-xs text-parchment-200/45">Spieler: {ch.player}</div>}
        </a>
        {deletable && <DeleteHeroButton ch={ch} />}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <StatPill icon={<Shield size={11} />} label="RK" value={stats.ac} />
          <StatPill icon={<Zap size={11} />} label="Init." value={fmtMod(initiative(ch))} />
          <StatPill icon={<Footprints size={11} />} label="Bewegung" value={`${stats.speed.toLocaleString('de-DE')} m`} />
        </div>
        <div className="mt-4">{showHpControls ? <HpControl ch={ch} /> : <HpBar hp={ch.hp} maxHp={ch.maxHp} tempHp={ch.tempHp} />}</div>
        {ch.conditions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {ch.conditions.map((c) => <Badge key={c} tone="red">{c}</Badge>)}
          </div>
        )}
      </div>
    </div>
  );
}

/** Papierkorb mit Bestätigungsdialog. */
export function DeleteHeroButton({ ch, className }: { ch: Character; className?: string }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <>
      <button type="button" className={className ?? 'btn-ghost absolute right-2 top-2 !min-h-[34px] !px-2 text-parchment-200/40 hover:text-blood-400'} onClick={() => setOpen(true)} aria-label={`${ch.name} löschen`} title={`${ch.name} löschen`} data-testid="delete-hero">
        <Trash2 size={15} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Held löschen?" footer={<><button className="btn-ghost" onClick={() => setOpen(false)}>Abbrechen</button><button className="btn-danger" data-testid="delete-hero-confirm" onClick={() => { deleteCharacter(ch.id); setOpen(false); toast(`${ch.name} wurde gelöscht.`, 'info'); }}><Trash2 size={15} /> Endgültig löschen</button></>}>
        <p className="text-sm">Soll <b>{ch.name}</b> ({ch.race} {ch.className}, Stufe {ch.level}) mit Inventar und Ausrüstung gelöscht werden?</p>
        <p className="mt-2 text-xs text-parchment-200/60">Falls ihr es euch anders überlegt: Unter „Spielstand & Claude → Speicherpunkte“ liegen automatische Sicherungen.</p>
      </Modal>
    </>
  );
}

export function DeathBoxes({ s, f }: { s: number; f: number }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs" data-testid="death-boxes">
      <span className="flex items-center gap-1">Erfolge {[0, 1, 2].map((i) => <span key={i} className={cn('h-3.5 w-3.5 rounded-full border-2', i < s ? 'border-moss-400 bg-moss-400' : 'border-moss-500/50')} />)}</span>
      <span className="flex items-center gap-1">Fehlschläge {[0, 1, 2].map((i) => <span key={i} className={cn('h-3.5 w-3.5 rounded-full border-2', i < f ? 'border-blood-400 bg-blood-400' : 'border-blood-500/50')} />)}</span>
    </div>
  );
}

/** Rettungswürfe gegen den Tod bei 0 TP – auch außerhalb des Kampfs würfelbar. */
function DeathSaveBlock({ ch }: { ch: Character }) {
  const roller = useRoller();
  const toast = useToast();
  const st = deathState(ch);
  return (
    <div className="mt-2 rounded-xl border border-blood-500/40 bg-blood-600/10 px-3 py-2">
      {st !== 'sterbend' && <div className="text-xs text-blood-400">{DEATH_LABELS[st]}</div>}
      <DeathBoxes s={ch.deathSaves.successes} f={ch.deathSaves.failures} />
      {st === 'sterbend' && (
        <button className="btn-secondary mt-2 !min-h-[38px] text-xs" onClick={() => {
          const r = roller('W20', { label: 'Rettungswurf gegen den Tod', roller: ch.name, dc: 10 });
          if (!r) return;
          let txt = '';
          updateChar(ch.id, (d) => { txt = applyDeathSave(d, r.natural ?? r.total); });
          toast(`${ch.name}: ${txt}`, 'info');
        }} data-testid="death-save-dash">Rettungswurf gegen den Tod würfeln</button>
      )}
    </div>
  );
}
