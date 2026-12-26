// Lebendige Welt: Zeit, Wetter, Mond, Licht, Uhren, Rasten, Reisen, Rückblick und Klangregler.
import { useEffect, useMemo, useState } from 'react';
import { BedDouble, Clock3, Coffee, Flame, Footprints, Lamp, MapPin, Moon, Play, Square, Swords, Tent, Volume2, VolumeX, AlertTriangle, ScrollText, Sun, Sunrise, Sunset, Cloud, CloudFog, CloudLightning, CloudRain, Snowflake, Minus, Plus, Pause, Trash2, Eye, EyeOff } from 'lucide-react';
import type { Campaign, Clock, MapMarker } from '../core/types';
import { clockText, dateParts, dayPart, DAYPART_LABELS, moon, newClock, weather, WEATHER, type Weather } from '../core/time';
import { PACES, planTrip, REGION_LABELS, safeHere, type Pace, type TravelEvent } from '../core/travel';
import { hitDiceLeft } from '../core/progression';
import { abilityMod } from '../core/rules';
import { createCombat, rateThreat, scaleEnemies, threat } from '../core/encounters';
import { useCampaign, useDm, useStore, useToast, useUpdate } from '../state/store';
import { lightOut, lightUp, longRest, longRestWait, moveClock, passTime, rationsOf, shortRest, travelTo, type RestResult, type TravelResult } from '../state/world';
import { Badge, ConfirmButton, Field, Modal, NumberInput, cn } from './components';
import { navigate } from './router';
import { AMBIENCE_LABELS, playAmbience, sfx, useSound } from './sound';
import { ambienceFor } from './ambience';

const WX: Record<Weather, typeof Sun> = { klar: Sun, wolkig: Cloud, nebel: CloudFog, regen: CloudRain, gewitter: CloudLightning, schnee: Snowflake };

export function WeatherIcon({ c, size = 16 }: { c: Campaign; size?: number }) {
  const w = weather(c);
  const p = dayPart(c.time);
  const I = w !== 'klar' ? WX[w] : p === 'nacht' ? Moon : p === 'morgen' ? Sunrise : p === 'abend' ? Sunset : Sun;
  return <I size={size} />;
}

/** Mondscheibe mit der tatsächlichen Phase. */
export function MoonDisc({ day, size = 18 }: { day: number; size?: number }) {
  const p = (day % 30) / 30; // 0 = Neumond, 0.5 = Vollmond
  const r = 9, k = Math.cos(p * 2 * Math.PI) * r;
  const wax = p <= 0.5;
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" role="img" aria-label={moon({ day, hour: 0 }).name}>
      <circle cx={10} cy={10} r={r} fill="#2c251e" stroke="#7d5a24" strokeWidth={0.8} />
      <path d={`M10,1 A${r},${r} 0 0 ${wax ? 1 : 0} 10,19 A${Math.abs(k)},${r} 0 0 ${(wax ? k > 0 : k <= 0) ? 0 : 1} 10,1Z`} fill="#f0e3bd" />
    </svg>
  );
}

/** Runde Uhr mit Segmenten. */
export function ClockFace({ k, size = 56 }: { k: Pick<Clock, 'segments' | 'filled' | 'kind'>; size?: number }) {
  const r = 24, col = k.kind === 'bedrohung' ? '#c2412f' : '#5f9440';
  const seg = (i: number) => {
    const a0 = (i / k.segments) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / k.segments) * 2 * Math.PI - Math.PI / 2;
    const p = (a: number) => `${(28 + Math.cos(a) * r).toFixed(2)},${(28 + Math.sin(a) * r).toFixed(2)}`;
    return `M28,28 L${p(a0)} A${r},${r} 0 ${k.segments < 3 ? 1 : 0} 1 ${p(a1)}Z`;
  };
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" role="img" aria-label={`${k.filled} von ${k.segments} Abschnitten gefüllt`} className="shrink-0">
      <circle cx={28} cy={28} r={26.5} fill="#14110e" stroke="#a67a32" strokeWidth={1.6} />
      {Array.from({ length: k.segments }, (_, i) => <path key={i} d={seg(i)} fill={i < k.filled ? col : '#2c251e'} stroke="#14110e" strokeWidth={1.8} style={{ transition: 'fill .6s' }} />)}
      <circle cx={28} cy={28} r={3.5} fill="#a67a32" />
    </svg>
  );
}

// ---------- Zeit, Licht, Rast ----------

export function TimeLine() {
  const c = useCampaign();
  const p = dayPart(c.time);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5" data-testid="game-time">
      <span className="inline-flex items-center gap-1"><WeatherIcon c={c} size={14} /> {DAYPART_LABELS[p]}, {clockText(c.time)}</span>
      <span>{WEATHER[weather(c)].label}</span>
    </span>
  );
}

export function WorldControls() {
  const c = useCampaign();
  const toast = useToast();
  const [rest, setRest] = useState(false);
  const mo = moon(c.time);
  const torches = c.partyResources.find((r) => /fackel/i.test(r.name))?.current ?? 0;
  const pass = (h: number) => { const ev = passTime(h); ev.filter((e) => e.kind !== 'tag').forEach((e) => { toast(e.text, 'warn'); if (e.kind === 'uhr') sfx('uhr'); }); };
  const light = (k: 'Fackel' | 'Laterne') => toast(lightUp(k), 'info');
  return (
    <div className="space-y-3" data-testid="world-controls">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-parchment-200/80">
        <span className="flex items-center gap-1.5"><MoonDisc day={dateParts(c.time).day} /> {mo.name}{mo.toFull === 0 ? '' : `, Vollmond in ${mo.toFull} Tagen`}</span>
        {WEATHER[weather(c)].effect && <span className="text-xs text-parchment-200/60">{WEATHER[weather(c)].effect}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary !min-h-[40px] text-sm" onClick={() => pass(1 / 6)}><Clock3 size={15} /> 10 Min.</button>
        <button className="btn-secondary !min-h-[40px] text-sm" onClick={() => pass(1)} data-testid="pass-hour"><Clock3 size={15} /> 1 Stunde</button>
        <button className="btn-primary !min-h-[40px] text-sm" onClick={() => setRest(true)} data-testid="open-rest"><Tent size={15} /> Rasten</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Flame size={15} className={c.light ? 'text-gold-400' : 'text-parchment-200/35'} />
        {c.light ? <><span data-testid="party-light">{c.light.kind} brennt, noch {Math.round(c.light.hoursLeft * 60)} Minuten</span><button className="btn-ghost !min-h-[36px] !px-2 text-xs" onClick={lightOut}>löschen</button></>
          : <><span className="text-parchment-200/55">kein Licht</span><button className="btn-ghost !min-h-[36px] !px-2 text-xs" onClick={() => light('Fackel')} data-testid="light-torch"><Flame size={13} /> Fackel ({torches})</button><button className="btn-ghost !min-h-[36px] !px-2 text-xs" onClick={() => light('Laterne')}><Lamp size={13} /> Laterne</button></>}
      </div>
      {rest && <RestDialog onClose={() => setRest(false)} />}
    </div>
  );
}

export function RestDialog({ onClose }: { onClose: () => void }) {
  const c = useCampaign();
  const [kind, setKind] = useState<'kurz' | 'lang'>('lang');
  const [dice, setDice] = useState<Record<string, number>>({});
  const [watch, setWatch] = useState(true);
  const [res, setRes] = useState<RestResult | null>(null);
  const safe = safeHere(c), wait = longRestWait(c), rations = rationsOf(c);
  const alive = c.characters.filter((h) => h.deathSaves.failures < 3).length;
  const go = () => {
    const r = kind === 'kurz' ? shortRest(dice) : longRest(watch);
    setRes(r);
    sfx('heilung');
    if (kind === 'lang') playAmbience('lager');
    if (r.events.some((e) => e.kind === 'uhr')) sfx('uhr');
  };
  const close = () => { playAmbience(ambienceFor(useStore.getState().campaign)); onClose(); };
  if (res) return (
    <Modal open onClose={close} title={kind === 'kurz' ? 'Kurze Rast' : 'Lange Rast'} footer={<button className="btn-primary" onClick={close} data-testid="rest-close">Weiter geht’s</button>}>
      <div className="space-y-3" data-testid="rest-result">
        <ul className="space-y-1.5 text-sm">{res.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
        {res.events.map((e, i) => <p key={i} className={cn('rounded-xl border px-3 py-2 text-sm', e.kind === 'uhr' ? 'border-blood-500/40 bg-blood-600/10 font-serif text-[16px]' : 'border-gold-700/25 text-parchment-200/70')}>{e.text}</p>)}
        {res.night && <EventCard e={res.night} onFight={close} />}
      </div>
    </Modal>
  );
  return (
    <Modal open onClose={onClose} title="Rasten" footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!c.characters.length || (kind === 'lang' && wait > 0) || !!c.combat?.started} onClick={go} data-testid="rest-go">{kind === 'kurz' ? <><Coffee size={16} /> 1 Stunde rasten</> : <><BedDouble size={16} /> 8 Stunden schlafen</>}</button></>}>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {([['kurz', 'Kurze Rast', '1 Stunde. Trefferwürfel heilen, manche Fähigkeiten kehren zurück.', Coffee], ['lang', 'Lange Rast', '8 Stunden. Volle TP, alle Zauberplätze und Fähigkeiten.', BedDouble]] as const).map(([k, l, h, I]) => (
          <button key={k} className={cn('rounded-xl border p-3 text-left', kind === k ? 'border-gold-400 bg-gold-500/10' : 'border-gold-700/25')} onClick={() => setKind(k)} aria-pressed={kind === k} data-testid={`rest-${k}`}><div className="flex items-center gap-2 font-medium"><I size={16} /> {l}</div><div className="mt-1 text-xs text-parchment-200/60">{h}</div></button>
        ))}
      </div>
      {c.combat?.started && <p className="mb-2 text-sm text-blood-400">Mitten im Kampf kann niemand rasten.</p>}
      {kind === 'kurz' ? (
        <div className="space-y-2">
          {c.characters.map((h) => (
            <div key={h.id} className="flex items-center gap-3 rounded-xl border border-gold-700/20 px-3 py-2">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{h.name}</div><div className="text-xs text-parchment-200/55">{h.hp}/{h.maxHp} TP · {hitDiceLeft(h)} Trefferwürfel (W{h.hitDie}{abilityMod(h.abilities.con) ? `${abilityMod(h.abilities.con) > 0 ? '+' : ''}${abilityMod(h.abilities.con)}` : ''})</div></div>
              <NumberInput value={dice[h.id] ?? 0} min={0} max={hitDiceLeft(h)} compact onChange={(v) => setDice({ ...dice, [h.id]: v })} ariaLabel={`Trefferwürfel für ${h.name}`} />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          {wait > 0 && <p className="text-gold-400" data-testid="rest-wait">Ihr seid noch nicht müde. Die nächste lange Rast wirkt erst in etwa {wait} Stunden.</p>}
          {safe ? <p>Ihr seid hier in Sicherheit und bekommt etwas Warmes zu essen.</p> : <>
            <p className={rations < alive ? 'text-blood-400' : ''}>Im Freien braucht ihr {alive} Rationen (vorhanden: {rations}). Wer hungert, erholt sich nicht.</p>
            <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={watch} onChange={(e) => setWatch(e.target.checked)} /> Abwechselnd Wache halten (seltener böse Überraschungen)</label>
          </>}
        </div>
      )}
    </Modal>
  );
}

// ---------- Ereignisse ----------

const EV_LABEL: Record<TravelEvent['kind'], string> = { fund: 'Fund', begegnung: 'Begegnung', gefahr: 'Gefahr', stimmung: 'Unterwegs' };

export function EventCard({ e, onFight }: { e: TravelEvent; onFight?: () => void }) {
  const dm = useDm();
  const update = useUpdate();
  const c = useCampaign();
  const fight = () => {
    const enemies = scaleEnemies(c, e.encounter!.enemies, 'leicht');
    update((d) => { d.combat = createCombat(d, { name: e.title.replace(/^Nachts im Lager: /, ''), arena: e.encounter!.arena, enemies }); });
    onFight?.();
    navigate('kampf');
  };
  return (
    <div className="parchment px-4 py-3" data-testid="event-card">
      <div className="text-[11px] font-semibold uppercase tracking-widest text-parchment-700">{EV_LABEL[e.kind]}</div>
      <div className="font-display text-lg text-parchment-900">{e.title}</div>
      <p className="mt-1 font-serif text-[17px] leading-snug text-parchment-900">{e.text}</p>
      {dm && <p className="mt-2 rounded-lg bg-arcane-500/20 px-2 py-1 text-xs text-parchment-900">SL: {e.dm}</p>}
      {e.encounter && c.characters.length > 0 && <button className="btn mt-3 !min-h-[40px] border border-parchment-700/40 bg-parchment-900 px-3 text-sm text-parchment-100" onClick={fight} data-testid="event-fight"><Swords size={15} /> Zum Kampf ({rateThreat(threat(c, scaleEnemies(c, e.encounter.enemies, 'leicht')))})</button>}
      <p className="mt-2 text-xs text-parchment-700">Erzählt dem Dungeon Master, was ihr tut. Das Ereignis steht auch im Tagebuch.</p>
    </div>
  );
}

// ---------- Reisen ----------

export function TravelDialog({ to, onClose }: { to: MapMarker; onClose: () => void }) {
  const c = useCampaign();
  const [pace, setPace] = useState<Pace>('normal');
  const [watch, setWatch] = useState(true);
  const [res, setRes] = useState<TravelResult | null>(null);
  const plan = useMemo(() => planTrip(c, to, pace), [c, to, pace]);
  const rations = rationsOf(c);
  const go = () => {
    const r = travelTo(to.id, pace, watch);
    setRes(r);
    sfx('papier');
    if (r?.steps.some((s) => s.kind === 'zeit' && !/neuer Tag|erloschen/.test(s.text))) sfx('uhr');
    playAmbience(ambienceFor(useStore.getState().campaign));
  };
  if (res) return (
    <Modal open onClose={onClose} title={res.arrived ? `Angekommen: ${to.name}` : 'Unterwegs aufgehalten'} footer={<>{!res.arrived && <button className="btn-secondary" onClick={() => setRes(null)} data-testid="travel-continue"><Footprints size={16} /> Weiterreisen</button>}<button className="btn-primary" onClick={onClose} data-testid="travel-close">Schließen</button></>}>
      <ol className="space-y-3" data-testid="travel-log">
        {res.steps.map((s, i) => <li key={i} className="text-sm">{s.event ? <EventCard e={s.event} onFight={onClose} /> : <span className={cn('flex gap-2', s.kind === 'ankunft' ? 'font-display text-lg text-gold-300' : s.kind === 'zeit' && !/neuer Tag|erloschen/.test(s.text) ? 'rounded-xl border border-blood-500/40 bg-blood-600/10 px-3 py-2 font-serif text-[16px]' : 'text-parchment-200/75')}>{s.kind === 'lager' ? <Tent size={16} className="mt-0.5 shrink-0" /> : s.kind === 'ankunft' ? <MapPin size={18} className="mt-0.5 shrink-0" /> : null}{s.text}</span>}</li>)}
      </ol>
    </Modal>
  );
  return (
    <Modal open onClose={onClose} title={`Reise nach ${to.name}`} footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!!c.combat?.started} onClick={go} data-testid="travel-go"><Footprints size={16} /> Aufbrechen</button></>}>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(PACES) as Pace[]).map((p) => <button key={p} className={cn('rounded-xl border p-2.5 text-left', pace === p ? 'border-gold-400 bg-gold-500/10' : 'border-gold-700/25')} onClick={() => setPace(p)} aria-pressed={pace === p}><div className="text-sm font-medium">{PACES[p].label}</div><div className="mt-0.5 text-[11px] leading-snug text-parchment-200/55">{PACES[p].hint}</div></button>)}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm" data-testid="travel-plan">
        <dt className="text-parchment-200/55">Strecke</dt><dd>{plan.km} km {REGION_LABELS[plan.region]}</dd>
        <dt className="text-parchment-200/55">Reisezeit</dt><dd>{plan.hours.toLocaleString('de-DE')} Stunden{plan.camps ? ` und ${plan.camps} ${plan.camps === 1 ? 'Nachtlager' : 'Nachtlager'}` : ''}</dd>
        <dt className="text-parchment-200/55">Wetter</dt><dd>{plan.weather}</dd>
        <dt className="text-parchment-200/55">Rationen</dt><dd className={rations < plan.rations ? 'text-blood-400' : ''}>{plan.rations} nötig, {rations} vorhanden</dd>
      </dl>
      {plan.camps > 0 && <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={watch} onChange={(e) => setWatch(e.target.checked)} /> Nachts Wache halten</label>}
      {rations < plan.rations && <p className="mt-3 flex gap-2 text-sm text-gold-400"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> Zu wenig Proviant. Wer hungrig schläft, ist am Morgen erschöpft.</p>}
      {c.combat?.started && <p className="mt-3 text-sm text-blood-400">Erst den laufenden Kampf beenden.</p>}
    </Modal>
  );
}

// ---------- Uhren ----------

export function ClockList() {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const toast = useToast();
  const [add, setAdd] = useState(false);
  const list = c.clocks.filter((k) => dm || k.visible);
  const set = (id: string, fn: (k: Clock) => void) => update((d) => { const k = d.clocks.find((x) => x.id === id); if (k) fn(k); });
  const move = (id: string, n: number) => { const t = moveClock(id, n); t.forEach((x) => toast(x, 'warn')); if (n > 0) sfx('uhr'); };
  return (
    <div className="space-y-3">
      {list.map((k) => (
        <div key={k.id} className={cn('flex gap-3', !k.visible && 'rounded-xl border border-dashed border-arcane-500/40 p-2')} data-testid="clock" data-name={k.name}>
          <ClockFace k={k} />
          <div className="min-w-0 flex-1">
            <div className="font-medium">{k.name} <span className="text-xs text-parchment-200/50">{k.filled}/{k.segments}{k.paused ? ' · angehalten' : ''}</span></div>
            <p className="text-xs text-parchment-200/60">{k.description}</p>
            {dm && (
              <div className="mt-1.5 text-xs text-arcane-400">
                <p>{k.dmNotes}</p>
                {k.steps[k.filled] && <p className="mt-1">Als Nächstes: {k.steps[k.filled].text || k.steps[k.filled].dm}</p>}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <button className="btn-ghost !min-h-[34px] !px-2" onClick={() => move(k.id, -1)} aria-label={`${k.name} zurückdrehen`}><Minus size={14} /></button>
                  <button className="btn-ghost !min-h-[34px] !px-2" onClick={() => move(k.id, 1)} aria-label={`${k.name} vorrücken`} data-testid="clock-plus"><Plus size={14} /></button>
                  <button className="btn-ghost !min-h-[34px] !px-2" onClick={() => set(k.id, (x) => { x.paused = !x.paused; if (!x.paused && x.everyDays) x.nextDay = c.time.day + x.everyDays; })} aria-label={k.paused ? 'Weiterlaufen lassen' : 'Anhalten'}>{k.paused ? <Play size={14} /> : <Pause size={14} />}</button>
                  <button className="btn-ghost !min-h-[34px] !px-2" onClick={() => set(k.id, (x) => { x.visible = !x.visible; })} aria-label={k.visible ? 'Verbergen' : 'Den Spielern zeigen'}>{k.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                  <ConfirmButton className="btn-ghost !min-h-[34px] !px-2" confirmText="Löschen?" title="Uhr löschen" onConfirm={() => update((d) => { d.clocks = d.clocks.filter((x) => x.id !== k.id); })}><Trash2 size={14} /></ConfirmButton>
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
      {!list.length && <p className="text-sm text-parchment-200/50">Noch keine Uhr läuft.</p>}
      {dm && <button className="btn-secondary !min-h-[38px] text-xs" onClick={() => setAdd(true)}><Plus size={14} /> Neue Uhr</button>}
      {add && <ClockEditor onClose={() => setAdd(false)} />}
    </div>
  );
}

function ClockEditor({ onClose }: { onClose: () => void }) {
  const c = useCampaign();
  const update = useUpdate();
  const [name, setName] = useState('');
  const [seg, setSeg] = useState(6);
  const [days, setDays] = useState(0);
  const [kind, setKind] = useState<Clock['kind']>('bedrohung');
  const [visible, setVisible] = useState(true);
  const [desc, setDesc] = useState('');
  const save = () => { update((d) => { d.clocks.push(newClock({ name: name.trim(), segments: seg, everyDays: days || undefined, nextDay: days ? c.time.day + days : undefined, kind, visible, description: desc })); }); onClose(); };
  return (
    <Modal open onClose={onClose} title="Neue Uhr" footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!name.trim()} onClick={save}>Anlegen</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Beschreibung" className="sm:col-span-2"><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <Field label="Abschnitte"><NumberInput value={seg} min={2} max={12} compact onChange={setSeg} ariaLabel="Abschnitte" /></Field>
        <Field label="Rückt vor alle … Tage" hint="0 = nur von Hand"><NumberInput value={days} min={0} max={60} compact onChange={setDays} ariaLabel="Tage" /></Field>
        <Field label="Art"><select className="input" value={kind} onChange={(e) => setKind(e.target.value as Clock['kind'])}><option value="bedrohung">Bedrohung</option><option value="fortschritt">Fortschritt</option></select></Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Spieler sehen die Uhr</label>
      </div>
    </Modal>
  );
}

// ---------- Rückblick ----------

const RECAP_HOURS = 4;

export function recapText(c: Campaign): string[] {
  const last = [...c.journal].sort((a, b) => a.date.localeCompare(b.date)).slice(-5);
  const loc = c.maps.flatMap((m) => m.markers).find((m) => m.id === c.party.locationId);
  const quest = c.quests.find((q) => q.isMain && q.status === 'aktiv');
  const names = c.characters.filter((h) => h.deathSaves.failures < 3).map((h) => h.name);
  const hint = quest?.hints.split('\n').map((x) => x.trim()).filter(Boolean).slice(-1)[0];
  return [
    ...last.map((j) => j.text),
    `Es ist ${DAYPART_LABELS[dayPart(c.time)].toLowerCase() === 'nacht' ? 'Nacht' : DAYPART_LABELS[dayPart(c.time)]} am ${c.ingameDate}, ${WEATHER[weather(c)].label}. ${names.length ? names.join(' und ') : 'Eure Helden'} ${names.length === 1 ? 'ist' : 'sind'} ${loc ? `bei ${loc.name}` : 'unterwegs'}.`,
    ...(quest ? [`Noch immer offen: ${quest.title}.${hint ? ` Eure letzte Spur: ${hint}` : ''}`] : []),
  ];
}

/** „Was bisher geschah“ – erscheint von selbst, wenn die letzte Sitzung einige Stunden her ist. */
export function Recap({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useCampaign();
  const [talking, setTalking] = useState(false);
  const canTalk = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const lines = useMemo(() => (open ? recapText(c) : []), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = () => { if (canTalk) window.speechSynthesis.cancel(); setTalking(false); };
  const talk = () => {
    if (talking) return stop();
    const u = new SpeechSynthesisUtterance(lines.join(' '));
    u.lang = 'de-DE'; u.rate = 0.92; u.pitch = 0.85;
    const v = window.speechSynthesis.getVoices().find((x) => x.lang.startsWith('de'));
    if (v) u.voice = v;
    u.onend = () => setTalking(false);
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); setTalking(true);
  };
  if (!open) return null;
  const close = () => { stop(); onClose(); };
  return (
    <Modal open onClose={close} title="Was bisher geschah" footer={<>{canTalk && <button className="btn-ghost" onClick={talk}>{talking ? <><Square size={15} /> Stopp</> : <><Play size={15} /> Vorlesen</>}</button>}<button className="btn-primary" onClick={close} data-testid="recap-close">Das Abenteuer geht weiter</button></>}>
      <div className="parchment px-5 py-4" data-testid="recap">
        {lines.map((l, i) => <p key={i} className={cn('mb-3 font-serif text-[18px] leading-relaxed text-parchment-900 animate-fadein last:mb-0', i === 0 && 'first-letter:float-left first-letter:mr-1.5 first-letter:font-display first-letter:text-4xl first-letter:leading-none')} style={{ animationDelay: `${i * 0.35}s`, animationFillMode: 'both' }}>{l}</p>)}
      </div>
    </Modal>
  );
}

export function useRecap(): [boolean, (v: boolean) => void] {
  const c = useCampaign();
  const update = useUpdate();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const last = c.lastPlayed ? Date.parse(c.lastPlayed) : 0;
    if (last && Date.now() - last > RECAP_HOURS * 3600 * 1000 && c.journal.length > 1 && !c.combat) setOpen(true);
    const mark = () => update((d) => { d.lastPlayed = new Date().toISOString(); });
    mark();
    const id = window.setInterval(mark, 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [open, setOpen];
}

// ---------- Klang ----------

export function SoundButton({ compact }: { compact?: boolean }) {
  const s = useSound();
  const c = useCampaign();
  const [open, setOpen] = useState(false);
  const on = s.effects || s.ambience;
  const scene = ambienceFor(c);
  useEffect(() => { if (s.ambience) playAmbience(scene); }, [scene, s.ambience]);
  return (
    <>
      <button className={compact ? 'btn-icon !h-10 !w-10' : 'btn-secondary w-full !min-h-[40px] justify-start text-xs'} onClick={() => setOpen(true)} aria-label="Klang einstellen" data-testid="sound-open">{on ? <Volume2 size={17} className="text-gold-300" /> : <VolumeX size={17} />}{!compact && (on ? 'Klang an' : 'Klang aus')}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Klang" footer={<button className="btn-primary" onClick={() => setOpen(false)}>Fertig</button>}>
        <div className="space-y-4 text-sm">
          <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={s.ambience} onChange={(e) => s.set({ ambience: e.target.checked })} data-testid="sound-ambience" /> <span>Geräuschkulisse <span className="block text-xs text-parchment-200/55">passend zu Ort, Wetter und Tageszeit, gerade: {AMBIENCE_LABELS[scene]}</span></span></label>
          <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={s.effects} onChange={(e) => { s.set({ effects: e.target.checked }); if (e.target.checked) window.setTimeout(() => sfx('wurf'), 50); }} data-testid="sound-effects" /> <span>Effekte <span className="block text-xs text-parchment-200/55">Würfel, Treffer, Heilung, Siegel und Uhren</span></span></label>
          <label className="block">Lautstärke<input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => s.set({ volume: parseFloat(e.target.value) })} className="mt-1 w-full accent-gold-500" aria-label="Lautstärke" /></label>
          <p className="text-xs text-parchment-200/55">Tipp: Sprecht ihr nebenbei mit Claude, stellt die Kulisse leise. Sonst hört das Mikrofon mit.</p>
        </div>
      </Modal>
    </>
  );
}

export const RecapButton = ({ onClick }: { onClick: () => void }) => <button className="btn !min-h-[38px] border border-parchment-700/40 bg-parchment-900/10 px-3 text-sm text-parchment-900 hover:bg-parchment-900/20" onClick={onClick} data-testid="recap-open"><ScrollText size={15} /> Was bisher geschah</button>;
export { Badge };
