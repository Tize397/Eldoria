// Proben-Assistent: „Was willst du tun?“ → passende Fertigkeit, Bonus und Würfel bestimmt die App.
// Einsteiger müssen nicht wissen, welche Fertigkeit oder welches Attribut gilt.
import { useState } from 'react';
import { Dices } from 'lucide-react';
import { ABILITIES, type Ability, type Character, type RollMode, type SkillId } from '../core/types';
import { ABILITY_LABELS, abilityMod, fmtMod, savingThrowBonus, skillBonus, SKILLS } from '../core/rules';
import { useCampaign } from '../state/store';
import { Modal, cn } from './components';
import { useRoller } from './RollOverlay';

export type ProbeTarget = { kind: 'skill'; id: SkillId } | { kind: 'save'; ab: Ability } | { kind: 'ability'; ab: Ability };

export interface Intent { label: string; hint: string; target: ProbeTarget; group: string }

const sk = (id: SkillId): ProbeTarget => ({ kind: 'skill', id });
const sv = (ab: Ability): ProbeTarget => ({ kind: 'save', ab });

export const INTENTS: Intent[] = [
  { group: 'Körper', label: 'Klettern, springen, schwimmen', hint: 'Athletik (STÄ)', target: sk('athletik') },
  { group: 'Körper', label: 'Etwas aufbrechen, schieben, festhalten', hint: 'Athletik (STÄ)', target: sk('athletik') },
  { group: 'Körper', label: 'Balancieren, ausweichen, sich befreien', hint: 'Akrobatik (GES)', target: sk('akrobatik') },
  { group: 'Körper', label: 'Schleichen, sich verstecken', hint: 'Heimlichkeit (GES)', target: sk('heimlichkeit') },
  { group: 'Körper', label: 'Schloss knacken, Taschendiebstahl, Falle entschärfen', hint: 'Fingerfertigkeit (GES)', target: sk('fingerfertigkeit') },
  { group: 'Wahrnehmen', label: 'Etwas bemerken, lauschen, Ausschau halten', hint: 'Wahrnehmung (WEI)', target: sk('wahrnehmung') },
  { group: 'Wahrnehmen', label: 'Gezielt durchsuchen, Hinweise auswerten', hint: 'Nachforschungen (INT)', target: sk('nachforschungen') },
  { group: 'Wahrnehmen', label: 'Spuren lesen, Weg finden, jagen', hint: 'Überlebenskunst (WEI)', target: sk('ueberlebenskunst') },
  { group: 'Wahrnehmen', label: 'Erkennen, ob jemand lügt', hint: 'Motiv erkennen (WEI)', target: sk('motiv_erkennen') },
  { group: 'Gespräch', label: 'Jemanden überzeugen, verhandeln', hint: 'Überzeugen (CHA)', target: sk('ueberzeugen') },
  { group: 'Gespräch', label: 'Lügen, bluffen, verkleiden', hint: 'Täuschen (CHA)', target: sk('taeuschen') },
  { group: 'Gespräch', label: 'Drohen, einschüchtern', hint: 'Einschüchtern (CHA)', target: sk('einschuechtern') },
  { group: 'Gespräch', label: 'Vorführen, singen, ablenken', hint: 'Auftreten (CHA)', target: sk('auftreten') },
  { group: 'Wissen', label: 'Magie, Runen oder Zauber erkennen', hint: 'Arkane Kunde (INT)', target: sk('arkane_kunde') },
  { group: 'Wissen', label: 'Sich an Geschichte, Sagen, Wappen erinnern', hint: 'Geschichte (INT)', target: sk('geschichte') },
  { group: 'Wissen', label: 'Pflanzen, Tiere, Wetter kennen', hint: 'Naturkunde (INT)', target: sk('naturkunde') },
  { group: 'Wissen', label: 'Götter, Rituale, Untote kennen', hint: 'Religion (INT)', target: sk('religion') },
  { group: 'Wissen', label: 'Wunden versorgen, Sterbenden helfen', hint: 'Heilkunde (WEI)', target: sk('heilkunde') },
  { group: 'Wissen', label: 'Ein Tier beruhigen oder lenken', hint: 'Mit Tieren umgehen (WEI)', target: sk('mit_tieren_umgehen') },
  { group: 'Widerstehen', label: 'Einer Falle oder Explosion ausweichen', hint: 'GES-Rettungswurf', target: sv('dex') },
  { group: 'Widerstehen', label: 'Gift, Krankheit, Erschöpfung überstehen', hint: 'KON-Rettungswurf', target: sv('con') },
  { group: 'Widerstehen', label: 'Bezauberung, Angst, Täuschung abwehren', hint: 'WEI-Rettungswurf', target: sv('wis') },
  { group: 'Widerstehen', label: 'Umgestoßen oder weggedrückt werden', hint: 'STÄ-Rettungswurf', target: sv('str') },
];

export function probeBonus(ch: Character | undefined, t: ProbeTarget): number {
  if (!ch) return 0;
  if (t.kind === 'skill') return skillBonus(ch, t.id);
  if (t.kind === 'save') return savingThrowBonus(ch, t.ab);
  return abilityMod(ch.abilities[t.ab]);
}

export function probeLabel(t: ProbeTarget): string {
  if (t.kind === 'skill') { const s = SKILLS.find((x) => x.id === t.id)!; return `${s.label} (${ABILITY_LABELS[s.ability].short})`; }
  if (t.kind === 'save') return `${ABILITY_LABELS[t.ab].short}-Rettungswurf`;
  return `${ABILITY_LABELS[t.ab].long}-Probe`;
}

/** Dialog: Absicht wählen → Probe würfeln. `ch` vorgeben (Kampf) oder Held auswählen lassen. */
export function ProbeAssistant({ onClose, ch: fixed, roller: rollerName }: { onClose: () => void; ch?: Character; roller?: string }) {
  const c = useCampaign();
  const roll = useRoller();
  const [charId, setCharId] = useState(fixed?.id ?? c.characters[0]?.id ?? '');
  const ch = fixed ?? c.characters.find((x) => x.id === charId);
  const [target, setTarget] = useState<ProbeTarget | null>(null);
  const [mode, setMode] = useState<RollMode>('normal');
  const [dc, setDc] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const groups = [...new Set(INTENTS.map((i) => i.group))];
  const bonus = target ? probeBonus(ch, target) : 0;
  const doRoll = () => {
    if (!target) return;
    const n = parseInt(dc, 10);
    const r = roll(`W20${bonus ? fmtMod(bonus) : ''}`, { label: probeLabel(target), roller: ch?.name ?? rollerName, mode, dc: Number.isFinite(n) ? n : undefined });
    if (r) setResult(r.success === undefined ? `Ergebnis ${r.total}. Der Dungeon Master sagt dir, ob es reicht.` : r.success ? `Ergebnis ${r.total} – geschafft (SG ${r.dc}).` : `Ergebnis ${r.total} – nicht geschafft (SG ${r.dc}).`);
  };
  return (
    <Modal open onClose={onClose} title="Was willst du tun?" wide footer={<><button className="btn-ghost" onClick={onClose}>Schließen</button><button className="btn-primary" disabled={!target} onClick={doRoll} data-testid="probe-roll"><Dices size={16} /> {target ? `${probeLabel(target)} würfeln (W20${bonus ? fmtMod(bonus) : ''})` : 'Erst auswählen'}</button></>}>
      {!fixed && c.characters.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">{c.characters.map((x) => <button key={x.id} className={cn('btn-secondary !min-h-[38px]', charId === x.id && '!border-gold-400 text-gold-300')} onClick={() => setCharId(x.id)}>{x.name}</button>)}</div>
      )}
      <div className="space-y-3" data-testid="probe-intents">
        {groups.map((g) => (
          <div key={g}>
            <div className="label">{g}</div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {INTENTS.filter((i) => i.group === g).map((i) => {
                const on = target && JSON.stringify(target) === JSON.stringify(i.target);
                return (
                  <button key={i.label} className={cn('rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-gold-400 bg-gold-500/15' : 'border-gold-700/20 hover:border-gold-600/50')} onClick={() => { setTarget(i.target); setResult(null); }}>
                    <div className="font-medium">{i.label}</div>
                    <div className="text-xs text-parchment-200/60">{i.hint}{ch ? ` · ${fmtMod(probeBonus(ch, i.target))}` : ''}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div>
          <div className="label">Etwas anderes – reine Attributsprobe</div>
          <div className="flex flex-wrap gap-1.5">{ABILITIES.map((a) => <button key={a} className={cn('chip', target?.kind === 'ability' && target.ab === a ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/25 text-parchment-200/70')} onClick={() => { setTarget({ kind: 'ability', ab: a }); setResult(null); }}>{ABILITY_LABELS[a].long}{ch ? ` ${fmtMod(abilityMod(ch.abilities[a]))}` : ''}</button>)}</div>
        </div>
        <div className="flex flex-wrap items-end gap-3 border-t border-gold-700/20 pt-3">
          <label className="text-sm">
            <span className="label">Schwierigkeit (SG), falls genannt</span>
            <input className="input !w-28" inputMode="numeric" placeholder="unbekannt" value={dc} onChange={(e) => setDc(e.target.value.replace(/\D/g, ''))} data-testid="probe-dc" />
          </label>
          <div className="flex gap-1" role="group" aria-label="Würfelmodus">
            {(['normal', 'vorteil', 'nachteil'] as RollMode[]).map((m) => <button key={m} className={cn('chip', mode === m ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/25 text-parchment-200/60')} onClick={() => setMode(m)} aria-pressed={mode === m}>{m === 'normal' ? 'Normal' : m === 'vorteil' ? 'Vorteil' : 'Nachteil'}</button>)}
          </div>
        </div>
        {result && <p className="rounded-xl border border-gold-600/40 bg-gold-500/10 px-3 py-2 text-sm" data-testid="probe-result">{result}</p>}
        <p className="text-xs text-parchment-200/50">Ohne SG gibt es keinen automatischen Erfolg – der Dungeon Master entscheidet anhand des Ergebnisses.</p>
      </div>
    </Modal>
  );
}
