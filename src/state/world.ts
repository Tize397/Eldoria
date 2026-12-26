// Spielwelt-Aktionen: Zeit, Reisen, Rasten, Licht, Uhren, Fundstücke. Jede Aktion meldet, was geschehen ist.
import { useStore } from './store';
import type { Campaign, Character, MapMarker } from '../core/types';
import { absHour, advance, dayPart, formatDate, tickClock, type TimeEvent } from '../core/time';
import { campEvent, planTrip, regionOf, safeHere, travelEvent, type Pace, type TravelEvent, type TripPlan } from '../core/travel';
import { applyLongRest, applyShortRest, hitDiceLeft } from '../core/progression';
import { abilityMod } from '../core/rules';
import { roll } from '../core/dice';
import { uid } from '../core/id';

const camp = () => useStore.getState().campaign;
const update = (fn: (c: Campaign) => void) => useStore.getState().update(fn);

export function passTime(hours: number): TimeEvent[] {
  let ev: TimeEvent[] = [];
  update((c) => { ev = advance(c, hours); });
  return ev;
}

// ---------- Vorräte ----------

const RATION = /ration|proviant/i;
const isRation = (n: string) => RATION.test(n);

export function rationsOf(c: Campaign): number {
  const list = [...c.partyInventory, ...c.characters.flatMap((h) => h.inventory)];
  return c.partyResources.filter((r) => isRation(r.name)).reduce((s, r) => s + r.current, 0) + list.filter((i) => isRation(i.name)).reduce((s, i) => s + i.quantity, 0);
}

/** Verbraucht Rationen aus Vorrat und Rucksäcken; liefert, wie viele wirklich da waren. */
function eat(c: Campaign, n: number): number {
  let left = n;
  c.partyResources.filter((r) => isRation(r.name)).forEach((r) => { const t = Math.min(left, r.current); r.current -= t; left -= t; });
  [c.partyInventory, ...c.characters.map((h) => h.inventory)].forEach((inv) => {
    inv.filter((i) => isRation(i.name)).forEach((i) => { const t = Math.min(left, i.quantity); i.quantity -= t; left -= t; });
    for (let k = inv.length - 1; k >= 0; k--) if (isRation(inv[k].name) && inv[k].quantity <= 0) inv.splice(k, 1);
  });
  return n - left;
}

// ---------- Rasten ----------

/** Eine lange Rast hilft nur einmal in 24 Stunden. */
export function longRestWait(c: Campaign): number {
  return Math.max(0, Math.ceil(16 - (absHour(c.time) - c.lastLongRest)));
}

export interface RestResult { lines: string[]; events: TimeEvent[]; night: TravelEvent | null }

export function longRest(watch: boolean): RestResult {
  const lines: string[] = [];
  let events: TimeEvent[] = [];
  let night: TravelEvent | null = null;
  update((c) => {
    const alive = c.characters.filter((h) => h.deathSaves.failures < 3);
    const safe = safeHere(c);
    const need = safe ? 0 : alive.length;
    const got = eat(c, need);
    if (!safe) {
      const world = c.maps.find((m) => m.id === c.activeWorldMapId)!;
      const here = world.markers.find((m) => m.id === c.party.locationId);
      night = campEvent(here ? regionOf(undefined, here) : 'wildnis', watch, Math.random);
    }
    events = advance(c, 8);
    alive.forEach((h, i) => lines.push(applyLongRest(h, i < got || safe)));
    if (need) lines.push(got === need ? `${need} Rationen verbraucht.` : `Nur ${got} von ${need} Rationen vorhanden!`);
    if (safe) lines.push('Ihr schlaft sicher und bekommt etwas Warmes zu essen.');
    c.lastLongRest = absHour(c.time);
  });
  return { lines, events, night };
}

/** Kurze Rast: 1 Stunde; je Held die gewählte Zahl Trefferwürfel. */
export function shortRest(dice: Record<string, number>): RestResult {
  const lines: string[] = [];
  let events: TimeEvent[] = [];
  const healed: Record<string, { n: number; total: number }> = {};
  camp().characters.forEach((h) => {
    const n = Math.min(dice[h.id] ?? 0, hitDiceLeft(h));
    if (n > 0) {
      const mod = abilityMod(h.abilities.con) * n;
      const r = roll(`${n}W${h.hitDie}${mod ? (mod > 0 ? `+${mod}` : String(mod)) : ''}`, { label: 'Trefferwürfel (kurze Rast)', roller: h.name });
      update((c) => { c.diceLog.unshift(r); });
      healed[h.id] = { n, total: Math.max(n, r.total) };
    } else healed[h.id] = { n: 0, total: 0 };
  });
  update((c) => {
    events = advance(c, 1);
    c.characters.forEach((h) => lines.push(applyShortRest(h, healed[h.id]?.n ?? 0, healed[h.id]?.total ?? 0)));
  });
  return { lines, events, night: null };
}

// ---------- Reisen ----------

export interface TravelStep { kind: 'zeit' | 'lager' | 'ereignis' | 'ankunft'; text: string; event?: TravelEvent }
export interface TravelResult { plan: TripPlan; steps: TravelStep[]; arrived: boolean; stoppedBy?: TravelEvent }

/**
 * Reist zu einem Ort auf der Weltkarte. Bei einer Gefahr hält die Gruppe unterwegs an:
 * die Position liegt dann auf der Strecke, und die Reise lässt sich danach fortsetzen.
 */
export function travelTo(markerId: string, pace: Pace, watch: boolean, rnd: () => number = Math.random): TravelResult | null {
  const c0 = camp();
  const world = c0.maps.find((m) => m.id === c0.activeWorldMapId)!;
  const to = world.markers.find((m) => m.id === markerId);
  if (!to) return null;
  const plan = planTrip(c0, to, pace);
  const steps: TravelStep[] = [];
  let stoppedBy: TravelEvent | undefined;
  update((c) => {
    const p0 = startPoint(c);
    const used: string[] = [];
    let done = 0, marched = 0;
    const LEG = 4;
    while (done < plan.hours - 1e-9 && !stoppedBy) {
      const late = c.time.hour >= 22 || c.time.hour < 5;
      if (marched >= 8 - 1e-9 || (late && plan.hours - done > 2)) {
        const alive = c.characters.filter((h) => h.deathSaves.failures < 3);
        const got = eat(c, alive.length);
        const night = campEvent(plan.region, watch, rnd);
        advance(c, 8).forEach((e) => steps.push({ kind: 'zeit', text: e.text }));
        if (night) { steps.push({ kind: 'lager', text: 'Ihr schlagt ein Lager auf.' }); stoppedBy = night; steps.push({ kind: 'ereignis', text: night.text, event: night }); break; }
        alive.forEach((h, i) => applyLongRest(h, i < got));
        c.lastLongRest = absHour(c.time);
        steps.push({ kind: 'lager', text: got === alive.length ? `Nachtlager: ${got} Rationen, alle ausgeruht.` : `Nachtlager: nur ${got} von ${alive.length} Rationen. Wer hungert, ist erschöpft.` });
        marched = 0;
        continue;
      }
      const leg = Math.min(LEG, plan.hours - done, 8 - marched);
      advance(c, leg).forEach((e) => steps.push({ kind: 'zeit', text: e.text }));
      done += leg; marched += leg;
      const f = done / plan.hours;
      c.party = { mapId: world.id, x: Math.round(p0.x + (to.x - p0.x) * f), y: Math.round(p0.y + (to.y - p0.y) * f), locationId: undefined };
      if (done < plan.hours - 1e-9 || plan.hours >= 2) {
        const ev = travelEvent(plan.region, pace, dayPart(c.time) === 'nacht', rnd, used);
        if (ev && done < plan.hours - 1e-9 + (ev.kind === 'gefahr' ? 0 : 1)) {
          used.push(ev.title);
          steps.push({ kind: 'ereignis', text: ev.text, event: ev });
          c.journal.push({ id: uid(), date: new Date().toISOString(), ingameDate: c.ingameDate, title: ev.title, text: ev.text, important: false, tags: ['Reise'] });
          if (ev.kind !== 'stimmung') stoppedBy = ev;
        }
      }
    }
    if (done >= plan.hours - 1e-9 && !(stoppedBy && stoppedBy.kind === 'gefahr')) {
      const mk = c.maps.find((m) => m.id === world.id)!.markers.find((m) => m.id === markerId)!;
      c.party = { mapId: world.id, x: mk.x, y: mk.y, locationId: mk.id };
      const fresh = !mk.discovered;
      mk.discovered = true;
      steps.push({ kind: 'ankunft', text: `${mk.name} erreicht${fresh ? ' – neu entdeckt!' : ''}.` });
      stoppedBy = undefined;
    }
  });
  return { plan, steps, arrived: !!steps.find((s) => s.kind === 'ankunft'), stoppedBy };
}

function startPoint(c: Campaign) {
  if (c.party.mapId === c.activeWorldMapId) return { x: c.party.x, y: c.party.y };
  const world = c.maps.find((m) => m.id === c.activeWorldMapId)!;
  let loc = c.maps.find((m) => m.id === c.party.mapId)?.parentLocationId;
  for (let i = 0; i < 6 && loc; i++) {
    const w = world.markers.find((m) => m.id === loc);
    if (w) return { x: w.x, y: w.y };
    loc = c.maps.find((m) => m.markers.some((x) => x.id === loc))?.parentLocationId;
  }
  return { x: world.width / 2, y: world.height / 2 };
}

/** Ort auf einer Detailkarte betreten: kostet nur Minuten. */
export function walkTo(mapId: string, m: MapMarker): TimeEvent[] {
  let ev: TimeEvent[] = [];
  update((c) => { c.party = { mapId, x: m.x, y: m.y, locationId: m.id }; ev = advance(c, 1 / 6); });
  return ev;
}

// ---------- Licht ----------

export function lightUp(kind: 'Fackel' | 'Laterne'): string {
  const c = camp();
  if (kind === 'Fackel') {
    const r = c.partyResources.find((x) => /fackel/i.test(x.name));
    if (!r || r.current < 1) return 'Keine Fackeln mehr im Vorrat.';
    update((d) => { d.partyResources.find((x) => x.id === r.id)!.current--; d.light = { kind, hoursLeft: 1 }; });
    return 'Die Fackel brennt. Sie hält etwa eine Stunde.';
  }
  const all = [...c.partyInventory, ...c.characters.flatMap((h) => h.inventory)];
  if (!all.some((i) => /laterne/i.test(i.name))) return 'Ihr habt keine Laterne.';
  if (!all.some((i) => /lampenöl/i.test(i.name))) return 'Für die Laterne fehlt Lampenöl.';
  update((d) => {
    for (const inv of [d.partyInventory, ...d.characters.map((h) => h.inventory)]) {
      const i = inv.find((x) => /lampenöl/i.test(x.name));
      if (i) { i.quantity--; if (i.quantity <= 0) inv.splice(inv.indexOf(i), 1); break; }
    }
    d.light = { kind, hoursLeft: 6 };
  });
  return 'Die Laterne brennt. Eine Füllung hält sechs Stunden.';
}

export const lightOut = () => update((c) => { c.light = null; });

// ---------- Uhren & Fundstücke ----------

export function moveClock(id: string, n: number): string[] {
  let out: string[] = [];
  update((c) => { const k = c.clocks.find((x) => x.id === id); if (k) out = tickClock(c, k, n); });
  return out;
}

export function giveHandout(id: string, found: boolean) {
  update((c) => { const h = c.handouts.find((x) => x.id === id); if (h) { h.found = found; h.foundOn = found ? formatDate(c.time) : undefined; } });
}
export const breakSeal = (id: string) => update((c) => { const h = c.handouts.find((x) => x.id === id); if (h) h.sealed = false; });

export const setHeroPoint = (id: string, on: boolean) => update((c) => { const h = c.characters.find((x: Character) => x.id === id); if (h) h.heroPoint = on; });
