import { useEffect, useMemo, useRef, useState } from 'react';
import { Swords, Plus, Minus, Play, SkipForward, Trash2, Dices, Flag, Shield, Footprints, Heart, Square, Hand, MousePointer2, BookOpen, Skull, RotateCcw, Users, Zap, Trophy, ZoomIn, ZoomOut, Maximize } from 'lucide-react';
import type { Character, Combat, CombatUnit, UnitSide } from '../../core/types';
import { SQUARE_METERS, formatMeters, hpState, CONDITIONS, deathState, levelForXp } from '../../core/rules';
import { findCatalog, itemFromCatalog } from '../../core/catalog';
import { item as makeItem } from '../../core/seed';
import { ambienceFor } from '../ambience';
import { useCampaign, useUpdate, useToast, useDm } from '../../state/store';
import { uid } from '../../core/id';
import { Badge, Card, ConfirmButton, EmptyState, Field, HpBar, Modal, NumberInput, PageHeader, Tabs, cn } from '../components';
import { PanZoom, type PanZoomHandle } from '../maps/PanZoom';
import { useFigureRaster } from '../figure';
import { ARENAS, ARENA_BY_ID, ARENA_THEMES, TERRAIN, type Terrain } from '../../core/arenas';
import { allEnemyTemplates, createCombat, isBlocked, isDark, rateThreat, scaleEnemies, threat, visibleEncounters, type Difficulty, type EnemyPick } from '../../core/encounters';
import { litForHeroes, LIGHT_BRIGHT } from '../../core/tactics';
import { playAmbience, sfx } from '../sound';
import { colName, cellName } from '../../core/grid';
import { advanceTurn, autoEnemyTurn, changeUnitHp, isHostile, nearestFoe, placeUnit, reachableCells, rollInitiativeAll, startCombatNow, turnOrder, unitStats, activeUnit, clearCombatStates, computeRewards, moveLeft, setCondition } from '../../state/combat';
import { ArenaPreview, TerrainLayer, TerrainLegend } from '../combat/terrain';
import { ActionPanel } from '../combat/ActionPanel';
import { useStore } from '../../state/store';

const CELL = 50;
const M = 24; // Rand für die Feldbeschriftung (A, B, C … / 1, 2, 3 …)
const ENEMY_COLORS = ['#c2412f', '#b5562a', '#9a3b5a', '#7d2b1f', '#a3473a'];
const PLAYER_COLORS = ['#c99a45', '#6475d6', '#5f9440', '#8ea2f0'];
const AUTO_KEY = 'eldoria-auto-enemies';

/** Lebenspunkte einer Einheit – bei Spielern immer aus dem Charakterbogen (eine Quelle der Wahrheit). */
function useUnitHp() {
  const c = useCampaign();
  return (u: CombatUnit) => unitStats(c, u);
}

/** Kürzel für Spielfiguren: „Goblin 2“ → „G2“, „Kael Sturmwind“ → „KS“. */
export function tokenLabel(name: string) {
  const words = name.trim().split(/\s+/);
  const num = words.length > 1 && /^\d+$/.test(words[words.length - 1]) ? words.pop()! : '';
  return (words.map((w) => w[0]).join('').slice(0, num ? 1 : 2) + num).toUpperCase();
}

export { turnOrder };

function readAuto() { try { return localStorage.getItem(AUTO_KEY) !== '0'; } catch { return true; } }
function writeAuto(v: boolean) { try { localStorage.setItem(AUTO_KEY, v ? '1' : '0'); } catch { /* egal */ } }

export function CombatPage() {
  const c = useCampaign();
  const [setup, setSetup] = useState(false);
  if (!c.combat) {
    return (
      <div>
        <PageHeader title="Kampf" subtitle="Rundenbasierte Kämpfe auf einem quadratischen Raster (1 Feld = 1,5 m)." />
        <EmptyState icon={<Swords size={36} />} title="Kein laufender Kampf" text="Wähle eine fertige Begegnung oder stelle Arena und Gegner selbst zusammen. Mit „Schnellstart“ wird sofort aufgestellt, Initiative gewürfelt und losgekämpft." action={<button className="btn-primary" onClick={() => setSetup(true)} data-testid="combat-new"><Swords size={18} /> Kampf vorbereiten</button>} />
        <HowTo />
        {setup && <CombatSetup onClose={() => setSetup(false)} />}
      </div>
    );
  }
  return <CombatBoard />;
}

function HowTo() {
  return (
    <Card title="So läuft ein Kampf ab" className="mt-6">
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-parchment-200/80">
        <li><b>Vorbereiten:</b> fertige Begegnung oder eigene Arena (über 40 Schauplätze) mit Gegnern wählen.</li>
        <li><b>Schnellstart:</b> Helden links, Gegner rechts aufgestellt, Initiative gewürfelt – los geht’s.</li>
        <li><b>Bewegen:</b> Figur ziehen oder antippen und Zielfeld wählen. Grüne Felder = in diesem Zug erreichbar (Hindernisse werden umgangen).</li>
        <li><b>Handeln:</b> Pro Zug eine Aktion und eine Bonusaktion, dazu eine Reaktion pro Runde. Ziel antippen, dann in der Aktionsleiste Waffe, Zauber oder Fähigkeit wählen.</li>
        <li><b>Taktik:</b> Bäume und Fässer geben Deckung, Mauern nehmen die Sicht. Wer neben einem Feind wegläuft, kassiert einen Gelegenheitsangriff. In Höhlen braucht ihr Licht.</li>
        <li><b>Gegner:</b> ziehen auf Wunsch automatisch (nächsten Helden suchen, heranrücken, angreifen) – oder per Knopf einzeln.</li>
        <li><b>„Nächster Zug“</b> – nach der letzten Einheit beginnt eine neue Runde.</li>
      </ol>
    </Card>
  );
}

function CombatSetup({ onClose }: { onClose: () => void }) {
  const c = useCampaign();
  const update = useUpdate();
  const toast = useToast();
  const [tab, setTab] = useState<'begegnung' | 'eigen'>('begegnung');
  const dm = useDm();
  const encounters = visibleEncounters(c, dm);
  const [encId, setEncId] = useState(encounters[0].id);
  const [fit, setFit] = useState(true);
  const [name, setName] = useState('');
  const [theme, setTheme] = useState(ARENA_THEMES[0]);
  const [arenaId, setArenaId] = useState(ARENAS[0].id);
  const [players, setPlayers] = useState<string[]>(c.characters.map((ch) => ch.id));
  const [counts, setCounts] = useState<Record<string, number>>({});
  const templates = allEnemyTemplates(c).filter((t) => dm || !t.hidden);
  const enc = encounters.find((e) => e.id === encId) ?? encounters[0];
  const arena = ARENA_BY_ID[tab === 'begegnung' ? enc.arena : arenaId];
  const enemies: EnemyPick[] = tab === 'begegnung' ? (fit && players.length ? scaleEnemies(c, enc.enemies, enc.difficulty, players) : enc.enemies) : Object.entries(counts).filter(([, n]) => n > 0).map(([n, count]) => ({ name: n, count }));
  const total = players.length + enemies.reduce((a, b) => a + b.count, 0);
  const rating = players.length && enemies.length ? rateThreat(threat(c, enemies, players)) : null;
  const dark = isDark(c, arena.id);

  const create = (quick: boolean) => {
    const cb = createCombat(c, { name: name.trim() || (tab === 'begegnung' ? enc.name : arena.name), arena: arena.id, enemies, heroes: players });
    update((d) => { d.combat = cb; });
    if (quick) {
      rollInitiativeAll(false);
      const err = startCombatNow();
      if (err) toast(err, 'warn');
      else {
        const first = turnOrder(useStore.getState().campaign.combat!)[0];
        if (first?.side === 'enemy' && readAuto()) { autoEnemyTurn(first.id); advanceTurn(true); }
      }
    }
    onClose();
  };

  return (
    <Modal open onClose={onClose} title="Kampf vorbereiten" wide footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-secondary" onClick={() => create(false)} disabled={total === 0} data-testid="combat-create"><Swords size={16} /> Nur aufstellen</button><button className="btn-primary" onClick={() => create(true)} disabled={players.length === 0 || enemies.length === 0} data-testid="combat-quickstart"><Zap size={16} /> Schnellstart</button></>}>
      <div className="space-y-4">
        <Tabs tabs={[{ id: 'begegnung', label: 'Fertige Begegnung' }, { id: 'eigen', label: 'Eigene Zusammenstellung' }]} value={tab} onChange={setTab} />
        {tab === 'begegnung' ? (
          <div className="grid gap-2 sm:grid-cols-2" data-testid="encounter-list">
            {encounters.map((e) => (
              <button key={e.id} className={cn('flex gap-3 rounded-xl border p-2 text-left transition', encId === e.id ? 'border-gold-400 bg-gold-500/10' : 'border-gold-700/20 hover:border-gold-600/50')} onClick={() => setEncId(e.id)} data-testid="encounter" data-id={e.id}>
                <ArenaPreview a={ARENA_BY_ID[e.arena]} className="h-14 w-20 shrink-0 rounded-md" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-medium">{e.name} <Badge tone={TONE[e.difficulty]}>{e.difficulty}</Badge></span>
                  <span className="block text-xs text-parchment-200/60">{e.enemies.map((x) => `${x.count}× ${x.name}`).join(', ')} · {ARENA_BY_ID[e.arena].name}</span>
                  <span className="block text-xs text-parchment-200/45">{e.description}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <Field group label="Schauplatz">
              <div className="mb-2 flex flex-wrap gap-1.5">{ARENA_THEMES.map((t) => <button key={t} className={cn('chip', theme === t ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/25 text-parchment-200/70')} onClick={() => { setTheme(t); setArenaId(ARENAS.find((a) => a.theme === t)!.id); }}>{t}</button>)}</div>
              <div className="grid grid-cols-3 gap-2" data-testid="arena-list">
                {ARENAS.filter((a) => a.theme === theme).map((a) => (
                  <button key={a.id} className={cn('rounded-xl border p-1.5 text-left text-xs transition', arenaId === a.id ? 'border-gold-400 bg-gold-500/10' : 'border-gold-700/20 hover:border-gold-600/50')} onClick={() => setArenaId(a.id)} data-testid="arena" data-id={a.id}>
                    <ArenaPreview a={a} className="w-full rounded-md" />
                    <div className="mt-1 truncate font-medium">{a.name}</div>
                    <div className="text-parchment-200/50">{a.cols} × {a.rows} Felder</div>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-parchment-200/55">{arena.description}</p>
            </Field>
            <Field group label="Gegner">
              <div className="grid gap-2 sm:grid-cols-2">
                {templates.map((t) => (
                  <div key={t.name} className="flex items-center gap-3 rounded-xl border border-gold-700/20 px-3 py-2">
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{t.name}</div><div className="text-xs text-parchment-200/55">TP {t.maxHp} · RK {t.ac} · {formatMeters(t.speed)}</div></div>
                    <NumberInput value={counts[t.name] ?? 0} min={0} max={12} compact onChange={(v) => setCounts({ ...counts, [t.name]: v })} ariaLabel={`Anzahl ${t.name}`} />
                  </div>
                ))}
              </div>
            </Field>
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field group label="Helden">
            {c.characters.length === 0 ? <p className="text-sm text-parchment-200/50">Noch keine Helden angelegt.</p> : (
              <div className="flex flex-wrap gap-2">{c.characters.map((ch) => <button key={ch.id} type="button" className={cn('btn-secondary !min-h-[38px]', players.includes(ch.id) && '!border-gold-400 text-gold-300')} onClick={() => setPlayers(players.includes(ch.id) ? players.filter((x) => x !== ch.id) : [...players, ch.id])} aria-pressed={players.includes(ch.id)}>{ch.name}</button>)}</div>
            )}
          </Field>
          <Field label="Bezeichnung (optional)"><input className="input" value={name} placeholder={tab === 'begegnung' ? enc.name : arena.name} onChange={(e) => setName(e.target.value)} /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-gold-700/25 bg-ink-950/40 px-3 py-2 text-sm" data-testid="setup-rating">
          <span className="min-w-0 flex-1">{enemies.length ? enemies.map((e) => `${e.count}× ${e.name}${e.hp ? ' (angeschlagen)' : ''}`).join(', ') : 'Noch keine Gegner gewählt'}</span>
          {rating && <span className="flex items-center gap-1.5">Für eure Gruppe: <Badge tone={TONE[rating]}>{rating}</Badge></span>}
          {tab === 'begegnung' && <label className="flex items-center gap-2 text-xs text-parchment-200/75"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={fit} onChange={(e) => setFit(e.target.checked)} data-testid="fit-party" /> An die Gruppe anpassen</label>}
          {dark && <span className="w-full text-xs text-gold-400">Dort ist es dunkel. {c.light ? `Eure ${c.light.kind} brennt.` : 'Ihr braucht eine Fackel oder Dunkelsicht, sonst seht ihr die Gegner nicht.'}</span>}
        </div>
      </div>
    </Modal>
  );
}

function TokenFace({ ch, ...p }: { ch: Character } & React.SVGProps<SVGImageElement>) {
  return <image href={useFigureRaster(ch, 'head')} {...p} />;
}

const TONE: Record<Difficulty, 'green' | 'gold' | 'red'> = { leicht: 'green', mittel: 'gold', schwer: 'red', tödlich: 'red' };

type Tool = 'move' | 'obstacle' | 'pan';

function CombatBoard() {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const toast = useToast();
  const unitHp = useUnitHp();
  const cb = c.combat!;
  const pz = useRef<PanZoomHandle>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('move');
  const [terrain, setTerrain] = useState<Terrain>('fels');
  const [auto, setAuto] = useState(readAuto);
  const [addOpen, setAddOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);

  const order = turnOrder(cb);
  const active = activeUnit(cb);
  const sel = cb.units.find((u) => u.id === selected);
  const actor = sel ?? active;
  const W = cb.cols * CELL, H = cb.rows * CELL;
  const toGrid = (pt: { x: number; y: number }) => ({ x: pt.x - M, y: pt.y - M });
  const updCombat = (fn: (cbt: Combat) => void) => update((d) => { if (d.combat) fn(d.combat); });

  const tUnit = cb.units.find((u) => u.id === target);
  const targetDown = !!tUnit && unitHp(tUnit).hp <= 0;
  // Ziel automatisch vorschlagen: nächster Gegner der handelnden Einheit (auch wenn das bisherige Ziel fällt)
  useEffect(() => {
    if (!actor) return;
    const t = cb.units.find((u) => u.id === target);
    if (t && t.id !== actor.id && unitHp(t).hp > 0 && isHostile(actor, t)) return;
    setTarget(nearestFoe(c, actor)?.id ?? null);
  }, [actor?.id, targetDown]); // eslint-disable-line react-hooks/exhaustive-deps

  const occupiedByUnit = (x: number, y: number, except?: string) => cb.units.some((u) => u.id !== except && u.x === x && u.y === y && unitHp(u).hp > 0);
  const occupied = (x: number, y: number, except?: string) => occupiedByUnit(x, y, except) || isBlocked(cb, x, y);
  const selSpeed = sel ? unitHp(sel).speed : 0;
  const remaining = sel && sel.x !== null ? (active?.id === sel.id ? moveLeft(c, sel) : cb.started ? 0 : selSpeed) : 0;

  const reachable = useMemo(() => {
    if (!sel || sel.x === null || tool !== 'move') return new Map<string, number>();
    return reachableCells(cb, c, sel, remaining);
  }, [sel, remaining, tool, cb, c]);

  /** Einheit auf ein Feld setzen – mit allen Regeln (belegt, Hindernis, Reichweite). */
  const moveUnit = (u: CombatUnit, cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= cb.cols || cy >= cb.rows) return false;
    if (u.x === cx && u.y === cy) return false;
    if (isBlocked(cb, cx, cy)) { toast('Dort steht ein Hindernis.', 'warn'); return false; }
    if (occupiedByUnit(cx, cy, u.id)) { toast('Dieses Feld ist belegt.', 'warn'); return false; }
    if (u.x === null || u.y === null) { placeUnit(u.id, cx, cy, null); return true; }
    if (cb.started && !cb.loose) {
      if (active?.id !== u.id) { toast(`${u.name} ist nicht am Zug. (Für Korrekturen „Regeln lockern“ aktivieren.)`, 'warn'); return false; }
      const left = moveLeft(c, u);
      const steps = reachableCells(cb, c, u, left).get(`${cx},${cy}`);
      if (steps === undefined) { toast(`Zu weit oder kein freier Weg – noch ${formatMeters(left)} Bewegung übrig. (Für Korrekturen „Regeln lockern“ aktivieren.)`, 'warn'); return false; }
      placeUnit(u.id, cx, cy, steps * SQUARE_METERS);
      return true;
    }
    placeUnit(u.id, cx, cy, null);
    return true;
  };

  const onTap = (raw: { x: number; y: number }) => {
    const pt = toGrid(raw);
    const cx = Math.floor(pt.x / CELL), cy = Math.floor(pt.y / CELL);
    if (cx < 0 || cy < 0 || cx >= cb.cols || cy >= cb.rows) return;
    if (tool === 'obstacle') {
      if (cb.units.some((u) => u.x === cx && u.y === cy)) return;
      updCombat((x) => { const i = x.obstacles.findIndex((o) => o.x === cx && o.y === cy); if (i >= 0) x.obstacles.splice(i, 1); else x.obstacles.push({ x: cx, y: cy, t: terrain }); });
      return;
    }
    const unitThere = cb.units.find((u) => u.x === cx && u.y === cy && shown(u));
    if (unitThere) return tapUnit(unitThere);
    if (!sel || tool !== 'move') { setSelected(null); return; }
    const wasUnplaced = sel.x === null;
    if (moveUnit(sel, cx, cy) && wasUnplaced) setSelected(cb.units.find((u) => u.x === null && u.id !== sel.id)?.id ?? null);
  };

  /** Im Dunkeln sehen die Spieler nur, was Licht oder Dunkelsicht erreicht. */
  function shown(u: CombatUnit) { return dm || u.side !== 'enemy' || !cb.dark || !!u.revealed || (u.x !== null && u.y !== null && litForHeroes(c, cb, u.x, u.y)); }
  const unseen = cb.dark && !dm ? cb.units.filter((u) => u.side === 'enemy' && unitHp(u).hp > 0 && !shown(u)).length : 0;

  /** Im laufenden Kampf macht ein Tipp auf eine andere Einheit sie zum Ziel; sonst wird ausgewählt. */
  const tapUnit = (u: CombatUnit) => {
    if (cb.started && actor && u.id !== actor.id) { setTarget(u.id); return; }
    setSelected(u.id === selected ? null : u.id);
  };

  // Figuren ziehen (Maus und Finger)
  const startDrag = (e: React.PointerEvent, u: CombatUnit) => {
    if (tool !== 'move') return;
    e.stopPropagation();
    const p0 = toGrid(pz.current!.toSvg(e.clientX, e.clientY));
    let moved = false;
    let last = { x: p0.x, y: p0.y };
    const onMove = (ev: PointerEvent) => {
      const p = toGrid(pz.current!.toSvg(ev.clientX, ev.clientY));
      if (!moved && Math.hypot(p.x - p0.x, p.y - p0.y) < CELL * 0.25) return;
      if (!moved) { moved = true; setSelected(u.id); }
      last = p;
      setDrag({ id: u.id, x: p.x, y: p.y });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDrag(null);
      if (!moved) { tapUnit(u); return; }
      moveUnit(u, Math.floor(last.x / CELL), Math.floor(last.y / CELL));
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const rollInitiative = (onlyMissing: boolean) => {
    const res = rollInitiativeAll(onlyMissing);
    if (res.length) toast(`Initiative: ${res.join(', ')}`, 'success');
  };

  const startCombat = () => {
    const err = startCombatNow();
    if (err) return toast(err, 'warn');
    const first = turnOrder(useStore.getState().campaign.combat!)[0];
    setSelected(first?.id ?? null);
    if (first?.side === 'enemy' && auto) { autoEnemyTurn(first.id); setSelected(advanceTurn(true) ?? null); }
  };

  const nextTurn = () => {
    const before = c.characters.filter((h) => h.hp > 0).length;
    const id = advanceTurn(auto) ?? null;
    setSelected(id);
    if (useStore.getState().campaign.characters.filter((h) => h.hp > 0).length < before) sfx('fall');
  };
  useEffect(() => { playAmbience('kampf'); return () => playAmbience(ambienceFor(useStore.getState().campaign)); }, []);

  const removeUnit = (id: string) => {
    const ordBefore = turnOrder(cb);
    const activeId = ordBefore[cb.turnIndex]?.id;
    updCombat((x) => {
      x.units = x.units.filter((u) => u.id !== id);
      const ord = turnOrder(x);
      const ni = activeId && activeId !== id ? ord.findIndex((u) => u.id === activeId) : Math.min(x.turnIndex, Math.max(0, ord.length - 1));
      x.turnIndex = Math.max(0, ni);
    });
    if (selected === id) setSelected(null);
    if (target === id) setTarget(null);
  };

  const enemiesLeft = cb.units.filter((u) => u.side === 'enemy' && unitHp(u).hp > 0).length;
  const heroesLeft = cb.units.filter((u) => u.side !== 'enemy' && unitHp(u).hp > 0).length;
  const unplaced = cb.units.filter((u) => u.x === null);
  const ground = cb.ground ?? '#1d1813';

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="page-title">{cb.name}</h1>
          <div className="text-sm text-parchment-200/60">{cb.started ? <>Runde <b className="text-gold-300" data-testid="combat-round">{cb.round}</b> · am Zug: <b className="text-gold-300" data-testid="active-unit">{active && !shown(active) ? 'etwas im Dunkeln' : active?.name}</b></> : 'Vorbereitung – Einheiten aufstellen und Initiative festlegen'} · {unseen ? 'Zahl der Gegner ungewiss' : `${enemiesLeft} Gegner aktiv`}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!cb.started ? (
            <>
              <button className="btn-secondary" onClick={() => rollInitiative(true)} data-testid="roll-initiative"><Dices size={16} /> Initiative würfeln</button>
              <button className="btn-primary" onClick={startCombat} data-testid="combat-start"><Play size={16} /> Kampf beginnen</button>
            </>
          ) : (
            <button className="btn-primary !min-h-[48px] !px-5" onClick={nextTurn} data-testid="next-turn"><SkipForward size={18} /> Nächster Zug</button>
          )}
          <button className="btn-secondary" onClick={() => setAddOpen(true)} data-testid="add-unit"><Plus size={16} /> Einheit</button>
          <button className="btn-danger" onClick={() => setEndOpen(true)} data-testid="combat-end"><Flag size={16} /> Beenden</button>
        </div>
      </div>

      {cb.started && (enemiesLeft === 0 || heroesLeft === 0) && (
        <div className={cn('mb-3 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3', enemiesLeft === 0 ? 'border-moss-400/50 bg-moss-500/10' : 'border-blood-500/50 bg-blood-600/15')} data-testid="combat-over">
          {enemiesLeft === 0 ? <Trophy className="text-moss-400" /> : <Skull className="text-blood-400" />}
          <div className="flex-1 text-sm">{enemiesLeft === 0 ? 'Alle Gegner sind besiegt!' : 'Alle Helden sind kampfunfähig – jetzt entscheidet der Dungeon Master, was geschieht.'}</div>
          <button className="btn-primary !min-h-[40px]" onClick={() => setEndOpen(true)}><Flag size={15} /> Kampf beenden</button>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {([['move', 'Bewegen', MousePointer2], ['obstacle', 'Gelände', Square], ['pan', 'Ansicht', Hand]] as [Tool, string, typeof Hand][]).map(([t, l, I]) => (
              <button key={t} className={cn('btn-secondary !min-h-[40px] !px-3', tool === t && '!border-gold-400 !bg-gold-500/15 text-gold-300')} onClick={() => setTool(t)} aria-pressed={tool === t}><I size={15} /> {l}</button>
            ))}
            {tool === 'obstacle' && (
              <select className="input !min-h-[40px] !w-auto" value={terrain} onChange={(e) => setTerrain(e.target.value as Terrain)} aria-label="Geländeart">
                {(Object.keys(TERRAIN) as Terrain[]).map((t) => <option key={t} value={t}>{TERRAIN[t].label}</option>)}
              </select>
            )}
            <span className="flex gap-1">
              <button className="btn-icon !h-10 !w-10" aria-label="Hineinzoomen" onClick={() => pz.current?.zoom(0.7)}><ZoomIn size={17} /></button>
              <button className="btn-icon !h-10 !w-10" aria-label="Herauszoomen" onClick={() => pz.current?.zoom(1.4)}><ZoomOut size={17} /></button>
              <button className="btn-icon !h-10 !w-10" aria-label="Ganzes Raster zeigen" onClick={() => pz.current?.fit()}><Maximize size={16} /></button>
            </span>
            <label className="ml-1 flex items-center gap-2 text-xs text-parchment-200/70"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={!!cb.loose} onChange={(e) => updCombat((x) => { x.loose = e.target.checked; })} data-testid="loose-rules" /> Regeln lockern</label>
            <label className="ml-1 flex items-center gap-2 text-xs text-parchment-200/70"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={auto} onChange={(e) => { setAuto(e.target.checked); writeAuto(e.target.checked); }} data-testid="auto-enemies" /> Gegner ziehen automatisch</label>
          </div>
          {sel && (
            <div className="mb-2 rounded-xl border border-gold-600/40 bg-ink-850 px-3 py-2 text-sm">
              <b className="text-gold-300">{sel.name}</b> {sel.x !== null && <>auf <b data-testid="sel-cell">{cellName(sel.x, sel.y)}</b> </>}ausgewählt · {sel.x === null ? 'Tippe auf ein freies Feld, um die Einheit aufzustellen.' : active?.id === sel.id ? `Noch ${formatMeters(remaining)} Bewegung (${Math.floor(remaining / SQUARE_METERS)} Felder) – Figur ziehen oder Feld antippen.` : cb.started ? 'nicht am Zug.' : 'Zum Aufstellen ziehen oder Feld antippen.'}
            </div>
          )}
          <div className="mx-auto max-h-[72vh] w-full" style={{ aspectRatio: `${W + M} / ${H + M}`, maxWidth: `calc(72vh * ${(W + M) / (H + M)})` }}>
          <PanZoom ref={pz} fit="contain" hideControls width={W + M} height={H + M} onTap={tool === 'pan' ? undefined : onTap} minZoomW={CELL * 4} className="h-full w-full rounded-2xl border border-gold-700/30 bg-ink-950">
            {() => (
              <>
                {Array.from({ length: cb.cols }, (_, i) => <text key={`c${i}`} x={M + i * CELL + CELL / 2} y={M / 2 + 5} textAnchor="middle" fontFamily="Inter, sans-serif" fontSize={13} fontWeight={600} fill="#c9b892">{colName(i)}</text>)}
                {Array.from({ length: cb.rows }, (_, i) => <text key={`r${i}`} x={M / 2} y={M + i * CELL + CELL / 2 + 5} textAnchor="middle" fontFamily="Inter, sans-serif" fontSize={13} fontWeight={600} fill="#c9b892">{i + 1}</text>)}
                <g transform={`translate(${M} ${M})`}>
                <rect width={W} height={H} fill={ground} />
                {Array.from({ length: cb.cols + 1 }, (_, i) => <line key={`v${i}`} x1={i * CELL} y1={0} x2={i * CELL} y2={H} stroke="#000" strokeOpacity={0.28} strokeWidth={1} />)}
                {Array.from({ length: cb.rows + 1 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * CELL} x2={W} y2={i * CELL} stroke="#000" strokeOpacity={0.28} strokeWidth={1} />)}
                <TerrainLayer cb={cb} cell={CELL} />
                {cb.dark && Array.from({ length: cb.cols * cb.rows }, (_, i) => { const x = i % cb.cols, y = Math.floor(i / cb.cols); return litForHeroes(c, cb, x, y) ? null : <rect key={`d${i}`} x={x * CELL} y={y * CELL} width={CELL} height={CELL} fill="#050403" opacity={dm ? 0.55 : 0.9} pointerEvents="none" />; })}
                {cb.dark && c.light && <g style={{ mixBlendMode: 'soft-light' }} pointerEvents="none"><defs><radialGradient id="torch"><stop offset="0" stopColor="#ffcf7a" stopOpacity=".95" /><stop offset=".55" stopColor="#ff9a3c" stopOpacity=".45" /><stop offset="1" stopColor="#ff9a3c" stopOpacity="0" /></radialGradient></defs>{cb.units.filter((u) => u.side !== 'enemy' && u.x !== null).map((u) => <circle key={`l${u.id}`} cx={u.x! * CELL + CELL / 2} cy={u.y! * CELL + CELL / 2} r={(LIGHT_BRIGHT * 2 / SQUARE_METERS) * CELL} fill="url(#torch)"><animate attributeName="opacity" values="1;.86;.97;.82;1" dur="2.7s" repeatCount="indefinite" /></circle>)}</g>}
                {[...reachable.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return occupied(x, y, sel?.id) ? null : <rect key={k} data-testid="reachable" x={x * CELL + 3} y={y * CELL + 3} width={CELL - 6} height={CELL - 6} rx={6} fill={active?.id === sel?.id ? 'rgba(143,191,106,0.28)' : 'rgba(201,154,69,0.12)'} pointerEvents="none" />; })}
                {cb.units.filter((u) => u.x !== null && u.y !== null && shown(u)).map((u) => {
                  const st = unitHp(u);
                  const down = st.hp <= 0;
                  const isActive = active?.id === u.id;
                  const isSel = selected === u.id;
                  const isTarget = cb.started && target === u.id && actor?.id !== u.id;
                  const dragging = drag?.id === u.id;
                  const cx = dragging ? drag!.x : u.x! * CELL + CELL / 2, cy = dragging ? drag!.y : u.y! * CELL + CELL / 2;
                  const frac = st.maxHp ? st.hp / st.maxHp : 0;
                  const r = CELL * 0.38;
                  const circ = 2 * Math.PI * (r + 4);
                  const hs = hpState(st.hp, st.maxHp);
                  return (
                    <g key={u.id} data-testid="unit-token" data-name={u.name} data-x={u.x} data-y={u.y} {...(tool === 'move' ? { 'data-drag': '' } : {})} onPointerDown={(e) => startDrag(e, u)} style={{ cursor: tool === 'move' ? 'grab' : 'pointer', touchAction: 'none' }} opacity={dragging ? 0.85 : 1}>
                      {isActive && <circle cx={cx} cy={cy} r={r + 10} fill="none" stroke="#e2bd6a" strokeWidth={3}><animate attributeName="opacity" values="1;0.4;1" dur="1.6s" repeatCount="indefinite" /></circle>}
                      {isTarget && <circle cx={cx} cy={cy} r={r + 9} fill="none" stroke="#e06a5a" strokeWidth={3} strokeDasharray="6 4" data-testid="target-ring" />}
                      <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke="#0e0c0a" strokeWidth={4} />
                      <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke={hs === 'ok' ? '#8fbf6a' : hs === 'angeschlagen' ? '#e2bd6a' : '#e06a5a'} strokeWidth={4} strokeDasharray={`${circ * frac} ${circ}`} transform={`rotate(-90 ${cx} ${cy})`} />
                      <circle cx={cx} cy={cy} r={r} fill={down ? '#3a3128' : u.color} stroke={isSel ? '#fbf5e6' : u.side === 'enemy' ? '#2e0f0a' : '#2e2214'} strokeWidth={isSel ? 3 : 2} />
                      {st.ch ? (
                        <>
                          <clipPath id={`tok-${u.id}`}><circle cx={cx} cy={cy} r={r - 2} /></clipPath>
                          <TokenFace ch={st.ch} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath={`url(#tok-${u.id})`} opacity={down ? 0.5 : 1} pointerEvents="none" />
                        </>
                      ) : <text x={cx} y={cy + 5} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={700} fontSize={14} fill={down ? '#8b7d6b' : '#0e0c0a'} pointerEvents="none">{down ? '✕' : tokenLabel(u.name)}</text>}
                      {!down && st.conditions.length > 0 && <g pointerEvents="none"><circle cx={cx + r * 0.8} cy={cy - r * 0.8} r={7.5} fill={st.conditions.includes('Versteckt') || st.conditions.includes('Unsichtbar') ? '#5f9440' : '#c2412f'} stroke="#0e0c0a" strokeWidth={1.5} /><text x={cx + r * 0.8} y={cy - r * 0.8 + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fontFamily="Inter, sans-serif" fill="#fff">{st.conditions.length > 1 ? st.conditions.length : st.conditions[0][0]}</text></g>}
                    </g>
                  );
                })}
                </g>
              </>
            )}
          </PanZoom>
          </div>
          <TerrainLegend cb={cb} />
          {cb.dark && <p className="mt-2 text-xs text-gold-400" data-testid="dark-hint">{c.light ? `Euer Licht (${c.light.kind}) reicht 12 m weit.` : 'Es ist stockdunkel. Entzündet eine Fackel in der Aktionsleiste.'}{unseen > 0 ? ' Irgendwo in der Finsternis bewegt sich etwas.' : ''}</p>}
          {unplaced.length > 0 && (
            <div className="mt-2 rounded-xl border border-dashed border-gold-700/40 p-3">
              <div className="mb-2 text-xs uppercase tracking-wider text-parchment-200/60">Noch nicht aufgestellt – antippen, dann Feld wählen</div>
              <div className="flex flex-wrap gap-2">
                {unplaced.map((u) => <button key={u.id} className={cn('btn-secondary !min-h-[38px]', selected === u.id && '!border-gold-400 text-gold-300')} onClick={() => { setSelected(u.id); setTool('move'); }} data-testid="unplaced-unit"><span className="h-3 w-3 rounded-full" style={{ background: u.color }} /> {u.name}</button>)}
                <button className="btn-ghost !min-h-[38px]" onClick={() => {
                  updCombat((x) => {
                    const taken = new Set([...x.units.filter((u) => u.x !== null).map((u) => `${u.x},${u.y}`)]);
                    const free = (col: number, row: number) => !taken.has(`${col},${row}`) && !isBlocked(x, col, row);
                    x.units.forEach((u) => {
                      if (u.x !== null) return;
                      const left = u.side !== 'enemy';
                      outer: for (let k = 0; k < x.cols; k++) {
                        const col = left ? 1 + k : x.cols - 2 - k;
                        for (let row = 0; row < x.rows; row++) if (col >= 0 && col < x.cols && free(col, row)) { u.x = col; u.y = row; taken.add(`${col},${row}`); break outer; }
                      }
                    });
                  });
                }}>Automatisch aufstellen</button>
              </div>
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          {actor && <ActionPanel actor={actor} targetId={target} onTarget={setTarget} />}
          <Card title="Initiative-Reihenfolge" bodyClass="p-2">
            <ul className="space-y-1.5" data-testid="initiative-list">
              {[...order, ...cb.units.filter((u) => u.initiative === null)].filter(shown).map((u) => (
                <UnitRow key={u.id} u={u} active={active?.id === u.id} selected={selected === u.id} onSelect={() => setSelected(u.id)} onDamage={(d) => changeUnitHp(u.id, d)} onRemove={() => removeUnit(u.id)} onInit={(v) => updCombat((x) => { const y = x.units.find((z) => z.id === u.id); if (y) y.initiative = v; })} dm={dm} />
              ))}
            </ul>
            {!cb.started && <button className="btn-ghost mt-2 w-full !min-h-[38px] text-xs" onClick={() => rollInitiative(false)}><RotateCcw size={14} /> Alle neu würfeln</button>}
          </Card>
          <Card title="Kampfprotokoll" bodyClass="max-h-64 overflow-y-auto">
            {cb.log.length === 0 ? <p className="text-sm text-parchment-200/50">Noch keine Einträge.</p> : <ul className="space-y-1 text-xs text-parchment-200/75" data-testid="combat-log">{cb.log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
          </Card>
        </div>
      </div>
      {addOpen && <AddUnitDialog onClose={() => setAddOpen(false)} />}
      {endOpen && <EndCombatDialog onClose={() => setEndOpen(false)} />}
    </div>
  );
}

function UnitRow({ u, active, selected, onSelect, onDamage, onRemove, onInit, dm }: { u: CombatUnit; active: boolean; selected: boolean; onSelect: () => void; onDamage: (d: number) => void; onRemove: () => void; onInit: (v: number) => void; dm: boolean }) {
  const unitHp = useUnitHp();
  const st = unitHp(u);
  const [amt, setAmt] = useState('');
  const [showCond, setShowCond] = useState(false);
  const n = parseInt(amt, 10);
  const down = st.hp <= 0;
  const toggleCond = (name: string) => setCondition(u.id, name, !st.conditions.includes(name));
  return (
    <li className={cn('rounded-xl border p-2.5 transition', active ? 'border-gold-400 bg-gold-500/10' : selected ? 'border-parchment-200/40 bg-ink-800' : 'border-gold-700/20 bg-ink-950/40', down && 'opacity-60')} data-testid="unit-row" data-name={u.name}>
      <div className="flex items-center gap-2">
        <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={onSelect}>
          <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: u.color }} />
          <span className="truncate font-medium">{u.name}</span>
          <span className="shrink-0 rounded-md border border-gold-700/30 px-1.5 text-[11px] tabular-nums text-parchment-200/70" data-testid="unit-cell">{cellName(u.x, u.y)}</span>
          {u.side === 'enemy' ? <Badge tone="red">Gegner</Badge> : u.side === 'ally' ? <Badge tone="blue">Verbündet</Badge> : <Badge tone="gold">Held</Badge>}
          {down && (u.side === 'enemy' ? <Skull size={14} className="text-blood-400" /> : <Badge tone="red">0 TP</Badge>)}
        </button>
        <div className="flex items-center gap-1 text-xs text-parchment-200/60" title="Initiative">
          <Dices size={13} />
          <input className="input !min-h-[32px] !w-12 !px-1 text-center text-sm" inputMode="numeric" value={u.initiative ?? ''} placeholder="–" onChange={(e) => { const v = parseInt(e.target.value, 10); if (Number.isFinite(v)) onInit(v); }} aria-label={`Initiative ${u.name}`} />
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-parchment-200/70">
        <span className="flex items-center gap-1"><Shield size={12} /> RK {st.ac}</span>
        <span className="flex items-center gap-1"><Footprints size={12} /> {formatMeters(st.speed)}</span>
        <span className="ml-auto flex items-center gap-1 font-medium tabular-nums text-parchment-100" data-testid="unit-hp"><Heart size={12} className="text-blood-400" /> {st.hp}/{st.maxHp}{st.temp ? ` +${st.temp}` : ''}</span>
      </div>
      <div className="mt-1.5"><HpBar hp={st.hp} maxHp={st.maxHp} tempHp={st.temp} size="sm" /></div>
      {st.conditions.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{st.conditions.map((x) => <Badge key={x} tone="red">{x}</Badge>)}</div>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button className="btn-icon !h-9 !w-9" onClick={() => onDamage(-1)} aria-label={`${u.name}: 1 Schaden`}><Minus size={14} /></button>
        <button className="btn-icon !h-9 !w-9" onClick={() => onDamage(1)} aria-label={`${u.name}: 1 heilen`}><Plus size={14} /></button>
        <input className="input !min-h-[36px] !w-16 text-center" inputMode="numeric" placeholder="Wert" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, ''))} aria-label={`Betrag für ${u.name}`} data-testid="unit-amount" />
        <button className="btn-danger !min-h-[36px] !px-2.5 text-xs" disabled={!(n > 0)} onClick={() => { onDamage(-n); setAmt(''); }} data-testid="unit-damage">Schaden</button>
        <button className="btn-secondary !min-h-[36px] !px-2.5 text-xs text-moss-400" disabled={!(n > 0)} onClick={() => { onDamage(n); setAmt(''); }}>Heilen</button>
        <button className="btn-ghost !min-h-[36px] !px-2 text-xs" onClick={() => setShowCond(!showCond)}>Zustand</button>
        {(dm || u.side !== 'player') && <ConfirmButton className="btn-ghost ml-auto !min-h-[36px] !px-2 text-xs text-parchment-200/50" confirmText="Entfernen?" title={`${u.name} entfernen`} onConfirm={onRemove}><Trash2 size={14} /></ConfirmButton>}
      </div>
      {showCond && <div className="mt-2 flex flex-wrap gap-1">{CONDITIONS.map((cd) => <button key={cd.name} title={cd.info} onClick={() => toggleCond(cd.name)} className={cn('chip', st.conditions.includes(cd.name) ? 'border-blood-500/60 bg-blood-600/25 text-blood-400' : 'border-gold-700/25 text-parchment-200/60')}>{cd.name}</button>)}</div>}
    </li>
  );
}

function AddUnitDialog({ onClose }: { onClose: () => void }) {
  const c = useCampaign();
  const update = useUpdate();
  const cb = c.combat!;
  const templates = allEnemyTemplates(c);
  const [tpl, setTpl] = useState(templates[0]?.name ?? '');
  const [count, setCount] = useState(1);
  const [custom, setCustom] = useState({ name: '', hp: 10, ac: 12, speed: 9, side: 'enemy' as UnitSide });
  const missingHeroes = c.characters.filter((ch) => !cb.units.some((u) => u.characterId === ch.id));
  const add = (units: CombatUnit[]) => { update((d) => { d.combat?.units.push(...units); }); onClose(); };
  return (
    <Modal open onClose={onClose} title="Einheit hinzufügen">
      <div className="space-y-5">
        {templates.length > 0 && (
          <div>
            <div className="label">Aus Vorlage</div>
            <div className="flex flex-wrap gap-2">
              <select className="input !w-auto flex-1" value={tpl} onChange={(e) => setTpl(e.target.value)} aria-label="Gegnervorlage">
                {templates.map((t) => <option key={t.name} value={t.name}>{t.name} (TP {t.maxHp}, RK {t.ac})</option>)}
              </select>
              <NumberInput value={count} min={1} max={20} compact onChange={setCount} ariaLabel="Anzahl" />
              <button className="btn-primary" data-testid="add-from-template" onClick={() => {
                const t = templates.find((x) => x.name === tpl)!;
                const existing = cb.units.filter((u) => u.name.startsWith(t.name)).length;
                add(Array.from({ length: count }, (_, i) => ({ id: uid(), name: count + existing > 1 ? `${t.name} ${existing + i + 1}` : t.name, side: 'enemy' as UnitSide, hp: t.maxHp, maxHp: t.maxHp, ac: t.ac, speed: t.speed, initiative: null, x: null, y: null, conditions: [], movedThisTurn: 0, color: ENEMY_COLORS[(cb.units.length + i) % ENEMY_COLORS.length], initBonus: t.initiativeBonus, attacks: t.attacks, notes: t.notes })));
              }}>Hinzufügen</button>
            </div>
          </div>
        )}
        <div>
          <div className="label">Eigene Einheit</div>
          <div className="grid grid-cols-2 gap-2">
            <input className="input col-span-2" placeholder="Name" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} aria-label="Name der Einheit" />
            <Field label="TP"><NumberInput value={custom.hp} min={1} max={999} compact onChange={(v) => setCustom({ ...custom, hp: v })} ariaLabel="Lebenspunkte" /></Field>
            <Field label="RK"><NumberInput value={custom.ac} min={1} max={30} compact onChange={(v) => setCustom({ ...custom, ac: v })} ariaLabel="Rüstungsklasse" /></Field>
            <Field label="Bewegung (m)"><NumberInput value={custom.speed} min={0} max={36} step={1.5} compact onChange={(v) => setCustom({ ...custom, speed: v })} ariaLabel="Bewegung" /></Field>
            <Field label="Seite"><select className="input" value={custom.side} onChange={(e) => setCustom({ ...custom, side: e.target.value as UnitSide })}><option value="enemy">Gegner</option><option value="ally">Verbündeter</option></select></Field>
          </div>
          <button className="btn-secondary mt-2 w-full" disabled={!custom.name.trim()} onClick={() => add([{ id: uid(), name: custom.name.trim(), side: custom.side, hp: custom.hp, maxHp: custom.hp, ac: custom.ac, speed: custom.speed, initiative: null, x: null, y: null, conditions: [], movedThisTurn: 0, color: custom.side === 'enemy' ? ENEMY_COLORS[cb.units.length % 5] : '#5f9440' }])}>Eigene Einheit hinzufügen</button>
        </div>
        {missingHeroes.length > 0 && (
          <div>
            <div className="label">Helden</div>
            <div className="flex flex-wrap gap-2">{missingHeroes.map((ch, i) => <button key={ch.id} className="btn-secondary" onClick={() => add([{ id: uid(), name: ch.name, side: 'player', characterId: ch.id, hp: ch.hp, maxHp: ch.maxHp, ac: ch.ac, speed: ch.speed, initiative: null, x: null, y: null, conditions: [], movedThisTurn: 0, color: PLAYER_COLORS[i % 4] }])}><Users size={15} /> {ch.name}</button>)}</div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function EndCombatDialog({ onClose }: { onClose: () => void }) {
  const c = useCampaign();
  const update = useUpdate();
  const toast = useToast();
  const cb = c.combat!;
  const [rw] = useState(() => computeRewards(c));
  const won = rw.defeated.length > 0;
  const [take, setTake] = useState(won);
  const [text, setText] = useState(`Kampf „${cb.name}“ nach ${cb.round} Runde(n) beendet.${won ? ` Besiegt: ${rw.defeated.join(', ')}.` : ''}`);
  const end = (journal: boolean) => {
    let up: string[] = [];
    update((d) => {
      const ids = new Set(d.combat?.units.map((u) => u.characterId));
      clearCombatStates(d);
      if (take) {
        d.characters.forEach((h) => { if (ids.has(h.id) && deathState(h) !== 'tot') { h.xp += rw.xpEach; if (levelForXp(h.xp) > h.level) up.push(h.name); } });
        d.partyGold += rw.gold;
        rw.items.forEach((n) => { const e = d.partyInventory.find((i) => i.name === n); if (e) e.quantity++; else { const cat = findCatalog(n); d.partyInventory.push(cat ? itemFromCatalog(cat) : makeItem(n, 'sonstiges', { value: 2, description: 'Beute aus einem Kampf.' })); } });
      }
      if (journal) d.journal.push({ id: uid(), date: new Date().toISOString(), ingameDate: d.ingameDate, title: cb.name, text, important: false, tags: ['Kampf'] });
      d.combat = null;
    });
    if (take) sfx(up.length ? 'aufstieg' : 'sieg');
    toast(up.length ? `${up.join(' und ')} ${up.length > 1 ? 'können' : 'kann'} aufsteigen!` : 'Kampf beendet.', 'success');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Kampf beenden" footer={<><button className="btn-ghost" onClick={onClose}>Weiterkämpfen</button><button className="btn-secondary" onClick={() => end(false)} data-testid="end-no-journal">Ohne Tagebuch</button><button className="btn-primary" onClick={() => end(true)} data-testid="end-journal"><BookOpen size={16} /> Ins Tagebuch</button></>}>
      {won && (
        <div className="mb-3 rounded-xl border border-gold-500/50 bg-gold-500/10 p-3" data-testid="rewards">
          <div className="font-display text-gold-300">Erfahrung und Beute</div>
          <div className="mt-1 text-sm">{rw.xpEach} EP für jeden Helden{rw.gold > 0 && <> · <b>{rw.gold} Gold</b></>}{rw.items.length > 0 && <> · {[...new Set(rw.items)].map((n) => `${rw.items.filter((x) => x === n).length}× ${n}`).join(', ')}</>}</div>
          <label className="mt-2 flex items-center gap-2 text-xs text-parchment-200/75"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={take} onChange={(e) => setTake(e.target.checked)} data-testid="take-rewards" /> Direkt verteilen (Gold und Beute in die Gruppenkasse)</label>
        </div>
      )}
      <p className="mb-3 text-sm text-parchment-200/70">Lebenspunkte bleiben, wie sie sind. Kampfzustände wie „Liegend“ oder „Festgesetzt“ verschwinden.</p>
      <textarea className="input" rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Tagebuchtext" />
    </Modal>
  );
}
