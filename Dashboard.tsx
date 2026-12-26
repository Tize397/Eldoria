// Spieltisch: alles auf einen Blick. Jeder Bereich zeigt zuerst nur das Wichtigste;
// Antippen klappt Details auf. Was aufgeklappt ist, merkt sich die App (pro Browser).
import { useState, type ReactNode } from 'react';
import { MapPin, BookOpen, ScrollText, Coins, Plus, Minus, Trash2, Copy, UserPlus, Flag, Package, ChevronDown, Swords, Dices, Shield, Zap, Footprints, Sparkles, Map as MapIcon, ChevronsUp, ExternalLink, Skull, Star } from 'lucide-react';
import { create } from 'zustand';
import { litForHeroes } from '../../core/tactics';
import type { Character, CombatUnit, MapMarker } from '../../core/types';
import { useCampaign, useUpdate, useToast, useDm } from '../../state/store';
import { Badge, ConfirmButton, EmptyState, cn, copyText, formatDate } from '../components';
import { HpControl, DeleteHeroButton } from '../shared';
import { HeroPortrait } from '../figure';
import { uid } from '../../core/id';
import { changeGold } from '../../state/actions';
import { setHeroPoint } from '../../state/world';
import { effectiveStats, SLOT_LABELS, gearOf, fmtDamage } from '../../core/equipment';
import { ABILITY_LABELS, abilityMod, fmtMod, initiative, MARKER_LABELS, deathState, DEATH_LABELS, levelForXp, spellSaveDc, spellAttackBonus } from '../../core/rules';
import { ABILITIES } from '../../core/types';
import { RasterLayer } from '../maps/PanZoom';
import { WorldArt, ParchmentArt } from '../maps/WorldArt';
import { MarkerGlyph, PartyGlyph } from '../maps/Glyphs';
import { TerrainLayer } from '../combat/terrain';
import { activeUnit, clearCombatStates, turnOrder, unitStats } from '../../state/combat';
import { cellName, colName } from '../../core/grid';
import { RollBreakdown, useRoller } from '../RollOverlay';
import { ProbeAssistant } from '../probe';
import { ClockList, ClockFace, Recap, RecapButton, TimeLine, useRecap, WeatherIcon, WorldControls } from '../world';
import { LevelUpDialog } from '../levelup';

// ---------- Aufklapp-Zustand (bleibt im Browser gespeichert) ----------
const OPEN_KEY = 'eldoria-spieltisch-offen';
function loadOpen(): Record<string, boolean> { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || '{}'); } catch { return {}; } }
const useOpen = create<{ open: Record<string, boolean>; toggle: (k: string) => void; closeAll: () => void }>((set, get) => ({
  open: loadOpen(),
  toggle: (k) => { const open = { ...get().open, [k]: !get().open[k] }; set({ open }); try { localStorage.setItem(OPEN_KEY, JSON.stringify(open)); } catch { /* egal */ } },
  closeAll: () => { set({ open: {} }); try { localStorage.removeItem(OPEN_KEY); } catch { /* egal */ } },
}));

/** Bereich mit Kopfzeile (immer sichtbar) und aufklappbaren Details. */
function Panel({ id, icon, title, summary, children, details, actions, className, testid }: { id: string; icon: ReactNode; title: string; summary?: ReactNode; children?: ReactNode; details?: ReactNode; actions?: ReactNode; className?: string; testid?: string }) {
  const open = useOpen((s) => !!s.open[id]);
  const toggle = useOpen((s) => s.toggle);
  return (
    <section className={cn('card overflow-hidden', className)} data-testid={testid ?? `panel-${id}`}>
      <div className="flex items-center gap-2 px-4 pt-3">
        <button className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2 text-left" onClick={() => toggle(id)} aria-expanded={open} data-testid={`toggle-${id}`}>
          <span className="text-gold-500">{icon}</span>
          <span className="font-display text-sm uppercase tracking-[0.14em] text-gold-300">{title}</span>
          {summary && <span className="min-w-0 truncate text-xs text-parchment-200/55">{summary}</span>}
          <ChevronDown size={16} className={cn('ml-auto shrink-0 text-parchment-200/50 transition', open && 'rotate-180')} />
        </button>
        {actions}
      </div>
      <div className="px-4 pb-3 pt-1">{children}</div>
      {open && details && <div className="border-t border-gold-700/15 bg-ink-950/25 px-4 py-3 animate-fadein" data-testid={`details-${id}`}>{details}</div>}
    </section>
  );
}

export function Dashboard() {
  const c = useCampaign();
  const toast = useToast();
  const [recap, setRecap] = useRecap();
  const closeAll = useOpen((s) => s.closeAll);
  const anyOpen = useOpen((s) => Object.values(s.open).some(Boolean));
  const world = c.maps.find((m) => m.id === c.activeWorldMapId) ?? c.maps[0];
  const allMarkers = c.maps.flatMap((m) => m.markers);
  const location = c.party.locationId ? allMarkers.find((m) => m.id === c.party.locationId) : undefined;

  const copySummary = async () => {
    const { buildDmSummary } = await import('../../core/summary');
    const ok = await copyText(buildDmSummary(c, { includeDmSecrets: false, journalCount: 5 }));
    toast(ok ? 'Spielstand kopiert – jetzt in Claude einfügen.' : 'Kopieren nicht möglich.', ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-4">
      {/* Kopfzeile */}
      <div className="parchment relative overflow-hidden px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-serif text-sm italic text-parchment-700">{c.chapter || 'Kein Kapitel'}{c.ingameDate && ` · ${c.ingameDate}`}</div>
            <h1 className="font-display text-xl text-parchment-900 md:text-2xl" data-testid="campaign-name">{c.name}</h1>
            <a href={`#/karten/${world.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-parchment-900 underline decoration-parchment-700/40 underline-offset-4" data-testid="current-location">
              <MapPin size={15} /> {location ? location.name : 'Unterwegs'}
            </a>
            <div className="mt-1 text-sm text-parchment-700"><TimeLine /></div>
          </div>
          <div className="flex flex-wrap gap-2">
            {anyOpen && <button className="btn !min-h-[38px] border border-parchment-700/40 bg-parchment-900/10 px-3 text-sm text-parchment-900 hover:bg-parchment-900/20" onClick={closeAll} data-testid="close-all"><ChevronsUp size={15} /> Alles zuklappen</button>}
            <RecapButton onClick={() => setRecap(true)} />
            <button className="btn !min-h-[38px] border border-parchment-700/40 bg-parchment-900/10 px-3 text-sm text-parchment-900 hover:bg-parchment-900/20" onClick={copySummary}><Copy size={15} /> Spielstand für Claude kopieren</button>
          </div>
        </div>
      </div>

      <Recap open={recap} onClose={() => setRecap(false)} />

      {c.combat && <CombatPanel />}

      <div className="grid gap-4 lg:grid-cols-12 [&>*]:min-w-0">
        <div className="space-y-4 lg:col-span-7">
          <HeroesPanel />
          <QuestsPanel />
        </div>
        <div className="space-y-4 lg:col-span-5">
          <WorldPanel />
          <MapPanel />
          <DicePanel />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
        <GoldPanel />
        <JournalPanel />
        <TasksPanel />
      </div>
    </div>
  );
}

// ---------- Zeit und Bedrohung ----------

function WorldPanel() {
  const c = useCampaign();
  const dm = useDm();
  const clocks = c.clocks.filter((k) => dm || k.visible);
  return (
    <Panel id="welt" icon={<WeatherIcon c={c} size={15} />} title="Zeit & Lager" summary={c.light ? `${c.light.kind} brennt` : undefined}
      details={<div><div className="label">Uhren</div><ClockList /></div>}>
      <WorldControls />
      {clocks.length > 0 && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">{clocks.map((k) => <span key={k.id} className="flex items-center gap-2 text-xs text-parchment-200/75" title={k.description}><ClockFace k={k} size={30} /> {k.name}</span>)}</div>}
    </Panel>
  );
}

// ---------- Helden ----------

function HeroesPanel() {
  const c = useCampaign();
  if (c.characters.length === 0) return <EmptyState icon={<UserPlus size={32} />} title="Noch keine Helden" text="Legt zuerst eure Spielercharaktere an. Der Assistent führt euch Schritt für Schritt durch." action={<a className="btn-primary" href="#/helden">Helden erstellen</a>} />;
  return (
    <div className={cn('grid gap-4 [&>*]:min-w-0', c.characters.length > 1 && 'md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2')}>
      {c.characters.map((ch) => <HeroTile key={ch.id} ch={ch} />)}
    </div>
  );
}

function HeroTile({ ch }: { ch: Character }) {
  const st = effectiveStats(ch);
  const roller = useRoller();
  const ds = deathState(ch);
  const equipped = ch.inventory.filter((i) => i.equipped && gearOf(i));
  const [lvl, setLvl] = useState(false);
  const canLevel = levelForXp(ch.xp) > ch.level;
  const details = (
    <div className="space-y-3 text-sm">
      {(ch.goal || ch.flaw || ch.bond) && <div className="font-serif text-[15px] leading-snug text-parchment-200/85">{ch.goal && <p><b>Ziel:</b> {ch.goal}</p>}{ch.flaw && <p><b>Schwäche:</b> {ch.flaw}</p>}{ch.bond && <p><b>Bindung:</b> {ch.bond}</p>}</div>}
      <div className="grid grid-cols-6 gap-1">
        {ABILITIES.map((a) => (
          <button key={a} className="rounded-lg border border-gold-700/25 bg-ink-950/50 py-1 text-center" onClick={() => roller(`W20${fmtMod(abilityMod(ch.abilities[a]))}`, { label: `${ABILITY_LABELS[a].long}-Probe`, roller: ch.name })} title={`${ABILITY_LABELS[a].long}-Probe würfeln`}>
            <div className="text-[10px] uppercase text-parchment-200/55">{ABILITY_LABELS[a].short}</div>
            <div className="font-display tabular-nums text-parchment-50">{fmtMod(abilityMod(ch.abilities[a]))}</div>
            <div className="text-[10px] text-parchment-200/45">{ch.abilities[a]}</div>
          </button>
        ))}
      </div>
      {st.attacks.length > 0 && <div><div className="label">Angriffe</div>{st.attacks.map((a) => <div key={a.id} className="flex justify-between gap-2"><span className="truncate">{a.name}</span><span className="shrink-0 tabular-nums text-parchment-200/70">{fmtMod(a.bonus)} · {fmtDamage(a)} {a.damageType}</span></div>)}</div>}
      {ch.spellcastingAbility && <div><div className="label">Zauber</div><div className="text-parchment-200/80">Angriff {fmtMod(spellAttackBonus(ch)!)} · SG {spellSaveDc(ch)}{ch.spellSlots.length ? ` · Plätze ${ch.spellSlots.map((s) => `G${s.level} ${s.max - s.used}/${s.max}`).join(', ')}` : ''}</div><div className="text-xs text-parchment-200/55">{ch.spells.filter((s) => s.level === 0 || s.prepared).map((s) => s.name).join(', ')}</div></div>}
      {equipped.length > 0 && <div><div className="label">Angelegt</div><div className="text-parchment-200/75">{equipped.map((i) => `${i.name} (${SLOT_LABELS[i.slotUsed ?? gearOf(i)!.slot]})${i.condition === 'beschaedigt' ? ' – beschädigt' : ''}`).join(', ')}</div></div>}
      <div className="flex flex-wrap items-center gap-2">
        <a className="btn-secondary !min-h-[38px] text-sm" href={`#/held/${ch.id}`}><ExternalLink size={14} /> Charakterbogen</a>
        <a className="btn-ghost !min-h-[38px] text-sm" href={`#/inventar`}><Package size={14} /> Inventar</a>
        <DeleteHeroButton ch={ch} className="btn-ghost ml-auto !min-h-[38px] !px-2 text-parchment-200/45 hover:text-blood-400" />
      </div>
    </div>
  );
  const key = `held-${ch.id}`;
  const open = useOpen((x) => !!x.open[key]);
  const toggle = useOpen((x) => x.toggle);
  return (
    <section className={cn('card overflow-hidden', (ds === 'sterbend' || ds === 'tot' || (ch.hp > 0 && ch.hp <= ch.maxHp / 4)) && 'border-blood-500/60')} data-testid="character-card">
      <div className="p-3">
        <div className="flex gap-3">
          <a href={`#/held/${ch.id}`} title={`${ch.name} – Charakterbogen öffnen`}><HeroPortrait ch={ch} size={64} /></a>
          <div className="min-w-0 flex-1">
            <a href={`#/held/${ch.id}`} className="block truncate font-display text-lg text-gold-300">{ch.name}</a>
            <div className="truncate text-xs text-parchment-200/65">{ch.race} {ch.className} · Stufe {ch.level}{ch.player ? ` · ${ch.player}` : ''}</div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-parchment-200/75">
              <span className="flex items-center gap-1"><Shield size={12} /> RK {st.ac}</span>
              <span className="flex items-center gap-1"><Zap size={12} /> Init. {fmtMod(initiative(ch))}</span>
              <span className="flex items-center gap-1"><Footprints size={12} /> {st.speed.toLocaleString('de-DE')} m</span>
              {ch.spellSlots.length > 0 && <span className="flex items-center gap-1"><Sparkles size={12} className="text-arcane-400" /> {ch.spellSlots.map((x) => `${x.max - x.used}/${x.max}`).join(' · ')}</span>}
            </div>
            {(ch.conditions.length > 0 || ds !== 'lebt') && <div className="mt-1 flex flex-wrap gap-1">{ds !== 'lebt' && <Badge tone="red"><Skull size={11} /> {DEATH_LABELS[ds]}</Badge>}{ch.conditions.map((x) => <Badge key={x} tone="red">{x}</Badge>)}</div>}
          </div>
          <button className="btn-icon !h-9 !w-9 shrink-0" onClick={() => toggle(key)} aria-expanded={open} aria-label={`${ch.name}: Details ${open ? 'zuklappen' : 'aufklappen'}`} data-testid="toggle-hero"><ChevronDown size={16} className={cn('transition', open && 'rotate-180')} /></button>
        </div>
        <div className="mt-2"><HpControl ch={ch} /></div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <button className={cn('chip', ch.heroPoint ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/25 text-parchment-200/40')} onClick={() => setHeroPoint(ch.id, !ch.heroPoint)} aria-pressed={ch.heroPoint} title="Heldenmut: einmal Vorteil auf einen Wurf. Neu bei einer langen Rast oder für gutes Rollenspiel." data-testid="hero-point-chip"><Star size={12} /> Heldenmut</button>
          {canLevel && <button className="btn-primary !min-h-[36px] !px-3 text-xs" onClick={() => setLvl(true)} data-testid="levelup-open">Aufstieg auf Stufe {ch.level + 1}</button>}
        </div>
        {lvl && <LevelUpDialog ch={ch} onClose={() => setLvl(false)} />}
      </div>
      {open && <div className="border-t border-gold-700/15 bg-ink-950/25 px-3 py-3 animate-fadein" data-testid="hero-details">{details}</div>}
    </section>
  );
}

// ---------- Quests ----------

function QuestsPanel() {
  const c = useCampaign();
  const active = c.quests.filter((q) => q.status === 'aktiv').sort((a, b) => Number(b.isMain) - Number(a.isMain));
  const nextHint = (h: string) => h.split('\n').map((x) => x.trim()).filter(Boolean).slice(-1)[0];
  return (
    <Panel id="quests" icon={<Flag size={15} />} title="Quests" summary={`${active.length} aktiv`} actions={<a href="#/quests" className="text-xs text-gold-400">alle</a>}
      details={active.length ? (
        <div className="space-y-3">
          {active.map((q) => (
            <div key={q.id} className="text-sm">
              <div className="font-medium text-parchment-100">{q.title}{q.isMain && <span className="ml-2"><Badge>Hauptquest</Badge></span>}</div>
              <p className="font-serif text-[15px] text-parchment-200/80">{q.description}</p>
              <div className="mt-1 grid gap-x-4 text-xs text-parchment-200/60 sm:grid-cols-2">
                {q.giver && <span>Questgeber: {q.giver}</span>}
                {q.locationName && <span>Ort: {q.locationName}</span>}
                {q.reward && <span>Belohnung: {q.reward}</span>}
              </div>
              {q.hints && <div className="mt-1 whitespace-pre-line text-xs text-parchment-200/70"><b>Hinweise:</b> {q.hints}</div>}
            </div>
          ))}
        </div>
      ) : undefined}>
      {active.length === 0 ? <p className="text-sm text-parchment-200/50">Keine aktiven Quests.</p> : (
        <ul className="space-y-1.5">
          {active.map((q) => (
            <li key={q.id} className="text-sm">
              <span className="font-medium text-parchment-100">{q.isMain ? '★ ' : ''}{q.title}</span>
              {nextHint(q.hints) && <span className="block truncate text-xs text-parchment-200/55">Nächster Hinweis: {nextHint(q.hints)}</span>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------- Karte ----------

function MapPanel() {
  const c = useCampaign();
  const dm = useDm();
  const open = useOpen((s) => !!s.open.karte);
  const [sel, setSel] = useState<MapMarker | null>(null);
  const world = c.maps.find((m) => m.id === c.activeWorldMapId) ?? c.maps[0];
  const markers = world.markers.filter((m) => (dm || m.discovered) && m.type !== 'kingdom');
  // Gruppenposition: direkt auf der Weltkarte oder am Ort, zu dem die aktuelle Detailkarte gehört
  let party: { x: number; y: number } | null = null;
  if (c.party.mapId === world.id) party = { x: c.party.x, y: c.party.y };
  else {
    const cur = c.maps.find((m) => m.id === c.party.mapId);
    const mk = cur && world.markers.find((x) => x.id === cur.parentLocationId);
    if (mk) party = { x: mk.x, y: mk.y };
  }
  const here = c.party.locationId ? c.maps.flatMap((m) => m.markers).find((m) => m.id === c.party.locationId) : undefined;
  const W = world.width, H = world.height;
  const s = W / 50;
  return (
    <Panel id="karte" icon={<MapIcon size={15} />} title="Karte" summary={here ? `Gruppe: ${here.name}` : 'Gruppe unterwegs'} actions={<a href={`#/karten/${world.id}`} className="text-xs text-gold-400">groß</a>}
      details={sel ? (
        <div className="text-sm" data-testid="map-mini-info">
          <div className="font-medium text-parchment-100">{sel.name} <span className="text-xs text-parchment-200/50">{MARKER_LABELS[sel.type]}{!sel.discovered ? ' · unentdeckt' : ''}</span></div>
          <p className="font-serif text-[15px] text-parchment-200/80">{sel.description}</p>
          {sel.knownInfo && <p className="mt-1 text-xs text-parchment-200/65">Bekannt: {sel.knownInfo}</p>}
          {dm && sel.dmNotes && <p className="mt-1 text-xs text-arcane-400">SL: {sel.dmNotes}</p>}
          {sel.linkedMapId && <a className="mt-1 inline-block text-xs text-gold-400" href={`#/karten/${sel.linkedMapId}`}>Detailkarte öffnen →</a>}
        </div>
      ) : <p className="text-xs text-parchment-200/55">Tippe auf einen Ort, um mehr zu erfahren.</p>}>
      <div className={cn('overflow-hidden rounded-xl border border-gold-700/25 transition-all', open ? 'h-[22rem]' : 'h-40')}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={open ? 'xMidYMid meet' : 'xMidYMid slice'} className="h-full w-full bg-ink-950" data-testid="map-mini">
          {world.background === 'eldoria-world' ? <RasterLayer id={`world-${W}`} width={W} height={H}><WorldArt width={W} height={H} /></RasterLayer> : <RasterLayer id={`parch-${W}x${H}`} width={W} height={H}><ParchmentArt width={W} height={H} /></RasterLayer>}
          {markers.map((m) => (
            <g key={m.id} transform={`translate(${m.x} ${m.y})`} onClick={() => { setSel(m); if (!open) useOpen.getState().toggle('karte'); }} style={{ cursor: 'pointer' }} data-testid="mini-marker" data-name={m.name}>
              <MarkerGlyph type={m.type} size={s} hidden={!m.discovered} selected={sel?.id === m.id} />
              {open && <text y={s * 1.25} textAnchor="middle" fontFamily="Inter, sans-serif" fontSize={s * 0.62} fontWeight={600} fill="#2e2214" stroke="#f3e7c9" strokeWidth={s * 0.12} paintOrder="stroke">{m.name}</text>}
            </g>
          ))}
          {party && <g transform={`translate(${party.x} ${party.y})`}><PartyGlyph size={s * 1.1} /></g>}
        </svg>
      </div>
    </Panel>
  );
}

// ---------- Kampf ----------

function CombatPanel() {
  const c = useCampaign();
  const cb = c.combat!;
  const ord = turnOrder(cb);
  const active = activeUnit(cb);
  const C = 20;
  const dm = useDm();
  const dim = cb.dark && !dm; // im Dunkeln verrät die Miniatur keine Gegner
  const seen = (u: CombatUnit) => !dim || u.side !== 'enemy' || !!u.revealed || (u.x !== null && u.y !== null && litForHeroes(c, cb, u.x, u.y));
  const foes = cb.units.filter((u) => u.side === 'enemy' && unitStats(c, u).hp > 0).length;
  return (
    <Panel id="kampf" testid="panel-kampf" icon={<Swords size={15} />} title={cb.started ? 'Kampf läuft' : 'Kampf vorbereitet'} className="border-blood-500/40"
      summary={cb.started ? `Runde ${cb.round} · am Zug: ${active && seen(active) ? `${active.name} (${cellName(active.x, active.y)})` : 'etwas im Dunkeln'}${dim ? '' : ` · ${foes} Gegner`}` : 'noch nicht begonnen'}
      actions={<a href="#/kampf" className="btn-primary !min-h-[36px] !px-3 text-xs" data-testid="combat-continue">Weiterkämpfen</a>}
      details={(
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {[...ord, ...cb.units.filter((u) => u.initiative === null)].filter(seen).map((u) => {
            const s = unitStats(c, u);
            return (
              <li key={u.id} className={cn('flex items-center gap-2 rounded-lg px-2 py-1', active?.id === u.id && 'bg-gold-500/10')}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: u.color }} />
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <span className="text-xs tabular-nums text-parchment-200/60">{cellName(u.x, u.y)}</span>
                <span className="w-14 text-right text-xs tabular-nums">{s.hp}/{s.maxHp}</span>
                {s.conditions.length > 0 && <Badge tone="red">{s.conditions.length}</Badge>}
              </li>
            );
          })}
        </ul>
      )}>
      <div className="flex flex-wrap items-start gap-3">
        <svg viewBox={`-14 -14 ${cb.cols * C + 14} ${cb.rows * C + 14}`} className="h-36 max-w-full rounded-lg bg-ink-950" data-testid="combat-mini">
          {Array.from({ length: cb.cols }, (_, i) => <text key={i} x={i * C + C / 2} y={-4} textAnchor="middle" fontSize={9} fill="#c9b892" fontFamily="Inter, sans-serif">{colName(i)}</text>)}
          {Array.from({ length: cb.rows }, (_, i) => <text key={i} x={-7} y={i * C + C / 2 + 3} textAnchor="middle" fontSize={9} fill="#c9b892" fontFamily="Inter, sans-serif">{i + 1}</text>)}
          <rect width={cb.cols * C} height={cb.rows * C} fill={cb.ground ?? '#1d1813'} />
          <TerrainLayer cb={cb} cell={C} />
          {cb.units.filter((u) => u.x !== null && seen(u)).map((u) => (
            <circle key={u.id} cx={u.x! * C + C / 2} cy={u.y! * C + C / 2} r={C * 0.36} fill={unitStats(c, u).hp > 0 ? u.color : '#3a3128'} stroke={active?.id === u.id ? '#e2bd6a' : '#0e0c0a'} strokeWidth={active?.id === u.id ? 3 : 1.5} />
          ))}
        </svg>
        <EndCombatInline />
      </div>
    </Panel>
  );
}

function EndCombatInline() {
  const update = useUpdate();
  const toast = useToast();
  return (
    <ConfirmButton className="btn-ghost !min-h-[36px] text-xs text-parchment-200/60" confirmText="Kampf wirklich beenden?" title="Kampf beenden" onConfirm={() => { update((d) => { clearCombatStates(d); d.combat = null; }); toast('Kampf beendet.', 'success'); }}>
      <Flag size={14} /> Beenden
    </ConfirmButton>
  );
}

// ---------- Würfel ----------

function DicePanel() {
  const c = useCampaign();
  const roller = useRoller();
  const [probe, setProbe] = useState(false);
  const last = c.diceLog[0];
  return (
    <Panel id="wuerfel" icon={<Dices size={15} />} title="Würfel" summary={last ? `zuletzt: ${last.label || last.expression} = ${last.total}` : 'noch nichts gewürfelt'}
      details={c.diceLog.length ? (
        <ul className="space-y-1 text-xs">
          {c.diceLog.slice(0, 8).map((r) => (
            <li key={r.id} className="flex gap-2"><span className="w-10 shrink-0 text-right font-display text-base tabular-nums text-gold-300">{r.total}</span><span className="min-w-0"><span className="text-parchment-100">{r.label || r.expression}</span>{r.roller && <span className="text-parchment-200/50"> – {r.roller}</span>}<span className="block text-parchment-200/50"><RollBreakdown r={r} />{r.success !== undefined ? (r.success ? ' · geschafft' : ' · nicht geschafft') : ''}</span></span></li>
          ))}
        </ul>
      ) : undefined}>
      <div className="flex flex-wrap gap-1.5">
        {[20, 12, 10, 8, 6, 4].map((d) => <button key={d} className="btn-secondary !min-h-[38px] !px-2.5 text-sm" onClick={() => roller(`W${d}`, { label: `W${d}` })}>W{d}</button>)}
        <button className="btn-primary !min-h-[38px] !px-3 text-sm" onClick={() => setProbe(true)} data-testid="dash-probe">Was willst du tun?</button>
      </div>
      {probe && <ProbeAssistant onClose={() => setProbe(false)} />}
    </Panel>
  );
}

// ---------- Gold & Vorräte ----------

function GoldPanel() {
  const c = useCampaign();
  const update = useUpdate();
  const toast = useToast();
  const totalGold = c.partyGold + c.characters.reduce((s, ch) => s + ch.gold, 0);
  return (
    <Panel id="gold" icon={<Coins size={15} />} title="Gold & Vorräte" summary={<span>Kasse <b className="text-gold-300" data-testid="party-gold">{c.partyGold}</b> · gesamt {totalGold}</span>}
      details={(
        <div className="space-y-3">
          <div className="flex gap-2">
            {[-10, -1, 1, 10].map((d) => <button key={d} className="btn-secondary flex-1 !min-h-[38px] !px-0" onClick={() => !changeGold('party', d) && toast('Nicht genug Gold in der Gruppenkasse.', 'warn')}>{d > 0 ? `+${d}` : d}</button>)}
          </div>
          {c.characters.length > 0 && <div className="space-y-0.5 text-sm text-parchment-200/70">{c.characters.map((ch) => <div key={ch.id} className="flex justify-between"><span>{ch.name}</span><span className="tabular-nums">{ch.gold} Gold</span></div>)}</div>}
          <div className="space-y-1.5">
            {c.partyResources.map((r) => (
              <div key={r.id} className="flex items-center gap-2">
                <Package size={15} className="shrink-0 text-gold-600" />
                <span className="flex-1 truncate text-sm">{r.name}</span>
                <button className="btn-icon !h-9 !w-9" aria-label={`${r.name} verringern`} onClick={() => update((d) => { const x = d.partyResources.find((y) => y.id === r.id); if (x && x.current > 0) x.current--; })}><Minus size={14} /></button>
                <span className="w-12 text-center tabular-nums">{r.current}{r.max ? <span className="text-parchment-200/40">/{r.max}</span> : null}</span>
                <button className="btn-icon !h-9 !w-9" aria-label={`${r.name} erhöhen`} onClick={() => update((d) => { const x = d.partyResources.find((y) => y.id === r.id); if (x && (!x.max || x.current < x.max)) x.current++; })}><Plus size={14} /></button>
              </div>
            ))}
            <a href="#/inventar" className="block pt-1 text-xs text-gold-400 hover:underline">Inventar & Vorräte verwalten →</a>
          </div>
        </div>
      )}>
      <p className="truncate text-xs text-parchment-200/60">{c.partyResources.map((r) => `${r.name} ${r.current}`).join(' · ') || 'Keine Vorräte erfasst.'}</p>
    </Panel>
  );
}

// ---------- Tagebuch ----------

function JournalPanel() {
  const c = useCampaign();
  const recent = [...c.journal].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Panel id="tagebuch" icon={<BookOpen size={15} />} title="Tagebuch" summary={`${c.journal.length} Einträge`} actions={<a href="#/tagebuch" className="text-xs text-gold-400">alle</a>}
      details={recent.length ? (
        <ol className="space-y-3">
          {recent.slice(0, 4).map((j) => (
            <li key={j.id} className="border-l-2 border-gold-600/40 pl-3">
              <div className="text-xs text-parchment-200/50">{j.ingameDate || formatDate(j.date)}</div>
              <div className="font-medium text-parchment-100">{j.title}</div>
              <div className="font-serif text-[15px] text-parchment-200/75">{j.text}</div>
            </li>
          ))}
        </ol>
      ) : undefined}>
      <p className="truncate text-sm text-parchment-200/70">{recent[0] ? recent[0].title : 'Noch keine Einträge.'}</p>
    </Panel>
  );
}

// ---------- Aufgaben ----------

function TasksPanel() {
  const c = useCampaign();
  const update = useUpdate();
  const [taskText, setTaskText] = useState('');
  const open = c.tasks.filter((t) => !t.done);
  return (
    <Panel id="aufgaben" icon={<ScrollText size={15} />} title="Aufgaben" summary={`${open.length} offen`}
      details={(
        <div>
          <ul className="space-y-1">
            {open.map((t) => (
              <li key={t.id} className="flex items-center gap-2">
                <input type="checkbox" className="h-5 w-5 accent-gold-500" aria-label={`Aufgabe erledigt: ${t.text}`} onChange={() => update((d) => { const x = d.tasks.find((y) => y.id === t.id); if (x) x.done = true; })} />
                <span className="flex-1 py-1.5 text-sm">{t.text}</span>
                <ConfirmButton className="btn-ghost !min-h-[34px] !px-2 text-parchment-200/40" confirmText="Löschen" title="Aufgabe löschen" onConfirm={() => update((d) => { d.tasks = d.tasks.filter((y) => y.id !== t.id); })}><Trash2 size={14} /></ConfirmButton>
              </li>
            ))}
          </ul>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!taskText.trim()) return; update((d) => { d.tasks.push({ id: uid(), text: taskText.trim(), done: false }); }); setTaskText(''); }}>
            <input className="input" placeholder="Neue Aufgabe…" value={taskText} onChange={(e) => setTaskText(e.target.value)} aria-label="Neue Aufgabe" />
            <button className="btn-secondary !px-3" aria-label="Aufgabe hinzufügen"><Plus size={18} /></button>
          </form>
        </div>
      )}>
      <p className="truncate text-sm text-parchment-200/70">{open[0]?.text ?? 'Alles erledigt.'}</p>
    </Panel>
  );
}
