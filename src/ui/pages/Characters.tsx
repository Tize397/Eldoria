import { useMemo, useState } from 'react';
import { UserPlus, Trash2, Plus, Dices, ArrowLeft, Sparkles, Star, ChevronRight, Check, Shirt, Backpack, Info, Lock } from 'lucide-react';
import type { Ability, Character, SkillId, Feature, Attack, Spell } from '../../core/types';
import { ABILITIES } from '../../core/types';
import { ABILITY_LABELS, SKILLS, CONDITIONS, abilityMod, fmtMod, proficiencyBonus, skillBonus, savingThrowBonus, initiative, passivePerception, attackBonus, spellSaveDc, spellAttackBonus, spellMod, levelForXp, nextLevelXp } from '../../core/rules';
import { CLASSES, RACES, STANDARD_ARRAY, buildCharacter, suggestedAbilities, BONUS_POINTS, BONUS_MAX_PER_ABILITY, START_ABILITY_CAP, raceBonus, bonusRoom } from '../../core/srd';
import { useCampaign, useUpdate, useToast, useDm } from '../../state/store';
import { deleteCharacter, updateChar } from '../../state/actions';
import { uid } from '../../core/id';
import { Badge, Card, ConfirmButton, EmptyState, Field, Modal, NumberInput, PageHeader, Tabs, TextInput, cn } from '../components';
import { CharacterFigure, AppearanceEditor, HeroPortrait } from '../figure';
import { LevelUpDialog } from '../levelup';
import { RestDialog } from '../world';
import { effectiveStats, formatAcParts, fmtDamage, defaultAppearance, SLOT_LABELS, gearOf } from '../../core/equipment';
import { ItemBadges, gearSummary } from '../items';
import { unequip, setCondition } from '../../state/actions';
import type { ItemCondition } from '../../core/types';
import { CharacterSummaryCard, HpControl, StatPill } from '../shared';
import { InventoryPanel } from '../items';
import { useRoller } from '../RollOverlay';
import { spellInfo, KIND_LABELS } from '../../core/spells';
import { cantripDamage, withMod } from '../../core/combatActions';
import { navigate } from '../router';

export function CharactersPage() {
  const c = useCampaign();
  const [wizard, setWizard] = useState(false);
  return (
    <div>
      <PageHeader title="Helden" subtitle="Eure Spielercharaktere. Tippe auf einen Helden, um den vollständigen Charakterbogen zu öffnen." actions={<button className="btn-primary" onClick={() => setWizard(true)} data-testid="new-character"><UserPlus size={18} /> Neuer Held</button>} />
      {c.characters.length === 0 ? (
        <EmptyState icon={<UserPlus size={32} />} title="Noch keine Helden" text="Erstellt eure zwei Charaktere. Der Assistent schlägt passende Werte für Einsteiger vor." action={<button className="btn-primary" onClick={() => setWizard(true)}>Ersten Helden erstellen</button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {c.characters.map((ch) => (
            <div key={ch.id} className="relative">
              <CharacterSummaryCard ch={ch} />
              <a href={`#/held/${ch.id}`} className="btn-secondary mt-2 w-full">Charakterbogen öffnen <ChevronRight size={16} /></a>
            </div>
          ))}
        </div>
      )}
      {wizard && <CreateWizard onClose={() => setWizard(false)} />}
    </div>
  );
}

function CreateWizard({ onClose }: { onClose: () => void }) {
  const update = useUpdate();
  const toast = useToast();
  const [stepIdx, setStep] = useState(0);
  const [name, setName] = useState('');
  const [player, setPlayer] = useState('');
  const [race, setRace] = useState(RACES[0].name);
  const [cls, setCls] = useState(CLASSES[0].name);
  const clsPreset = CLASSES.find((x) => x.name === cls)!;
  const racePreset = RACES.find((x) => x.name === race)!;
  const zero = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 } as Record<Ability, number>;
  const [bonus, setBonus] = useState<Record<Ability, number>>(zero);
  const base = useMemo(() => suggestedAbilities(CLASSES.find((x) => x.name === cls)!), [cls]);
  const spent = ABILITIES.reduce((sum, a) => sum + bonus[a], 0);
  const withBonus = useMemo(() => { const r = { ...base }; ABILITIES.forEach((a) => (r[a] += bonus[a])); return r; }, [base, bonus]);
  const [skills, setSkills] = useState<SkillId[]>([]);
  const [background, setBackground] = useState('');
  const [backstory, setBackstory] = useState('');
  const [soul, setSoul] = useState({ goal: '', flaw: '', bond: '' });
  const others = useCampaign().characters;
  const [appearance, setAppearance] = useState(() => defaultAppearance(RACES[0].name));
  const steps = ['Name & Volk', 'Klasse', 'Attribute', 'Fertigkeiten', 'Aussehen', 'Geschichte'];

  const chooseClass = (n: string) => {
    setCls(n);
    setBonus(zero);
    setSkills([]);
  };
  const preview = useMemo(() => buildCharacter({ name, player, race, className: cls, base: withBonus, skills, background, backstory, appearance, ...soul }), [name, player, race, cls, withBonus, skills, background, backstory, appearance, soul]);
  const previewStats = effectiveStats(preview);
  const canNext = stepIdx === 0 ? name.trim().length > 0 : stepIdx === 3 ? skills.length === clsPreset.skillCount : true;

  const finish = () => {
    update((c) => {
      c.characters.push(preview);
    });
    toast(`${preview.name} ist bereit für das Abenteuer!`, 'success');
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={`Neuer Held – ${steps[stepIdx]}`} wide footer={
      <>
        <span className="mr-auto self-center text-xs text-parchment-200/50">Schritt {stepIdx + 1} von {steps.length}</span>
        {stepIdx > 0 && <button className="btn-ghost" onClick={() => setStep(stepIdx - 1)}>Zurück</button>}
        {stepIdx < steps.length - 1 ? <button className="btn-primary" disabled={!canNext} onClick={() => setStep(stepIdx + 1)} data-testid="wizard-next">Weiter</button> : <button className="btn-primary" onClick={finish} data-testid="wizard-finish"><Check size={16} /> Held erstellen</button>}
      </>
    }>
      <div className="mb-4 flex gap-1">{steps.map((s, i) => <div key={s} className={cn('h-1 flex-1 rounded-full', i <= stepIdx ? 'bg-gold-500' : 'bg-ink-600')} />)}</div>
      {stepIdx === 0 && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name des Helden"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Kael Sturmwind" data-testid="wizard-name" /></Field>
            <Field label="Gespielt von"><input className="input" value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="Dein Name" data-testid="wizard-player" /></Field>
          </div>
          <Field group label="Volk">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {RACES.map((r) => (
                <button key={r.name} type="button" onClick={() => { setRace(r.name); setAppearance(defaultAppearance(r.name)); }} className={cn('rounded-xl border p-2.5 text-left text-sm transition', race === r.name ? 'border-gold-400 bg-gold-500/10' : 'border-gold-700/25 hover:border-gold-600/50')}>
                  <div className="font-medium text-parchment-50">{r.name}</div>
                  <div className="text-xs text-parchment-200/55">{Object.entries(r.bonuses).map(([a, v]) => `${ABILITY_LABELS[a as Ability].short} +${v}`).join(', ')}</div>
                </button>
              ))}
            </div>
          </Field>
          <p className="text-xs text-parchment-200/55">Volksmerkmale: {racePreset.traits.map((t) => t[0]).join(', ')} · Bewegung {racePreset.speed.toLocaleString('de-DE')} m</p>
        </div>
      )}
      {stepIdx === 1 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CLASSES.map((k) => (
            <button key={k.name} type="button" onClick={() => chooseClass(k.name)} className={cn('rounded-xl border p-3 text-left transition', cls === k.name ? 'border-gold-400 bg-gold-500/10' : 'border-gold-700/25 hover:border-gold-600/50')} data-testid={`class-${k.name}`}>
              <div className="flex items-center justify-between"><span className="font-medium text-parchment-50">{k.name}</span><span className="text-xs text-parchment-200/50">W{k.hitDie}{k.spellcasting ? ' · Zauber' : ''}</span></div>
              <div className="text-xs text-parchment-200/60">{k.description}</div>
            </button>
          ))}
        </div>
      )}
      {stepIdx === 2 && (
        <div>
          <p className="mb-2 text-sm text-parchment-200/70">Die <b>Grundwerte</b> passen automatisch zu {race} und {cls}: Die Standardwerte {STANDARD_ARRAY.join(', ')} liegen auf den wichtigsten Attributen der Klasse, dazu kommt der Volksbonus.</p>
          <div className={cn('mb-3 flex items-center justify-between rounded-xl border px-3 py-2 text-sm', spent === BONUS_POINTS ? 'border-moss-500/40 bg-moss-500/10 text-moss-400' : 'border-gold-500/50 bg-gold-500/10 text-gold-300')} data-testid="bonus-left">
            <span>Bonuspunkte: noch <b>{BONUS_POINTS - spent}</b> von {BONUS_POINTS}</span>
            <span className="text-xs opacity-80">max. +{BONUS_MAX_PER_ABILITY} pro Attribut · Höchstwert {START_ABILITY_CAP}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {ABILITIES.map((a) => {
              const final = preview.abilities[a];
              const rb = raceBonus(race, a);
              const canAdd = bonusRoom(base[a], race, a, bonus[a], spent);
              return (
                <div key={a} className={cn('rounded-xl border p-3', clsPreset.primary.includes(a) ? 'border-gold-500/50' : 'border-gold-700/25')} data-testid={`ability-${a}`}>
                  <div className="mb-1 flex items-center justify-between text-xs uppercase tracking-wider text-parchment-200/60"><span>{ABILITY_LABELS[a].long}</span>{clsPreset.primary.includes(a) && <Star size={12} className="text-gold-400" />}</div>
                  <div className="text-xs text-parchment-200/55">Grund {base[a]}{rb ? ` + Volk ${rb}` : ''}{bonus[a] ? ` + Bonus ${bonus[a]}` : ''}</div>
                  <div className="my-1 flex items-center justify-center gap-2">
                    <button type="button" className="btn-icon !h-9 !w-9" disabled={bonus[a] === 0} onClick={() => setBonus({ ...bonus, [a]: bonus[a] - 1 })} aria-label={`${ABILITY_LABELS[a].long} Bonus verringern`}>−</button>
                    <span className="w-10 text-center font-display text-2xl text-gold-300" data-testid={`final-${a}`}>{final}</span>
                    <button type="button" className="btn-icon !h-9 !w-9" disabled={!canAdd} onClick={() => setBonus({ ...bonus, [a]: bonus[a] + 1 })} aria-label={`${ABILITY_LABELS[a].long} Bonus erhöhen`}>+</button>
                  </div>
                  <div className="text-center text-sm">Modifikator <b className="text-gold-300">{fmtMod(abilityMod(final))}</b></div>
                </div>
              );
            })}
          </div>
          {spent < BONUS_POINTS && <p className="mt-2 text-xs text-gold-400">Tipp: Verteile alle Bonuspunkte – am besten auf die mit ★ markierten Attribute deiner Klasse.</p>}
          <div className="mt-4 grid grid-cols-3 gap-2"><StatPill icon={null} label="TP" value={preview.maxHp} /><StatPill icon={null} label="RK" value={previewStats.ac} /><StatPill icon={null} label="Initiative" value={fmtMod(initiative(preview))} /></div>
          <p className="mt-2 text-xs text-parchment-200/50">RK = {formatAcParts(previewStats.acParts)}</p>
        </div>
      )}
      {stepIdx === 3 && (
        <div>
          <p className="mb-3 text-sm text-parchment-200/70">Wähle <b>{clsPreset.skillCount}</b> Fertigkeiten, in denen {name || 'dein Held'} geübt ist ({skills.length}/{clsPreset.skillCount}).</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {clsPreset.skillChoices.map((s) => {
              const def = SKILLS.find((x) => x.id === s)!;
              const on = skills.includes(s);
              return (
                <button key={s} type="button" onClick={() => setSkills(on ? skills.filter((x) => x !== s) : skills.length < clsPreset.skillCount ? [...skills, s] : skills)} className={cn('flex min-h-[44px] items-center justify-between rounded-xl border px-3 text-sm', on ? 'border-gold-400 bg-gold-500/10 text-gold-300' : 'border-gold-700/25')} data-testid={`skill-${s}`}>
                  <span>{def.label} <span className="text-xs text-parchment-200/50">({ABILITY_LABELS[def.ability].short})</span></span>
                  {on && <Check size={16} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {stepIdx === 4 && (
        <div className="grid gap-4 sm:grid-cols-[180px_1fr] [&>*]:min-w-0">
          <div className="flex flex-col items-center rounded-2xl bg-gradient-to-b from-ink-800 to-ink-950 p-2">
            <CharacterFigure ch={preview} className="h-[260px] w-auto max-w-full sm:h-[300px]" />
            <div className="mt-1 text-center text-xs text-parchment-200/55">mit Startausrüstung</div>
          </div>
          <AppearanceEditor value={appearance} onChange={setAppearance} />
        </div>
      )}
      {stepIdx === 5 && (
        <div className="space-y-3">
          <Field label="Hintergrund (z. B. Soldat, Gelehrter, Waise)"><input className="input" value={background} onChange={(e) => setBackground(e.target.value)} /></Field>
          <SoulFields value={soul} partner={others[0]?.name} onChange={(k, v) => setSoul((s) => ({ ...s, [k]: v }))} />
          <Field label="Hintergrundgeschichte" hint="Ein paar Sätze reichen – Claude kann sie später ins Abenteuer einbauen."><textarea className="input" rows={5} value={backstory} onChange={(e) => setBackstory(e.target.value)} /></Field>
          <div className="rounded-xl border border-gold-700/25 bg-ink-950/40 p-3 text-sm">
            <div className="font-display text-gold-300">{preview.name} – {preview.race} {preview.className}</div>
            <div className="text-parchment-200/70">TP {preview.maxHp} · RK {previewStats.ac} · Startgold {preview.gold}</div>
            <div className="text-parchment-200/60">Ausrüstung: {preview.inventory.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.name}${i.equipped ? ' (angelegt)' : ''}`).join(', ')}</div>
            {preview.spells.length > 0 && <div className="text-parchment-200/60">Zauber: {preview.spells.map((s) => s.name).join(', ')}</div>}
          </div>
        </div>
      )}
    </Modal>
  );
}

type Soul = Pick<Character, 'goal' | 'flaw' | 'bond'>;
const SOUL_IDEAS: Record<keyof Soul, string[]> = {
  goal: ['Ich will herausfinden, wer meine Familie verraten hat.', 'Ich suche ein Heilmittel für meine Schwester.', 'Mein Name soll in den Liedern der Barden vorkommen.', 'Ich will eine alte Schuld begleichen.', 'Ich suche meinen verschollenen Lehrmeister.'],
  flaw: ['Ich kann keiner Wette widerstehen.', 'Ich lüge, sobald es unangenehm wird.', 'Friedhöfe jagen mir Todesangst ein.', 'Ich vertraue niemandem in Uniform.', 'Wer mich beleidigt, bereut es, egal wie unklug das ist.'],
  bond: ['{P} hat mir einmal das Leben gerettet.', '{P} und ich sind zusammen aufgewachsen.', 'Ich schulde {P} eine Menge Gold.', 'Ich habe {P} etwas verschwiegen.', 'Eine Prophezeiung hat mich zu {P} geführt.'],
};
/** Ziel, Schwäche und Bindung: Stoff, mit dem der Dungeon Master arbeitet. */
function SoulFields({ value, partner, onChange }: { value: Soul; partner?: string; onChange: (k: keyof Soul, v: string) => void }) {
  const rows: [keyof Soul, string, string][] = [['goal', 'Ziel', 'Was treibt dich an?'], ['flaw', 'Schwäche', 'Wer sie ausspielt und dadurch Ärger bekommt, verdient sich Heldenmut.'], ['bond', `Bindung zu ${partner ?? 'deinem Gefährten'}`, 'Was verbindet euch?']];
  return (
    <div className="space-y-3">
      {rows.map(([k, l, h]) => (
        <Field key={k} group label={l} hint={h}>
          <div className="flex gap-2"><input className="input" value={value[k]} onChange={(e) => onChange(k, e.target.value)} aria-label={l} data-testid={`soul-${k}`} /><button type="button" className="btn-icon shrink-0" title="Vorschlag" aria-label={`Vorschlag für ${l}`} onClick={() => { const pool = SOUL_IDEAS[k].map((x) => x.replace('{P}', partner ?? 'Mein Gefährte')).filter((x) => x !== value[k]); onChange(k, pool[Math.floor(Math.random() * pool.length)]); }}><Dices size={16} /></button></div>
        </Field>
      ))}
    </div>
  );
}

type SheetTab = 'werte' | 'aussehen' | 'fertigkeiten' | 'kampf' | 'zauber' | 'faehigkeiten' | 'inventar' | 'geschichte';

export function CharacterPage({ id }: { id?: string }) {
  const c = useCampaign();
  const toast = useToast();
  const ch = c.characters.find((x) => x.id === id);
  const [tab, setTab] = useState<SheetTab>('werte');
  const [lvl, setLvl] = useState(false);
  if (!ch) return <EmptyState title="Held nicht gefunden" action={<a className="btn-secondary" href="#/helden">Zur Heldenübersicht</a>} />;
  const set = (fn: (d: Character) => void) => updateChar(ch.id, fn);
  const suggestedLevel = levelForXp(ch.xp);
  const nxt = nextLevelXp(ch.level);

  return (
    <div>
      <a href="#/helden" className="mb-3 inline-flex items-center gap-1 text-sm text-parchment-200/60 hover:text-gold-300"><ArrowLeft size={16} /> Alle Helden</a>
      <div className="card mb-5 flex flex-col gap-4 p-4 md:flex-row md:items-center">
        <button className="relative self-start" onClick={() => setTab('aussehen')} title="Aussehen bearbeiten">
          <HeroPortrait ch={ch} size={104} />
          <span className="absolute -bottom-2 -right-2 btn-icon !h-9 !w-9 !rounded-full"><Shirt size={15} /></span>
        </button>
        <div className="grid flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name"><TextInput value={ch.name} onChange={(v) => set((d) => { d.name = v; })} ariaLabel="Name" /></Field>
          <Field group label="Volk"><TextInput value={ch.race} onChange={(v) => set((d) => { d.race = v; })} /></Field>
          <Field label="Klasse"><TextInput value={ch.className} onChange={(v) => set((d) => { d.className = v; })} /></Field>
          <Field label="Stufe"><NumberInput value={ch.level} min={1} max={20} onChange={(v) => set((d) => { d.level = v; })} ariaLabel="Stufe" /></Field>
          <Field label="Erfahrungspunkte" hint={nxt ? `Nächste Stufe bei ${nxt.toLocaleString('de-DE')} EP` : 'Höchststufe'}><NumberInput value={ch.xp} min={0} step={10} onChange={(v) => set((d) => { d.xp = v; })} ariaLabel="Erfahrungspunkte" /></Field>
          <Field label="Spieler"><TextInput value={ch.player} onChange={(v) => set((d) => { d.player = v; })} /></Field>
        </div>
      </div>
      {suggestedLevel > ch.level && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-500/50 bg-gold-500/10 px-4 py-3 text-sm text-gold-300">
          <span className="flex items-center gap-2"><Sparkles size={16} /> Genug Erfahrung für Stufe {suggestedLevel}!</span>
          <button className="btn-secondary !min-h-[36px]" onClick={() => setLvl(true)} data-testid="levelup-open">Aufsteigen</button>
        </div>
      )}
      {lvl && <LevelUpDialog ch={ch} onClose={() => setLvl(false)} />}

      <Tabs<SheetTab> value={tab} onChange={setTab} tabs={[
        { id: 'werte', label: 'Werte' }, { id: 'aussehen', label: 'Aussehen & Ausrüstung' }, { id: 'fertigkeiten', label: 'Fertigkeiten' }, { id: 'kampf', label: 'Kampf' },
        { id: 'zauber', label: 'Zauber' }, { id: 'faehigkeiten', label: 'Fähigkeiten' }, { id: 'inventar', label: 'Ausrüstung' }, { id: 'geschichte', label: 'Geschichte' },
      ]} />

      {tab === 'werte' && <ValuesTab ch={ch} set={set} />}
      {tab === 'aussehen' && <LookTab ch={ch} set={set} onInventory={() => setTab('inventar')} />}
      {tab === 'fertigkeiten' && <SkillsTab ch={ch} set={set} />}
      {tab === 'kampf' && <AttacksTab ch={ch} set={set} />}
      {tab === 'zauber' && <SpellsTab ch={ch} set={set} />}
      {tab === 'faehigkeiten' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <FeatureList title="Klassenfähigkeiten" list={ch.classFeatures} onChange={(l) => set((d) => { d.classFeatures = l; })} />
          <FeatureList title="Besondere Eigenschaften" list={ch.traits} onChange={(l) => set((d) => { d.traits = l; })} />
        </div>
      )}
      {tab === 'inventar' && <InventoryPanel owner={ch.id} />}
      {tab === 'geschichte' && (
        <div className="space-y-4">
          <Field label="Hintergrund"><TextInput value={ch.background} onChange={(v) => set((d) => { d.background = v; })} /></Field>
          <SoulFields value={ch} partner={c.characters.find((x) => x.id !== ch.id)?.name} onChange={(k, v) => set((d) => { d[k] = v; })} />
          <Field label="Hintergrundgeschichte"><TextInput multiline rows={8} className="font-serif text-[16px]" value={ch.backstory} onChange={(v) => set((d) => { d.backstory = v; })} /></Field>
          <Field label="Notizen"><TextInput multiline rows={5} value={ch.notes} onChange={(v) => set((d) => { d.notes = v; })} /></Field>
          <div className="border-t border-gold-700/20 pt-4">
            <ConfirmButton className="btn-danger" confirmText={`${ch.name} endgültig löschen?`} onConfirm={() => { deleteCharacter(ch.id); toast('Held gelöscht.'); navigate('helden'); }}>
              <Trash2 size={16} /> Held löschen
            </ConfirmButton>
          </div>
        </div>
      )}
    </div>
  );
}

type SetFn = (fn: (d: Character) => void) => void;

function ValuesTab({ ch, set }: { ch: Character; set: SetFn }) {
  const roller = useRoller();
  const dm = useDm();
  const stats = effectiveStats(ch);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr] [&>*]:min-w-0">
      <Card title="Attribute">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ABILITIES.map((a) => (
            <div key={a} className="rounded-xl border border-gold-700/25 bg-ink-950/40 p-3 text-center">
              <div className="text-xs uppercase tracking-wider text-parchment-200/60">{ABILITY_LABELS[a].long}</div>
              <button className="my-1 font-display text-3xl text-gold-300 hover:text-gold-200" title="Attributswurf" onClick={() => roller(`W20${fmtMod(abilityMod(ch.abilities[a]))}`, { label: `${ABILITY_LABELS[a].long}swurf`, roller: ch.name })} data-testid={`mod-${a}`}>
                {fmtMod(abilityMod(ch.abilities[a]))}
              </button>
              {dm
                ? <NumberInput value={ch.abilities[a]} min={1} max={20} onChange={(v) => set((d) => { d.abilities[a] = v; })} ariaLabel={`${ABILITY_LABELS[a].long} Wert`} compact className="justify-center" />
                : <div className="flex items-center justify-center gap-1 text-sm text-parchment-200/80" data-testid={`ability-value-${a}`}><Lock size={12} className="text-parchment-200/40" /> {ch.abilities[a]}</div>}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-parchment-200/50">Modifikator = (Wert − 10) ÷ 2, abgerundet. Tippe auf den Modifikator für einen Attributswurf.{dm ? ' Spielleiteransicht: Werte änderbar (Stufenaufstieg, Fluch, magischer Gegenstand), höchstens 20.' : ' Attribute sind nach der Erstellung festgelegt – Änderungen (z. B. beim Stufenaufstieg) in der Spielleiteransicht.'}</p>
      </Card>
      <div className="space-y-4">
        <Card title="Lebenspunkte"><HpControl ch={ch} />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Maximale TP"><NumberInput value={ch.maxHp} min={1} max={999} onChange={(v) => set((d) => { d.maxHp = v; d.hp = Math.min(d.hp, v); })} ariaLabel="Maximale Lebenspunkte" compact /></Field>
            <Field label="Temporäre TP"><NumberInput value={ch.tempHp} min={0} max={999} onChange={(v) => set((d) => { d.tempHp = v; })} ariaLabel="Temporäre Lebenspunkte" compact /></Field>
          </div>
          {ch.hp === 0 && (
            <div className="mt-4 rounded-xl border border-blood-500/40 p-3">
              <div className="mb-2 text-sm font-medium text-blood-400">Todesrettungswürfe (W20: ab 10 Erfolg)</div>
              <div className="flex items-center gap-4 text-sm">
                <DeathTrack label="Erfolge" value={ch.deathSaves.successes} onChange={(v) => set((d) => { d.deathSaves.successes = v; })} tone="green" />
                <DeathTrack label="Fehlschläge" value={ch.deathSaves.failures} onChange={(v) => set((d) => { d.deathSaves.failures = v; })} tone="red" />
                <button className="btn-secondary ml-auto !min-h-[36px]" onClick={() => roller('W20', { label: 'Todesrettungswurf', roller: ch.name, dc: 10 })}><Dices size={15} /> Würfeln</button>
              </div>
            </div>
          )}
        </Card>
        <Card title="Kampfwerte">
          <AcBlock ch={ch} set={set} />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Grundbewegung (m)" hint={stats.speedNote ? <span className="text-gold-400">Effektiv {stats.speed.toLocaleString('de-DE')} m – {stats.speedNote}</span> : undefined}><NumberInput value={ch.speed} min={0} max={60} step={1.5} onChange={(v) => set((d) => { d.speed = v; })} ariaLabel="Bewegungsrate" compact /></Field>
            <Field label="Init.-Bonus extra"><NumberInput value={ch.initiativeMisc} min={-10} max={20} onChange={(v) => set((d) => { d.initiativeMisc = v; })} ariaLabel="Zusätzlicher Initiativebonus" compact /></Field>
          </div>
          {stats.stealthDisadv && <p className="mt-2 text-xs text-gold-400">Die Rüstung gibt Nachteil auf Heimlichkeit.</p>}
          <ProfWarnings stats={stats} />
          <div className="mt-4 grid grid-cols-3 gap-2">
            <button onClick={() => roller(`W20${fmtMod(initiative(ch))}`, { label: 'Initiative', roller: ch.name })}><StatPill icon={null} label="Initiative" value={fmtMod(initiative(ch))} /></button>
            <StatPill icon={null} label="Übungsbonus" value={`+${proficiencyBonus(ch.level)}`} />
            <StatPill icon={null} label="Pass. Wahrn." value={passivePerception(ch)} />
          </div>
          <div className="mt-4">
            <div className="label">Rettungswürfe (Haken = geübt)</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ABILITIES.map((a) => (
                <div key={a} className="flex items-center gap-2 rounded-xl border border-gold-700/20 px-2 py-1.5">
                  <input type="checkbox" className="h-4 w-4 accent-gold-500" checked={ch.savingThrows.includes(a)} onChange={(e) => set((d) => { d.savingThrows = e.target.checked ? [...d.savingThrows, a] : d.savingThrows.filter((x) => x !== a); })} aria-label={`Rettungswurf ${ABILITY_LABELS[a].long} geübt`} />
                  <button className="flex flex-1 justify-between text-sm" onClick={() => roller(`W20${fmtMod(savingThrowBonus(ch, a) + stats.saveBonus)}`, { label: `Rettungswurf ${ABILITY_LABELS[a].long}`, roller: ch.name })}>
                    <span>{ABILITY_LABELS[a].short}</span><span className="tabular-nums text-gold-300">{fmtMod(savingThrowBonus(ch, a) + stats.saveBonus)}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </Card>
        <Card title="Zustände & Effekte"><ConditionsEditor ch={ch} set={set} /></Card>
      </div>
    </div>
  );
}

function DeathTrack({ label, value, onChange, tone }: { label: string; value: number; onChange: (v: number) => void; tone: 'green' | 'red' }) {
  return (
    <div>
      <div className="text-xs text-parchment-200/60">{label}</div>
      <div className="flex gap-1">
        {[1, 2, 3].map((i) => (
          <button key={i} aria-label={`${label} ${i}`} onClick={() => onChange(value >= i ? i - 1 : i)} className={cn('h-6 w-6 rounded-full border-2', value >= i ? (tone === 'green' ? 'border-moss-400 bg-moss-500' : 'border-blood-400 bg-blood-500') : 'border-parchment-200/30')} />
        ))}
      </div>
    </div>
  );
}

function ConditionsEditor({ ch, set }: { ch: Character; set: SetFn }) {
  const [custom, setCustom] = useState('');
  const toggle = (n: string) => set((d) => { d.conditions = d.conditions.includes(n) ? d.conditions.filter((x) => x !== n) : [...d.conditions, n]; });
  const customOnes = ch.conditions.filter((x) => !CONDITIONS.some((c) => c.name === x));
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {CONDITIONS.map((cond) => (
          <button key={cond.name} title={cond.info} onClick={() => toggle(cond.name)} className={cn('chip min-h-[32px]', ch.conditions.includes(cond.name) ? 'border-blood-500/60 bg-blood-600/25 text-blood-400' : 'border-gold-700/25 text-parchment-200/60 hover:border-gold-600/50')}>{cond.name}</button>
        ))}
        {customOnes.map((n) => <button key={n} onClick={() => toggle(n)} className="chip min-h-[32px] border-arcane-500/50 bg-arcane-500/15 text-arcane-400">{n} ×</button>)}
      </div>
      {ch.conditions.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-parchment-200/60">
          {ch.conditions.map((n) => { const def = CONDITIONS.find((c) => c.name === n); return def ? <li key={n}><b className="text-parchment-100">{n}:</b> {def.info}</li> : null; })}
        </ul>
      )}
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) { set((d) => { if (!d.conditions.includes(custom.trim())) d.conditions.push(custom.trim()); }); setCustom(''); } }}>
        <input className="input" placeholder="Eigener Effekt (z. B. Segen, +1 RK)" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Eigener Effekt" />
        <button className="btn-secondary !px-3" aria-label="Effekt hinzufügen"><Plus size={16} /></button>
      </form>
    </div>
  );
}

function SkillsTab({ ch, set }: { ch: Character; set: SetFn }) {
  const roller = useRoller();
  const stealthDisadv = effectiveStats(ch).stealthDisadv;
  return (
    <Card title="Fertigkeiten" actions={<span className="text-xs text-parchment-200/50">○ keine · ● geübt · ★ Expertise</span>}>
      <div className="grid gap-x-6 sm:grid-cols-2">
        {SKILLS.map((s) => {
          const p = ch.skills[s.id] ?? 0;
          return (
            <div key={s.id} className="flex items-center gap-2 border-b border-gold-700/10 py-1.5">
              <button className={cn('flex h-9 w-9 items-center justify-center rounded-lg text-lg', p ? 'text-gold-400' : 'text-parchment-200/30')} aria-label={`Übungsgrad ${s.label} ändern`} onClick={() => set((d) => { d.skills[s.id] = ((p + 1) % 3) as 0 | 1 | 2; })}>{p === 2 ? '★' : p === 1 ? '●' : '○'}</button>
              <button className="flex flex-1 items-center justify-between py-1 text-left text-sm hover:text-gold-300" onClick={() => roller(`W20${fmtMod(skillBonus(ch, s.id))}`, { label: s.label, roller: ch.name, mode: s.id === 'heimlichkeit' && stealthDisadv ? 'nachteil' : 'normal' })}>
                <span>{s.label} <span className="text-xs text-parchment-200/40">{ABILITY_LABELS[s.ability].short}</span>{s.id === 'heimlichkeit' && stealthDisadv && <span className="ml-1 text-xs text-gold-400">(Nachteil: Rüstung)</span>}</span>
                <span className="font-medium tabular-nums text-gold-300">{fmtMod(skillBonus(ch, s.id))}</span>
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-parchment-200/50">Tippe auf eine Fertigkeit, um mit dem berechneten Bonus zu würfeln. Ob der Wurf gelingt, entscheidet der Spielleiter.</p>
    </Card>
  );
}

function AttacksTab({ ch, set }: { ch: Character; set: SetFn }) {
  const roller = useRoller();
  const add = () => set((d) => { d.attacks.push({ id: uid(), name: 'Neuer Angriff', ability: 'str', proficient: true, bonusExtra: 0, damage: '1W6', damageType: 'Hieb', notes: '' }); });
  const upd = (aid: string, fn: (a: Attack) => void) => set((d) => { const a = d.attacks.find((x) => x.id === aid); if (a) fn(a); });
  const stats = effectiveStats(ch);
  const derived = stats.attacks;
  return (
    <div className="space-y-4">
    <Card title="Angriffe aus der Ausrüstung" actions={<span className="text-xs text-parchment-200/50">automatisch</span>}>
      {derived.length === 0 && <p className="text-sm text-parchment-200/50">Keine Waffe angelegt. Lege im Reiter „Ausrüstung“ eine Waffe an.</p>}
      <div className="space-y-2" data-testid="derived-attacks">
        {derived.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gold-700/25 bg-ink-950/40 p-3" data-testid="derived-attack">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{a.name} {a.damaged && <Badge tone="red">beschädigt</Badge>}</div>
              <div className="text-xs text-parchment-200/55">{ABILITY_LABELS[a.ability].short} · {a.damageType}{a.notes ? ` · ${a.notes}` : ''}</div>
            </div>
            <button className="btn-primary !px-3" onClick={() => roller(`W20${fmtMod(a.bonus)}`, { label: `Angriff: ${a.name}${stats.armorPenalty ? ' (Nachteil: Rüstung/Schild nicht geübt)' : ''}`, roller: ch.name, mode: stats.armorPenalty ? 'nachteil' : 'normal' })} data-testid="attack-roll">Angriff {fmtMod(a.bonus)}</button>
            <button className="btn-secondary !px-3" onClick={() => roller(fmtDamage(a), { label: `Schaden: ${a.name}`, roller: ch.name })}>Schaden {fmtDamage(a)}</button>
          </div>
        ))}
      </div>
    </Card>
    <Card title="Weitere Angriffe (manuell)" actions={<button className="btn-secondary !min-h-[36px]" onClick={add}><Plus size={15} /> Angriff</button>}>
      {ch.attacks.length === 0 && <p className="text-sm text-parchment-200/50">Für Sonderangriffe ohne Waffe, z. B. waffenloser Schlag oder Odemwaffe.</p>}
      <div className="space-y-3">
        {ch.attacks.map((a) => {
          const bonus = attackBonus(ch, a.ability, a.proficient, a.bonusExtra);
          const dmgMod = abilityMod(ch.abilities[a.ability]) + (a.bonusExtra || 0);
          return (
            <div key={a.id} className="rounded-xl border border-gold-700/25 bg-ink-950/40 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <TextInput className="!w-auto flex-1 font-medium" value={a.name} onChange={(v) => upd(a.id, (x) => { x.name = v; })} ariaLabel="Name des Angriffs" />
                <button className="btn-primary !px-3" onClick={() => roller(`W20${fmtMod(bonus)}`, { label: `Angriff: ${a.name}`, roller: ch.name })}>Angriff {fmtMod(bonus)}</button>
                <button className="btn-secondary !px-3" onClick={() => { try { roller(`${a.damage}${dmgMod ? fmtMod(dmgMod) : ''}`, { label: `Schaden: ${a.name}`, roller: ch.name }); } catch { /* */ } }}>Schaden {a.damage}{dmgMod ? fmtMod(dmgMod) : ''}</button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Field label="Attribut"><select className="input" value={a.ability} onChange={(e) => upd(a.id, (x) => { x.ability = e.target.value as Ability; })}>{ABILITIES.map((ab) => <option key={ab} value={ab}>{ABILITY_LABELS[ab].short}</option>)}</select></Field>
                <Field label="Schaden"><TextInput value={a.damage} onChange={(v) => upd(a.id, (x) => { x.damage = v; })} /></Field>
                <Field label="Schadensart"><TextInput value={a.damageType} onChange={(v) => upd(a.id, (x) => { x.damageType = v; })} /></Field>
                <Field label="Magiebonus"><NumberInput value={a.bonusExtra} min={-5} max={5} onChange={(v) => upd(a.id, (x) => { x.bonusExtra = v; })} compact ariaLabel="Magiebonus" /></Field>
                <label className="flex items-end gap-2 pb-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={a.proficient} onChange={(e) => upd(a.id, (x) => { x.proficient = e.target.checked; })} /> Geübt</label>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <TextInput className="flex-1 text-sm" placeholder="Notizen (Reichweite, Eigenschaften…)" value={a.notes} onChange={(v) => upd(a.id, (x) => { x.notes = v; })} />
                <ConfirmButton className="btn-icon !w-auto px-3 text-xs" confirmText="Löschen?" title="Angriff löschen" onConfirm={() => set((d) => { d.attacks = d.attacks.filter((x) => x.id !== a.id); })}><Trash2 size={15} /></ConfirmButton>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-parchment-200/50">Angriffsbonus = Attributsmodifikator + Übungsbonus (falls geübt) + Magiebonus. Treffer, wenn das Ergebnis die RK des Ziels erreicht – das sagt euch der Spielleiter.</p>
    </Card>
    </div>
  );
}

function SpellsTab({ ch, set }: { ch: Character; set: SetFn }) {
  const [rest, setRest] = useState(false);
  const roller = useRoller();
  const upd = (sid: string, fn: (s: Spell) => void) => set((d) => { const s = d.spells.find((x) => x.id === sid); if (s) fn(s); });
  const dc = spellSaveDc(ch);
  const atk = spellAttackBonus(ch);
  const byLevel = [...ch.spells].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <Card title="Zauberwirken">
        <Field label="Zauberattribut">
          <select className="input" value={ch.spellcastingAbility ?? ''} onChange={(e) => set((d) => { d.spellcastingAbility = (e.target.value || undefined) as Ability | undefined; })}>
            <option value="">Kein Zauberwirker</option>
            {ABILITIES.map((a) => <option key={a} value={a}>{ABILITY_LABELS[a].long}</option>)}
          </select>
        </Field>
        {dc !== null && atk !== null && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <StatPill icon={null} label="Zauber-SG" value={dc} />
            <button onClick={() => roller(`W20${fmtMod(atk)}`, { label: 'Zauberangriff', roller: ch.name })}><StatPill icon={null} label="Zauberangriff" value={fmtMod(atk)} /></button>
          </div>
        )}
        <div className="mt-4">
          <div className="label">Zauberplätze (antippen = verbrauchen)</div>
          {ch.spellSlots.length === 0 && <p className="text-sm text-parchment-200/50">Keine Zauberplätze.</p>}
          <div className="space-y-2">
            {[...ch.spellSlots].sort((a, b) => a.level - b.level).map((s) => (
              <div key={s.level} className="flex items-center gap-2">
                <span className="w-14 text-sm">Grad {s.level}</span>
                <div className="flex flex-1 flex-wrap gap-1">
                  {Array.from({ length: s.max }, (_, i) => (
                    <button key={i} aria-label={`Zauberplatz Grad ${s.level} Nr. ${i + 1} ${i < s.used ? 'verbraucht' : 'frei'}`} onClick={() => set((d) => { const x = d.spellSlots.find((y) => y.level === s.level)!; x.used = i < x.used ? i : i + 1; })} className={cn('h-7 w-7 rounded-full border-2 transition', i < s.used ? 'border-parchment-200/20 bg-transparent' : 'border-arcane-400 bg-arcane-500/60')} />
                  ))}
                </div>
                <NumberInput value={s.max} min={0} max={9} compact onChange={(v) => set((d) => { const x = d.spellSlots.find((y) => y.level === s.level)!; x.max = v; x.used = Math.min(x.used, v); if (v === 0) d.spellSlots = d.spellSlots.filter((y) => y.level !== s.level); })} ariaLabel={`Anzahl Zauberplätze Grad ${s.level}`} />
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <select className="input" defaultValue="" onChange={(e) => { const l = parseInt(e.target.value, 10); if (l) set((d) => { if (!d.spellSlots.some((x) => x.level === l)) d.spellSlots.push({ level: l, max: 1, used: 0 }); }); e.target.value = ''; }} aria-label="Zauberplatz-Grad hinzufügen">
              <option value="">+ Grad hinzufügen</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].filter((l) => !ch.spellSlots.some((s) => s.level === l)).map((l) => <option key={l} value={l}>Grad {l}</option>)}
            </select>
            <button className="btn-secondary whitespace-nowrap" onClick={() => setRest(true)}>Rasten</button>
            {rest && <RestDialog onClose={() => setRest(false)} />}
          </div>
        </div>
      </Card>
      <Card title="Zauber" actions={<button className="btn-secondary !min-h-[36px]" onClick={() => set((d) => { d.spells.push({ id: uid(), name: 'Neuer Zauber', level: 1, description: '', prepared: true }); })}><Plus size={15} /> Zauber</button>}>
        {byLevel.length === 0 && <p className="text-sm text-parchment-200/50">Noch keine Zauber.</p>}
        <div className="space-y-2">
          {byLevel.map((s) => (
            <details key={s.id} className="rounded-xl border border-gold-700/20 bg-ink-950/40">
              <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 px-3">
                <Badge tone={s.level === 0 ? 'gray' : 'blue'}>{s.level === 0 ? 'Trick' : `Grad ${s.level}`}</Badge>
                <span className="flex-1 font-medium">{s.name}{spellInfo(s) && spellInfo(s)!.kind !== 'effekt' && <span className="ml-2 text-xs font-normal text-parchment-200/50">{spellShort(ch, s)}</span>}</span>
                {!s.prepared && <span className="text-xs text-parchment-200/40">nicht vorbereitet</span>}
              </summary>
              <div className="space-y-2 border-t border-gold-700/15 p-3">
                <div className="grid grid-cols-[1fr_110px] gap-2">
                  <TextInput value={s.name} onChange={(v) => upd(s.id, (x) => { x.name = v; })} ariaLabel="Zaubername" />
                  <select className="input" value={s.level} onChange={(e) => upd(s.id, (x) => { x.level = parseInt(e.target.value, 10); })} aria-label="Zaubergrad">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => <option key={l} value={l}>{l === 0 ? 'Trick' : `Grad ${l}`}</option>)}
                  </select>
                </div>
                <SpellMechanics ch={ch} s={s} upd={(fn) => upd(s.id, fn)} />
                <TextInput multiline rows={3} value={s.description} onChange={(v) => upd(s.id, (x) => { x.description = v; })} placeholder="Wirkung" />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={s.prepared} onChange={(e) => upd(s.id, (x) => { x.prepared = e.target.checked; })} /> Vorbereitet</label>
                  <ConfirmButton className="btn-ghost !min-h-[36px] text-xs" confirmText="Löschen?" onConfirm={() => set((d) => { d.spells = d.spells.filter((x) => x.id !== s.id); })}><Trash2 size={14} /> Entfernen</ConfirmButton>
                </div>
              </div>
            </details>
          ))}
        </div>
      </Card>
    </div>
  );
}

function FeatureList({ title, list, onChange }: { title: string; list: Feature[]; onChange: (l: Feature[]) => void }) {
  return (
    <Card title={title} actions={<button className="btn-secondary !min-h-[36px]" onClick={() => onChange([...list, { id: uid(), name: 'Neue Fähigkeit', description: '' }])}><Plus size={15} /></button>}>
      {list.length === 0 && <p className="text-sm text-parchment-200/50">Keine Einträge.</p>}
      <div className="space-y-3">
        {list.map((f) => (
          <div key={f.id} className="rounded-xl border border-gold-700/20 p-3">
            <div className="flex gap-2">
              <TextInput className="font-medium" value={f.name} onChange={(v) => onChange(list.map((x) => (x.id === f.id ? { ...x, name: v } : x)))} ariaLabel="Name der Fähigkeit" />
              <ConfirmButton className="btn-icon !w-auto px-3 text-xs" confirmText="Löschen?" title="Fähigkeit löschen" onConfirm={() => onChange(list.filter((x) => x.id !== f.id))}><Trash2 size={15} /></ConfirmButton>
            </div>
            <TextInput multiline rows={2} className="mt-2 text-sm" value={f.description} onChange={(v) => onChange(list.map((x) => (x.id === f.id ? { ...x, description: v } : x)))} placeholder="Beschreibung" />
          </div>
        ))}
      </div>
    </Card>
  );
}

function AcBlock({ ch, set }: { ch: Character; set: SetFn }) {
  const stats = effectiveStats(ch);
  return (
    <div className="rounded-xl border border-gold-700/25 bg-ink-950/40 p-3" data-testid="ac-block">
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-b-[18px] rounded-t-md border-2 border-gold-600/60 bg-ink-900">
          <span className="text-[9px] uppercase tracking-wider text-parchment-200/55">RK</span>
          <span className="font-display text-2xl text-gold-300" data-testid="ac-value">{stats.ac}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm text-parchment-100">Rüstungsklasse</div>
          <div className="text-xs text-parchment-200/60" data-testid="ac-breakdown">{stats.acAuto ? formatAcParts(stats.acParts) : 'Manuell festgelegt'}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-gold-700/30 p-0.5" role="radiogroup" aria-label="Berechnung der Rüstungsklasse">
          {([['auto', 'Aus Ausrüstung'], ['manuell', 'Manuell']] as const).map(([m, l]) => (
            <button key={m} role="radio" aria-checked={ch.acMode === m} onClick={() => set((d) => { if (m === 'manuell' && d.acMode === 'auto') d.ac = stats.ac; d.acMode = m; })} className={cn('rounded-lg px-3 py-1.5 text-xs', ch.acMode === m ? 'bg-gold-500/20 text-gold-300' : 'text-parchment-200/60')}>{l}</button>
          ))}
        </div>
        {ch.acMode === 'manuell' ? (
          <NumberInput value={ch.ac} min={0} max={40} onChange={(v) => set((d) => { d.ac = v; })} ariaLabel="Rüstungsklasse" compact />
        ) : (
          <div className="flex flex-1 items-center gap-2">
            <input className="input !min-h-[40px] min-w-0 flex-1 text-sm" placeholder="Sonderbonus (z. B. Kampfstil)" value={ch.acMiscLabel} onChange={(e) => set((d) => { d.acMiscLabel = e.target.value; })} aria-label="Bezeichnung Sonderbonus" />
            <NumberInput value={ch.acMisc} min={-5} max={10} onChange={(v) => set((d) => { d.acMisc = v; })} ariaLabel="Sonderbonus Rüstungsklasse" compact />
          </div>
        )}
      </div>
    </div>
  );
}

const CONDITION_SHORT: Record<ItemCondition, string> = { intakt: 'Intakt', beschaedigt: 'Beschädigt', zerstoert: 'Zerstört' };

function LookTab({ ch, set, onInventory }: { ch: Character; set: SetFn; onInventory: () => void }) {
  const stats = effectiveStats(ch);
  const equipped = ch.inventory.filter((i) => i.equipped && gearOf(i));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(240px,320px)_1fr] [&>*]:min-w-0">
      <div className="lg:sticky lg:top-6 lg:self-start">
        <div className="parchment flex flex-col items-center px-3 pb-3 pt-4">
          <CharacterFigure ch={ch} className="h-[380px] w-auto max-w-full" />
          <div className="mt-1 font-display text-lg text-parchment-900">{ch.name}</div>
          <div className="text-xs text-parchment-700">RK {stats.ac} · {stats.attacks.map((a) => a.name).join(', ') || 'unbewaffnet'}</div>
        </div>
      </div>
      <div className="space-y-4">
        <Card title="Angelegte Ausrüstung" actions={<button className="btn-secondary !min-h-[36px]" onClick={onInventory}><Backpack size={15} /> Inventar</button>}>
          <ProfWarnings stats={stats} />
          <p className="mb-3 flex items-start gap-2 text-xs text-parchment-200/60"><Info size={14} className="mt-0.5 shrink-0" /> Die Figur zeigt genau, was im Inventar angelegt ist. Ablegen, Übergeben, Verkaufen oder Verlieren lässt den Gegenstand sofort verschwinden.</p>
          {equipped.length === 0 ? <p className="text-sm text-parchment-200/50">Nichts angelegt.</p> : (
            <ul className="space-y-2" data-testid="equipped-list">
              {equipped.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gold-700/20 bg-ink-950/40 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm"><span className="font-medium">{i.name}</span><ItemBadges item={i} ch={ch} /></div>
                    <div className="text-xs text-parchment-200/50">{(() => { const sl = SLOT_LABELS[i.slotUsed ?? gearOf(i)!.slot]; const sum = gearSummary(gearOf(i)!).split(' · ').filter((x) => x !== sl).join(' · '); return sum || gearOf(i)!.description || '—'; })()}</div>
                  </div>
                  <select className="input !min-h-[36px] !w-auto text-xs" value={i.condition ?? 'intakt'} onChange={(e) => setCondition(ch.id, i.id, e.target.value as ItemCondition)} aria-label={`Zustand ${i.name}`}>
                    {(Object.keys(CONDITION_SHORT) as ItemCondition[]).map((k) => <option key={k} value={k}>{CONDITION_SHORT[k]}</option>)}
                  </select>
                  <button className="btn-secondary !min-h-[36px] !px-3 text-xs" onClick={() => unequip(ch.id, i.id)}>Ablegen</button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Aussehen"><AppearanceEditor value={ch.appearance} onChange={(a) => set((d) => { d.appearance = a; })} /></Card>
      </div>
    </div>
  );
}

/** Hinweis auf angelegte Ausrüstung, mit der die Klasse nicht geübt ist (Regelvariante: erlaubt, aber mit Nachteilen). */
function ProfWarnings({ stats }: { stats: ReturnType<typeof effectiveStats> }) {
  if (!stats.warnings.length) return null;
  return (
    <div className="mb-3 mt-3 rounded-xl border border-blood-500/50 bg-blood-600/15 p-3 text-sm" role="alert" data-testid="prof-warnings">
      <div className="mb-1 font-semibold text-blood-400">Nicht geübte Ausrüstung</div>
      <ul className="space-y-1 text-parchment-100/90">
        {stats.warnings.map((w) => <li key={w.itemId}><b>{w.itemName}:</b> {w.reason} – {w.effect}.</li>)}
      </ul>
    </div>
  );
}

function spellShort(ch: Character, s: Spell): string {
  const info = spellInfo(s);
  if (!info) return '';
  const dmg = info.damage ? (s.level === 0 ? cantripDamage(info.damage, ch.level) : info.kind === 'heilung' && info.addMod ? withMod(info.damage, spellMod(ch)) : info.damage) : '';
  if (info.kind === 'angriff') return `${fmtMod(spellAttackBonus(ch) ?? 0)} · ${dmg}${info.damageType ? ` ${info.damageType}` : ''}`;
  if (info.kind === 'rettungswurf') return `${info.save ? ABILITY_LABELS[info.save].short : ''}-RW SG ${spellSaveDc(ch) ?? '–'}${dmg ? ` · ${dmg}` : ''}`;
  if (info.kind === 'auto') return `trifft immer · ${dmg}`;
  if (info.kind === 'heilung') return `heilt ${dmg}`;
  return '';
}

/** Mechanik eines Zaubers: Würfelknöpfe und (für eigene Zauber) Einstellung von Art, Schaden, Rettungswurf. */
function SpellMechanics({ ch, s, upd }: { ch: Character; s: Spell; upd: (fn: (x: Spell) => void) => void }) {
  const roller = useRoller();
  const info = spellInfo(s);
  const atk = spellAttackBonus(ch);
  const dmg = info?.damage ? (s.level === 0 ? cantripDamage(info.damage, ch.level) : info.kind === 'heilung' && info.addMod ? withMod(info.damage, spellMod(ch)) : info.damage) : '';
  return (
    <div className="space-y-2 rounded-lg border border-arcane-500/20 bg-arcane-500/5 p-2" data-testid="spell-mechanics">
      {info?.short && <p className="text-xs text-parchment-200/70">{info.short}{info.range ? ` · Reichweite ${info.range}` : ''}</p>}
      <div className="flex flex-wrap gap-1.5">
        {info?.kind === 'angriff' && atk !== null && <button className="btn-secondary !min-h-[36px] !px-2.5 text-xs" onClick={() => roller(`W20${fmtMod(atk)}`, { label: `Zauberangriff ${s.name}`, roller: ch.name })} data-testid="spell-attack-roll"><Dices size={14} /> Angriff {fmtMod(atk)}</button>}
        {info?.kind === 'rettungswurf' && <span className="chip border-gold-700/25 text-parchment-200/70">Ziel würfelt {info.save ? ABILITY_LABELS[info.save].short : ''}-Rettungswurf gegen SG {spellSaveDc(ch) ?? '–'}{info.halfOnSave ? ' (halber Schaden bei Erfolg)' : ''}</span>}
        {dmg && <button className="btn-secondary !min-h-[36px] !px-2.5 text-xs" onClick={() => roller(dmg, { label: `${info?.kind === 'heilung' ? 'Heilung' : info?.kind === 'effekt' ? '' : 'Schaden'} ${s.name}`.trim(), roller: ch.name })} data-testid="spell-damage-roll"><Dices size={14} /> {info?.kind === 'heilung' ? 'Heilung' : info?.kind === 'effekt' ? 'Wurf' : 'Schaden'} {dmg}{info?.damageType ? ` ${info.damageType}` : ''}</button>}
        {s.level > 0 && <span className="self-center text-xs text-parchment-200/50">Im Kampf verbraucht die Aktionsleiste den Zauberplatz automatisch; sonst oben einen Platz antippen.</span>}
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer text-parchment-200/50">Mechanik anpassen (für eigene Zauber)</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select className="input !min-h-[38px] text-sm" value={s.kind ?? ''} onChange={(e) => upd((x) => { x.kind = (e.target.value || undefined) as Spell['kind']; })} aria-label="Zauberart">
            <option value="">– Art –</option>
            {(Object.keys(KIND_LABELS) as (keyof typeof KIND_LABELS)[]).map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
          </select>
          <input className="input !min-h-[38px] text-sm" placeholder="Würfel z. B. 1W10" value={s.damage ?? ''} onChange={(e) => upd((x) => { x.damage = e.target.value || undefined; })} aria-label="Schadenswürfel" />
          <input className="input !min-h-[38px] text-sm" placeholder="Schadensart" value={s.damageType ?? ''} onChange={(e) => upd((x) => { x.damageType = e.target.value || undefined; })} aria-label="Schadensart" />
          <select className="input !min-h-[38px] text-sm" value={s.save ?? ''} onChange={(e) => upd((x) => { x.save = (e.target.value || undefined) as Ability | undefined; })} aria-label="Rettungswurf">
            <option value="">– Rettungswurf –</option>
            {ABILITIES.map((a) => <option key={a} value={a}>{ABILITY_LABELS[a].short}</option>)}
          </select>
        </div>
      </details>
    </div>
  );
}
