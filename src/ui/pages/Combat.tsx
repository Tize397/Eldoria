import { useMemo, useRef, useState } from 'react';
import { Swords, Plus, Minus, Play, SkipForward, Trash2, Dices, Flag, Shield, Footprints, Heart, Square, Hand, MousePointer2, BookOpen, Skull, RotateCcw, Users } from 'lucide-react';
import type { Combat, CombatUnit, EnemyTemplate, UnitSide } from '../../core/types';
import { gridDistanceMeters, initiative as charInit, SQUARE_METERS, formatMeters, hpState, CONDITIONS, fmtMod } from '../../core/rules';
import { useCampaign, useUpdate, useToast, useDm } from '../../state/store';
import { changeHp, rollAndLog } from '../../state/actions';
import { uid } from '../../core/id';
import { Badge, Card, ConfirmButton, EmptyState, Field, HpBar, Modal, NumberInput, PageHeader, cn } from '../components';
import { PanZoom, type PanZoomHandle } from '../maps/PanZoom';
import { effectiveStats } from '../../core/equipment';
import { figureUrl } from '../figure';

const CELL = 50;
const ENEMY_COLORS = ['#c2412f', '#b5562a', '#9a3b5a', '#7d2b1f', '#a3473a'];
const PLAYER_COLORS = ['#c99a45', '#6475d6', '#5f9440', '#8ea2f0'];

/** Lebenspunkte einer Einheit – bei Spielern immer aus dem Charakterbogen (eine Quelle der Wahrheit). */
function useUnitHp() {
  const c = useCampaign();
  return (u: CombatUnit) => {
    const ch = u.characterId ? c.characters.find((x) => x.id === u.characterId) : undefined;
    return ch ? { hp: ch.hp, maxHp: ch.maxHp, temp: ch.tempHp, conditions: ch.conditions, ac: effectiveStats(ch).ac, speed: effectiveStats(ch).speed, ch } : { hp: u.hp, maxHp: u.maxHp, temp: 0, conditions: u.conditions, ac: u.ac, speed: u.speed, ch: undefined };
  };
}

/** Kürzel für Spielfiguren: „Goblin 2“ → „G2“, „Kael Sturmwind“ → „KS“. */
export function tokenLabel(name: string) {
  const words = name.trim().split(/\s+/);
  const num = words.length > 1 && /^\d+$/.test(words[words.length - 1]) ? words.pop()! : '';
  return (words.map((w) => w[0]).join('').slice(0, num ? 1 : 2) + num).toUpperCase();
}

export function turnOrder(cb: Combat): CombatUnit[] {
  return [...cb.units].filter((u) => u.initiative !== null).sort((a, b) => (b.initiative! - a.initiative!) || (a.side === 'player' ? -1 : 1) || a.name.localeCompare(b.name));
}

export function CombatPage() {
  const c = useCampaign();
  const [setup, setSetup] = useState(false);
  if (!c.combat) {
    return (
      <div>
        <PageHeader title="Kampf" subtitle="Rundenbasierte Kämpfe auf einem quadratischen Raster (1 Feld = 1,5 m)." />
        <EmptyState icon={<Swords size={36} />} title="Kein laufender Kampf" text="Starte einen Kampf, wähle die Gegner aus und würfelt Initiative. Lebenspunkte der Helden werden direkt mit den Charakterbögen abgeglichen." action={<button className="btn-primary" onClick={() => setSetup(true)} data-testid="combat-new"><Swords size={18} /> Kampf vorbereiten</button>} />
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
        <li><b>Vorbereiten:</b> Helden und Gegner auswählen.</li>
        <li><b>Aufstellen:</b> Einheit in der Liste antippen, dann ein Feld auf dem Raster.</li>
        <li><b>Initiative:</b> „Initiative würfeln“ – die Reihenfolge ergibt sich automatisch.</li>
        <li><b>Züge:</b> Die aktive Einheit leuchtet gold. Bewegen: Einheit antippen, dann Zielfeld. Grüne Felder = erreichbar.</li>
        <li><b>Angreifen:</b> Würfeln im Charakterbogen oder Würfelbereich; Schaden hier bei der Einheit abziehen.</li>
        <li><b>„Nächster Zug“</b> – nach der letzten Einheit beginnt eine neue Runde.</li>
      </ol>
    </Card>
  );
}

function CombatSetup({ onClose }: { onClose: () => void }) {
  const c = useCampaign();
  const update = useUpdate();
  const [name, setName] = useState('Kampf');
  const [players, setPlayers] = useState<string[]>(c.characters.map((ch) => ch.id));
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [size, setSize] = useState<[number, number]>([16, 12]);
  const start = () => {
    const units: CombatUnit[] = [];
    players.forEach((pid, i) => {
      const ch = c.characters.find((x) => x.id === pid)!;
      units.push({ id: uid(), name: ch.name, side: 'player', characterId: ch.id, hp: ch.hp, maxHp: ch.maxHp, ac: ch.ac, speed: ch.speed, initiative: null, x: null, y: null, conditions: [], movedThisTurn: 0, color: PLAYER_COLORS[i % PLAYER_COLORS.length] });
    });
    let e = 0;
    c.enemies.forEach((t) => {
      const n = counts[t.id] ?? 0;
      for (let i = 1; i <= n; i++) units.push(enemyFromTemplate(t, n > 1 ? `${t.name} ${i}` : t.name, e++));
    });
    update((d) => {
      d.combat = { id: uid(), name: name.trim() || 'Kampf', cols: size[0], rows: size[1], units, round: 0, turnIndex: 0, started: false, obstacles: [], log: [] };
    });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Kampf vorbereiten" wide footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" onClick={start} disabled={players.length + Object.values(counts).reduce((a, b) => a + b, 0) === 0} data-testid="combat-create"><Swords size={16} /> Kampf anlegen</button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Bezeichnung"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Kampffeld">
            <select className="input" value={size.join('x')} onChange={(e) => setSize(e.target.value.split('x').map(Number) as [number, number])}>
              <option value="10x8">Klein – 10 × 8 Felder</option><option value="16x12">Mittel – 16 × 12 Felder</option><option value="24x16">Groß – 24 × 16 Felder</option>
            </select>
          </Field>
        </div>
        <Field group label="Helden">
          {c.characters.length === 0 ? <p className="text-sm text-parchment-200/50">Noch keine Helden angelegt.</p> : (
            <div className="flex flex-wrap gap-2">{c.characters.map((ch) => <button key={ch.id} type="button" className={cn('btn-secondary', players.includes(ch.id) && '!border-gold-400 text-gold-300')} onClick={() => setPlayers(players.includes(ch.id) ? players.filter((x) => x !== ch.id) : [...players, ch.id])}>{ch.name}</button>)}</div>
          )}
        </Field>
        <Field group label="Gegner (aus den Gegnervorlagen)">
          <div className="space-y-2">
            {c.enemies.map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-xl border border-gold-700/20 px-3 py-2">
                <div className="min-w-0 flex-1"><div className="font-medium">{t.name}</div><div className="text-xs text-parchment-200/55">TP {t.maxHp} · RK {t.ac} · {formatMeters(t.speed)}</div></div>
                <NumberInput value={counts[t.id] ?? 0} min={0} max={20} compact onChange={(v) => setCounts({ ...counts, [t.id]: v })} ariaLabel={`Anzahl ${t.name}`} />
              </div>
            ))}
          </div>
        </Field>
        <p className="text-xs text-parchment-200/50">Weitere Gegnervorlagen kannst du in der Spielleiteransicht anlegen. Während des Kampfes lassen sich jederzeit Gegner hinzufügen.</p>
      </div>
    </Modal>
  );
}

function enemyFromTemplate(t: EnemyTemplate, name: string, idx: number): CombatUnit {
  return { id: uid(), name, side: 'enemy', hp: t.maxHp, maxHp: t.maxHp, ac: t.ac, speed: t.speed, initiative: null, x: null, y: null, conditions: [], movedThisTurn: 0, color: ENEMY_COLORS[idx % ENEMY_COLORS.length], initBonus: t.initiativeBonus };
}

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
  const [tool, setTool] = useState<Tool>('move');
  const [freeMove, setFreeMove] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);

  const order = turnOrder(cb);
  const active = cb.started ? order[cb.turnIndex] : undefined;
  const sel = cb.units.find((u) => u.id === selected);
  const W = cb.cols * CELL, H = cb.rows * CELL;
  const updCombat = (fn: (cbt: Combat) => void) => update((d) => { if (d.combat) fn(d.combat); });
  const log = (t: string) => updCombat((x) => { x.log.unshift(`R${x.round || 0}: ${t}`); if (x.log.length > 100) x.log.length = 100; });

  const occupied = (x: number, y: number, except?: string) => cb.units.some((u) => u.id !== except && u.x === x && u.y === y && unitHp(u).hp > 0) || cb.obstacles.some((o) => o.x === x && o.y === y);
  const selSpeed = sel ? unitHp(sel).speed : 0;
  const remaining = sel && sel.x !== null ? (active?.id === sel.id ? Math.max(0, selSpeed - sel.movedThisTurn) : selSpeed) : 0;

  const reachable = useMemo(() => {
    if (!sel || sel.x === null || sel.y === null || tool !== 'move') return new Set<string>();
    const set = new Set<string>();
    const r = Math.floor(remaining / SQUARE_METERS + 1e-9);
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      const x = sel.x + dx, y = sel.y! + dy;
      if (x >= 0 && y >= 0 && x < cb.cols && y < cb.rows && (dx || dy)) set.add(`${x},${y}`);
    }
    return set;
  }, [sel, remaining, tool, cb.cols, cb.rows]);

  const onTap = (pt: { x: number; y: number }) => {
    const cx = Math.floor(pt.x / CELL), cy = Math.floor(pt.y / CELL);
    if (cx < 0 || cy < 0 || cx >= cb.cols || cy >= cb.rows) return;
    if (tool === 'obstacle') {
      if (cb.units.some((u) => u.x === cx && u.y === cy)) return;
      updCombat((x) => { const i = x.obstacles.findIndex((o) => o.x === cx && o.y === cy); if (i >= 0) x.obstacles.splice(i, 1); else x.obstacles.push({ x: cx, y: cy }); });
      return;
    }
    const unitThere = cb.units.find((u) => u.x === cx && u.y === cy);
    if (unitThere) { setSelected(unitThere.id === selected ? null : unitThere.id); return; }
    if (!sel || tool !== 'move') { setSelected(null); return; }
    if (occupied(cx, cy, sel.id)) return toast('Dieses Feld ist belegt.', 'warn');
    if (sel.x === null || sel.y === null) {
      updCombat((x) => { const u = x.units.find((y) => y.id === sel.id)!; u.x = cx; u.y = cy; });
      // nächste noch nicht aufgestellte Einheit direkt auswählen
      setSelected(cb.units.find((u) => u.x === null && u.id !== sel.id)?.id ?? null);
      return;
    }
    const dist = gridDistanceMeters(sel.x, sel.y, cx, cy);
    const isActive = active?.id === sel.id;
    if (isActive && dist > remaining + 1e-9 && !freeMove) {
      toast(`Zu weit: ${formatMeters(dist)} – noch ${formatMeters(remaining)} Bewegung übrig. (Für Korrekturen „Freie Bewegung“ aktivieren.)`, 'warn');
      return;
    }
    updCombat((x) => { const u = x.units.find((y) => y.id === sel.id)!; u.x = cx; u.y = cy; if (isActive && !freeMove) u.movedThisTurn += dist; });
  };

  const rollInitiative = (onlyMissing: boolean) => {
    const results: string[] = [];
    const inits: Record<string, number> = {};
    cb.units.forEach((u) => {
      if (onlyMissing && u.initiative !== null) return;
      const ch = u.characterId ? c.characters.find((x) => x.id === u.characterId) : undefined;
      const bonus = ch ? charInit(ch) : (u.initBonus ?? 0);
      const r = rollAndLog(`W20${bonus ? fmtMod(bonus) : ''}`, { label: 'Initiative', roller: u.name });
      inits[u.id] = r.total;
      results.push(`${u.name} ${r.total}`);
    });
    updCombat((x) => x.units.forEach((u) => { if (inits[u.id] !== undefined) u.initiative = inits[u.id]; }));
    if (results.length) toast(`Initiative: ${results.join(', ')}`, 'success');
  };

  const startCombat = () => {
    if (cb.units.some((u) => u.initiative === null)) return toast('Bitte zuerst für alle Einheiten Initiative festlegen.', 'warn');
    updCombat((x) => { x.started = true; x.round = 1; x.turnIndex = 0; x.units.forEach((u) => (u.movedThisTurn = 0)); });
    log(`Kampf beginnt. ${order[0]?.name} ist am Zug.`);
  };

  const nextTurn = () => {
    const ord = turnOrder(cb);
    if (!ord.length) return;
    let idx = cb.turnIndex, round = cb.round;
    for (let i = 0; i < ord.length; i++) {
      idx++;
      if (idx >= ord.length) { idx = 0; round++; }
      const u = ord[idx];
      if (u.side === 'player' || unitHp(u).hp > 0) break; // besiegte Gegner überspringen
    }
    const nextId = ord[idx].id;
    updCombat((x) => { x.turnIndex = idx; x.round = round; const u = x.units.find((y) => y.id === nextId); if (u) u.movedThisTurn = 0; });
    setSelected(nextId);
    log(`${ord[idx].name} ist am Zug${round !== cb.round ? ` – Runde ${round}` : ''}.`);
  };

  const unitDamage = (u: CombatUnit, delta: number) => {
    if (u.characterId) changeHp(u.characterId, delta);
    else updCombat((x) => { const y = x.units.find((z) => z.id === u.id); if (y) y.hp = Math.max(0, Math.min(y.maxHp, y.hp + delta)); });
    const after = Math.max(0, Math.min(unitHp(u).maxHp, unitHp(u).hp + delta));
    if (delta < 0 && after === 0) log(`${u.name} ${u.side === 'enemy' ? 'ist besiegt' : 'geht zu Boden'}!`);
  };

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
  };

  const enemiesLeft = cb.units.filter((u) => u.side === 'enemy' && unitHp(u).hp > 0).length;
  const unplaced = cb.units.filter((u) => u.x === null);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="page-title">{cb.name}</h1>
          <div className="text-sm text-parchment-200/60">{cb.started ? <>Runde <b className="text-gold-300" data-testid="combat-round">{cb.round}</b> · am Zug: <b className="text-gold-300" data-testid="active-unit">{active?.name}</b></> : 'Vorbereitung – Einheiten aufstellen und Initiative festlegen'} · {enemiesLeft} Gegner aktiv</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!cb.started ? (
            <>
              <button className="btn-secondary" onClick={() => rollInitiative(true)} data-testid="roll-initiative"><Dices size={16} /> Initiative würfeln</button>
              <button className="btn-primary" onClick={startCombat} data-testid="combat-start"><Play size={16} /> Kampf beginnen</button>
            </>
          ) : (
            <button className="btn-primary !min-h-[48px] !px-5" onClick={nextTurn} data-testid="next-turn"><SkipForward size={18} /> Nächster Zug</button>
          )}
          <button className="btn-secondary" onClick={() => setAddOpen(true)} data-testid="add-unit"><Plus size={16} /> Einheit</button>
          <button className="btn-danger" onClick={() => setEndOpen(true)}><Flag size={16} /> Beenden</button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {([['move', 'Bewegen', MousePointer2], ['obstacle', 'Hindernis', Square], ['pan', 'Ansicht', Hand]] as [Tool, string, typeof Hand][]).map(([t, l, I]) => (
              <button key={t} className={cn('btn-secondary !min-h-[40px] !px-3', tool === t && '!border-gold-400 !bg-gold-500/15 text-gold-300')} onClick={() => setTool(t)} aria-pressed={tool === t}><I size={15} /> {l}</button>
            ))}
            <label className="ml-1 flex items-center gap-2 text-xs text-parchment-200/70"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={freeMove} onChange={(e) => setFreeMove(e.target.checked)} /> Freie Bewegung</label>
          </div>
          {sel && (
            <div className="mb-2 rounded-xl border border-gold-600/40 bg-ink-850 px-3 py-2 text-sm">
              <b className="text-gold-300">{sel.name}</b> ausgewählt · {sel.x === null ? 'Tippe auf ein freies Feld, um die Einheit aufzustellen.' : active?.id === sel.id ? `Noch ${formatMeters(remaining)} Bewegung (${Math.floor(remaining / SQUARE_METERS)} Felder).` : `Bewegung ${formatMeters(selSpeed)} – nicht am Zug (Verschieben = Korrektur).`}
            </div>
          )}
          <PanZoom ref={pz} fit="contain" width={W} height={H} onTap={tool === 'pan' ? undefined : onTap} minZoomW={CELL * 4} className="h-[min(70vh,640px)] min-h-[340px] rounded-2xl border border-gold-700/30 bg-ink-950">
            {() => (
              <>
                <rect width={W} height={H} fill="#1d1813" />
                {Array.from({ length: cb.cols + 1 }, (_, i) => <line key={`v${i}`} x1={i * CELL} y1={0} x2={i * CELL} y2={H} stroke="#3a3128" strokeWidth={1} />)}
                {Array.from({ length: cb.rows + 1 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * CELL} x2={W} y2={i * CELL} stroke="#3a3128" strokeWidth={1} />)}
                {[...reachable].map((k) => { const [x, y] = k.split(',').map(Number); return occupied(x, y, sel?.id) ? null : <rect key={k} x={x * CELL + 2} y={y * CELL + 2} width={CELL - 4} height={CELL - 4} rx={6} fill={active?.id === sel?.id ? 'rgba(143,191,106,0.16)' : 'rgba(201,154,69,0.08)'} />; })}
                {cb.obstacles.map((o) => <g key={`${o.x},${o.y}`}><rect x={o.x * CELL} y={o.y * CELL} width={CELL} height={CELL} fill="#4d4135" /><path d={`M${o.x * CELL} ${o.y * CELL + CELL}L${o.x * CELL + CELL} ${o.y * CELL}`} stroke="#2c251e" strokeWidth={3} /></g>)}
                {cb.units.filter((u) => u.x !== null && u.y !== null).map((u) => {
                  const st = unitHp(u);
                  const down = st.hp <= 0;
                  const isActive = active?.id === u.id;
                  const isSel = selected === u.id;
                  const cx = u.x! * CELL + CELL / 2, cy = u.y! * CELL + CELL / 2;
                  const frac = st.maxHp ? st.hp / st.maxHp : 0;
                  const r = CELL * 0.38;
                  const circ = 2 * Math.PI * (r + 4);
                  const hs = hpState(st.hp, st.maxHp);
                  return (
                    <g key={u.id} data-testid="unit-token" data-name={u.name} data-x={u.x} data-y={u.y} style={{ cursor: 'pointer' }}>
                      {isActive && <circle cx={cx} cy={cy} r={r + 10} fill="none" stroke="#e2bd6a" strokeWidth={3}><animate attributeName="opacity" values="1;0.4;1" dur="1.6s" repeatCount="indefinite" /></circle>}
                      <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke="#0e0c0a" strokeWidth={4} />
                      <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke={hs === 'ok' ? '#8fbf6a' : hs === 'angeschlagen' ? '#e2bd6a' : '#e06a5a'} strokeWidth={4} strokeDasharray={`${circ * frac} ${circ}`} transform={`rotate(-90 ${cx} ${cy})`} />
                      <circle cx={cx} cy={cy} r={r} fill={down ? '#3a3128' : u.color} stroke={isSel ? '#fbf5e6' : u.side === 'enemy' ? '#2e0f0a' : '#2e2214'} strokeWidth={isSel ? 3 : 2} />
                      {st.ch ? (
                        <>
                          <clipPath id={`tok-${u.id}`}><circle cx={cx} cy={cy} r={r - 2} /></clipPath>
                          <image href={figureUrl(st.ch, 'head')} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath={`url(#tok-${u.id})`} opacity={down ? 0.5 : 1} pointerEvents="none" />
                        </>
                      ) : <text x={cx} y={cy + 5} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={700} fontSize={14} fill={down ? '#8b7d6b' : '#0e0c0a'} pointerEvents="none">{down ? '✕' : tokenLabel(u.name)}</text>}
                    </g>
                  );
                })}
              </>
            )}
          </PanZoom>
          {unplaced.length > 0 && (
            <div className="mt-2 rounded-xl border border-dashed border-gold-700/40 p-3">
              <div className="mb-2 text-xs uppercase tracking-wider text-parchment-200/60">Noch nicht aufgestellt – antippen, dann Feld wählen</div>
              <div className="flex flex-wrap gap-2">
                {unplaced.map((u) => <button key={u.id} className={cn('btn-secondary !min-h-[38px]', selected === u.id && '!border-gold-400 text-gold-300')} onClick={() => { setSelected(u.id); setTool('move'); }} data-testid="unplaced-unit"><span className="h-3 w-3 rounded-full" style={{ background: u.color }} /> {u.name}</button>)}
                <button className="btn-ghost !min-h-[38px]" onClick={() => {
                  updCombat((x) => {
                    const taken = new Set([...x.units.filter((u) => u.x !== null).map((u) => `${u.x},${u.y}`), ...x.obstacles.map((o) => `${o.x},${o.y}`)]);
                    let pi = 0, ei = 0;
                    x.units.forEach((u) => {
                      if (u.x !== null) return;
                      const left = u.side !== 'enemy';
                      for (let tries = 0; tries < x.cols * x.rows; tries++) {
                        const n = left ? pi++ : ei++;
                        const col = left ? Math.floor(n / x.rows) + 1 : x.cols - 2 - Math.floor(n / x.rows);
                        const row = (n % x.rows);
                        if (!taken.has(`${col},${row}`)) { u.x = col; u.y = row; taken.add(`${col},${row}`); break; }
                      }
                    });
                  });
                }}>Automatisch aufstellen</button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <Card title="Initiative-Reihenfolge" bodyClass="p-2">
            <ul className="space-y-1.5" data-testid="initiative-list">
              {[...order, ...cb.units.filter((u) => u.initiative === null)].map((u) => (
                <UnitRow key={u.id} u={u} active={active?.id === u.id} selected={selected === u.id} onSelect={() => setSelected(u.id)} onDamage={(d) => unitDamage(u, d)} onRemove={() => removeUnit(u.id)} onInit={(v) => updCombat((x) => { const y = x.units.find((z) => z.id === u.id); if (y) y.initiative = v; })} dm={dm} />
              ))}
            </ul>
            {!cb.started && <button className="btn-ghost mt-2 w-full !min-h-[38px] text-xs" onClick={() => rollInitiative(false)}><RotateCcw size={14} /> Alle neu würfeln</button>}
          </Card>
          <Card title="Kampfprotokoll" bodyClass="max-h-56 overflow-y-auto">
            {cb.log.length === 0 ? <p className="text-sm text-parchment-200/50">Noch keine Einträge.</p> : <ul className="space-y-1 text-xs text-parchment-200/75">{cb.log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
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
  const update = useUpdate();
  const st = unitHp(u);
  const [amt, setAmt] = useState('');
  const [showCond, setShowCond] = useState(false);
  const n = parseInt(amt, 10);
  const down = st.hp <= 0;
  const toggleCond = (name: string) => {
    if (u.characterId) update((d) => { const ch = d.characters.find((x) => x.id === u.characterId); if (ch) ch.conditions = ch.conditions.includes(name) ? ch.conditions.filter((x) => x !== name) : [...ch.conditions, name]; });
    else update((d) => { const x = d.combat?.units.find((y) => y.id === u.id); if (x) x.conditions = x.conditions.includes(name) ? x.conditions.filter((y) => y !== name) : [...x.conditions, name]; });
  };
  return (
    <li className={cn('rounded-xl border p-2.5 transition', active ? 'border-gold-400 bg-gold-500/10' : selected ? 'border-parchment-200/40 bg-ink-800' : 'border-gold-700/20 bg-ink-950/40', down && 'opacity-60')} data-testid="unit-row" data-name={u.name}>
      <div className="flex items-center gap-2">
        <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={onSelect}>
          <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: u.color }} />
          <span className="truncate font-medium">{u.name}</span>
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
  const [tpl, setTpl] = useState(c.enemies[0]?.id ?? '');
  const [count, setCount] = useState(1);
  const [custom, setCustom] = useState({ name: '', hp: 10, ac: 12, speed: 9, side: 'enemy' as UnitSide });
  const missingHeroes = c.characters.filter((ch) => !cb.units.some((u) => u.characterId === ch.id));
  const add = (units: CombatUnit[]) => { update((d) => { d.combat?.units.push(...units); }); onClose(); };
  return (
    <Modal open onClose={onClose} title="Einheit hinzufügen">
      <div className="space-y-5">
        {c.enemies.length > 0 && (
          <div>
            <div className="label">Aus Vorlage</div>
            <div className="flex flex-wrap gap-2">
              <select className="input !w-auto flex-1" value={tpl} onChange={(e) => setTpl(e.target.value)} aria-label="Gegnervorlage">
                {c.enemies.map((t) => <option key={t.id} value={t.id}>{t.name} (TP {t.maxHp}, RK {t.ac})</option>)}
              </select>
              <NumberInput value={count} min={1} max={20} compact onChange={setCount} ariaLabel="Anzahl" />
              <button className="btn-primary" data-testid="add-from-template" onClick={() => {
                const t = c.enemies.find((x) => x.id === tpl)!;
                const existing = cb.units.filter((u) => u.name.startsWith(t.name)).length;
                add(Array.from({ length: count }, (_, i) => enemyFromTemplate(t, count + existing > 1 ? `${t.name} ${existing + i + 1}` : t.name, cb.units.length + i)));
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
  const defeated = cb.units.filter((u) => u.side === 'enemy' && u.hp <= 0).map((u) => u.name);
  const [text, setText] = useState(`Kampf „${cb.name}“ nach ${cb.round} Runde(n) beendet.${defeated.length ? ` Besiegt: ${defeated.join(', ')}.` : ''}`);
  const end = (journal: boolean) => {
    update((d) => {
      if (journal) d.journal.push({ id: uid(), date: new Date().toISOString(), ingameDate: d.ingameDate, title: cb.name, text, important: false, tags: ['Kampf'] });
      d.combat = null;
    });
    toast('Kampf beendet.', 'success');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Kampf beenden" footer={<><button className="btn-ghost" onClick={onClose}>Weiterkämpfen</button><button className="btn-secondary" onClick={() => end(false)} data-testid="end-no-journal">Ohne Eintrag beenden</button><button className="btn-primary" onClick={() => end(true)}><BookOpen size={15} /> Mit Tagebucheintrag</button></>}>
      <p className="mb-3 text-sm text-parchment-200/70">Die Lebenspunkte der Helden sind bereits im Charakterbogen gespeichert. Optional könnt ihr den Kampf im Tagebuch festhalten.</p>
      <textarea className="input" rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Tagebuchtext" />
    </Modal>
  );
}
