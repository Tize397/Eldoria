// Stufenaufstieg als Dialog: zeigt vorher, was der Held gewinnt, und fragt nur, was wirklich zu entscheiden ist.
import { useState } from 'react';
import { ArrowUpCircle, Sparkles } from 'lucide-react';
import { ABILITIES, type Ability, type Character } from '../core/types';
import { ABILITY_LABELS, fmtMod, abilityMod, proficiencyBonus } from '../core/rules';
import { applyLevelUp, ASI_LEVELS, hpGain, learnable, LEVEL_FEATURES, slotsFor } from '../core/progression';
import { SPELL_INFO } from '../core/spells';
import { updateChar } from '../state/actions';
import { Modal, cn } from './components';
import { sfx } from './sound';

export function LevelUpDialog({ ch, onClose }: { ch: Character; onClose: () => void }) {
  const [next] = useState(ch.level + 1);
  const asi = ASI_LEVELS.includes(next);
  const spells = learnable(ch, next);
  const [abil, setAbil] = useState<Partial<Record<Ability, number>>>({});
  const [spell, setSpell] = useState('');
  const [done, setDone] = useState<string[] | null>(null);
  const spent = Object.values(abil).reduce((s, n) => s + (n ?? 0), 0);
  const slots = slotsFor(ch.className, next), old = ch.spellSlots;
  const feats = LEVEL_FEATURES[ch.className]?.[next] ?? [];
  const go = () => {
    let out: string[] = [];
    updateChar(ch.id, (d) => { out = applyLevelUp(d, { abilities: asi ? abil : undefined, spell: spell || undefined }); });
    sfx('aufstieg');
    setDone(out);
  };
  if (done) return (
    <Modal open onClose={onClose} title={`${ch.name} ist jetzt Stufe ${next}`} footer={<button className="btn-primary" onClick={onClose} data-testid="levelup-close">Weiter</button>}>
      <ul className="space-y-1.5" data-testid="levelup-result">{done.map((x) => <li key={x} className="flex gap-2"><Sparkles size={16} className="mt-1 shrink-0 text-gold-400" /> {x}</li>)}</ul>
    </Modal>
  );
  return (
    <Modal open onClose={onClose} title={`Aufstieg auf Stufe ${next}`} wide footer={<><button className="btn-ghost" onClick={onClose}>Später</button><button className="btn-primary" disabled={(asi && spent < 2) || (spells.length > 0 && !spell)} onClick={go} data-testid="levelup-go"><ArrowUpCircle size={16} /> Aufsteigen</button></>}>
      <div className="space-y-4 text-sm">
        <ul className="space-y-1">
          <li>+{hpGain(ch)} Trefferpunkte (W{ch.hitDie}, Durchschnitt plus Konstitution)</li>
          {proficiencyBonus(next) > proficiencyBonus(ch.level) && <li>Übungsbonus steigt auf +{proficiencyBonus(next)}</li>}
          {slots.filter((s) => s.max > (old.find((o) => o.level === s.level)?.max ?? 0)).map((s) => <li key={s.level}>Zauberplätze Grad {s.level}: {s.max}</li>)}
        </ul>
        {feats.map(([n, d]) => <div key={n} className="rounded-xl border border-gold-500/40 bg-gold-500/10 p-3"><div className="font-medium text-gold-300">{n}</div><div className="text-parchment-200/75">{d}</div></div>)}
        {!feats.length && next > 5 && <p className="text-parchment-200/60">Neue Klassenfähigkeiten ab Stufe 6 legt ihr mit dem Dungeon Master fest.</p>}
        {asi && (
          <div>
            <div className="label">Zwei Attributspunkte verteilen (noch {2 - spent})</div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{ABILITIES.map((a) => { const n = abil[a] ?? 0; return <button key={a} className={cn('rounded-xl border p-2 text-center', n ? 'border-gold-400 bg-gold-500/15' : 'border-gold-700/25')} onClick={() => setAbil({ ...abil, [a]: n && (spent >= 2 || n >= 2) ? 0 : spent < 2 && ch.abilities[a] + n < 20 ? n + 1 : n })}><div className="text-xs text-parchment-200/60">{ABILITY_LABELS[a].short}</div><div className="font-display text-lg">{ch.abilities[a] + n}</div><div className="text-[11px] text-parchment-200/50">{fmtMod(abilityMod(ch.abilities[a] + n))}</div></button>; })}</div>
          </div>
        )}
        {spells.length > 0 && (
          <div>
            <div className="label">Neuen Zauber wählen</div>
            <div className="grid gap-1.5 sm:grid-cols-2">{spells.map(([n, l]) => <button key={n} className={cn('rounded-xl border px-3 py-2 text-left', spell === n ? 'border-gold-400 bg-gold-500/15' : 'border-gold-700/25')} onClick={() => setSpell(n)} data-testid="levelup-spell"><div className="font-medium">{n} <span className="text-xs text-parchment-200/50">Grad {l}</span></div><div className="text-xs text-parchment-200/60">{SPELL_INFO[n]?.short}</div></button>)}</div>
          </div>
        )}
      </div>
    </Modal>
  );
}
