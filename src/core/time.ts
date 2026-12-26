// Spielzeit: Kalender, Tageszeit, Mond, Wetter, Licht und Uhren. Reine Funktionen (außer `advance`, das den Stand verändert).
import type { Campaign, Clock, GameTime } from './types';
import { uid } from './id';

export const MONTHS = ['Frostmond', 'Hornung', 'Lenzmond', 'Ostermond', 'Wonnemond', 'Brachmond', 'Heumond', 'Erntemond', 'Herbstmond', 'Weinmond', 'Nebelmond', 'Julmond'];
export const MONTH_DAYS = 30;
export const START_YEAR = 1042;

/** 3. Tag des Erntemonds, kurz vor Abend. */
export const START_TIME: GameTime = { day: 7 * MONTH_DAYS + 3, hour: 17 };

export function dateParts(t: GameTime) {
  const d = t.day - 1;
  const year = START_YEAR + Math.floor(d / (MONTHS.length * MONTH_DAYS));
  const doy = ((d % (MONTHS.length * MONTH_DAYS)) + MONTHS.length * MONTH_DAYS) % (MONTHS.length * MONTH_DAYS);
  return { day: (doy % MONTH_DAYS) + 1, month: Math.floor(doy / MONTH_DAYS), year };
}

export function formatDate(t: GameTime): string {
  const p = dateParts(t);
  return `${p.day}. Tag des ${MONTHS[p.month]}s`;
}

export function clockText(t: GameTime): string {
  const m = Math.round(t.hour * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} Uhr`;
}

export type DayPart = 'nacht' | 'morgen' | 'tag' | 'abend';
export function dayPart(t: GameTime): DayPart {
  const h = t.hour;
  return h < 5.5 || h >= 21 ? 'nacht' : h < 9 ? 'morgen' : h < 18 ? 'tag' : 'abend';
}
export const DAYPART_LABELS: Record<DayPart, string> = { nacht: 'Nacht', morgen: 'Morgen', tag: 'Tag', abend: 'Abend' };

/** Liest „5. Tag des Erntemonds“ (optional mit Jahr) zurück in einen fortlaufenden Tag. */
export function parseDate(s: string, now: GameTime): number | null {
  const m = s.match(/(\d{1,2})\.\s*(?:Tag\s*(?:des|im)\s*)?([A-Za-zäöüÄÖÜ]+)/);
  if (!m) return null;
  const name = m[2].toLowerCase().replace(/s$/, '');
  const mi = MONTHS.findIndex((x) => x.toLowerCase().replace(/s$/, '') === name);
  const d = parseInt(m[1], 10);
  if (mi < 0 || d < 1 || d > MONTH_DAYS) return null;
  const { year } = dateParts(now);
  return (year - START_YEAR) * MONTHS.length * MONTH_DAYS + mi * MONTH_DAYS + d;
}

// ---------- Mond (30-Tage-Zyklus, Vollmond am 15.) ----------

export function moon(t: GameTime): { name: string; light: number; toFull: number } {
  const d = dateParts(t).day;
  const toFull = (15 - d + MONTH_DAYS) % MONTH_DAYS;
  const light = 1 - Math.abs(d - 15) / 15;
  const name = d === 15 ? 'Vollmond' : d === 30 ? 'Neumond' : d < 7 ? 'zunehmende Sichel' : d < 9 ? 'Halbmond (zunehmend)' : d < 15 ? 'zunehmender Mond' : d < 22 ? 'abnehmender Mond' : d < 24 ? 'Halbmond (abnehmend)' : 'abnehmende Sichel';
  return { name, light, toFull };
}

// ---------- Wetter: aus Startwert und Tag berechnet, bleibt also bei jedem Laden gleich ----------

export type Weather = 'klar' | 'wolkig' | 'nebel' | 'regen' | 'gewitter' | 'schnee';
export const WEATHER: Record<Weather, { label: string; slow: number; effect: string }> = {
  klar: { label: 'klarer Himmel', slow: 1, effect: '' },
  wolkig: { label: 'bewölkt', slow: 1, effect: '' },
  nebel: { label: 'Nebel', slow: 1.15, effect: 'Wahrnehmung auf Sicht mit Nachteil, Schleichen fällt leichter.' },
  regen: { label: 'Regen', slow: 1.25, effect: 'Spuren verwischen, Wahrnehmung auf Gehör mit Nachteil.' },
  gewitter: { label: 'Gewitter', slow: 1.5, effect: 'Reisen ist mühsam, Fackeln erlöschen im Freien.' },
  schnee: { label: 'Schneefall', slow: 1.5, effect: 'Spuren sind deutlich, Reisen ist mühsam.' },
};

export function rand(seed: number): () => number {
  let s = seed | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function weather(c: Pick<Campaign, 'weatherSeed' | 'time'>): Weather {
  const half = c.time.hour < 13 ? 0 : 1;
  const r = rand(c.weatherSeed * 7919 + c.time.day * 2 + half)();
  const m = dateParts(c.time).month;
  const winter = m === 11 || m <= 1;
  const autumn = m >= 8 && m <= 10;
  if (winter) return r < 0.3 ? 'klar' : r < 0.6 ? 'wolkig' : r < 0.7 ? 'nebel' : r < 0.95 ? 'schnee' : 'regen';
  if (autumn) return r < 0.25 ? 'klar' : r < 0.5 ? 'wolkig' : r < 0.68 ? 'nebel' : r < 0.92 ? 'regen' : 'gewitter';
  return r < 0.45 ? 'klar' : r < 0.7 ? 'wolkig' : r < 0.78 ? 'nebel' : r < 0.93 ? 'regen' : 'gewitter';
}

export const absHour = (t: GameTime) => t.day * 24 + t.hour;

// ---------- Uhren ----------

export function newClock(o: Partial<Clock> & { name: string }): Clock {
  return { id: uid(), kind: 'bedrohung', segments: 6, filled: 0, visible: true, description: '', dmNotes: '', steps: [], ...o };
}

/** Rückt eine Uhr vor (oder zurück) und meldet, was dadurch geschieht. */
export function tickClock(c: Campaign, clock: Clock, n: number): string[] {
  const out: string[] = [];
  const from = clock.filled;
  clock.filled = Math.max(0, Math.min(clock.segments, clock.filled + n));
  for (let i = from; i < clock.filled; i++) {
    const s = clock.steps[i];
    if (s?.text) {
      out.push(s.text);
      c.journal.push({ id: uid(), date: new Date().toISOString(), ingameDate: c.ingameDate, title: 'Gerücht', text: s.text, important: false, tags: ['Welt'] });
    }
  }
  if (clock.filled === clock.segments && from < clock.segments) out.push(clock.visible ? `„${clock.name}“ ist vollendet.` : 'Etwas Unumkehrbares ist geschehen. Fragt den Dungeon Master.');
  return out;
}

export interface TimeEvent { kind: 'uhr' | 'licht' | 'tag'; text: string }

/** Lässt Spielzeit vergehen: Datum, Licht und Uhren laufen mit. */
export function advance(c: Campaign, hours: number): TimeEvent[] {
  const out: TimeEvent[] = [];
  if (hours <= 0) return out;
  const startDay = c.time.day;
  let h = c.time.hour + hours;
  let day = c.time.day;
  while (h >= 24 - 1e-9) { h -= 24; day++; }
  c.time = { day, hour: Math.round(Math.max(0, h) * 60) / 60 };
  c.ingameDate = formatDate(c.time);
  if (c.light) {
    const left = c.light.hoursLeft - hours;
    if (left <= 1e-9) { out.push({ kind: 'licht', text: `${c.light.kind === 'Lichtzauber' ? 'Der Lichtzauber' : `Die ${c.light.kind}`} ist erloschen.` }); c.light = null; }
    else c.light = { ...c.light, hoursLeft: left };
  }
  if (day > startDay) {
    out.push({ kind: 'tag', text: `Ein neuer Tag: ${formatDate(c.time)}.` });
    for (let d = startDay + 1; d <= day; d++) {
      c.clocks.forEach((k) => {
        if (!k.everyDays || k.paused || k.filled >= k.segments) return;
        const last = k.filled === k.segments - 1;
        if (k.finaleAtFullMoon && last) {
          if (dateParts({ day: d, hour: 0 }).day === 15 && d > (k.nextDay ?? 0) - k.everyDays) tickClock(c, k, 1).forEach((text) => out.push({ kind: 'uhr', text }));
          return;
        }
        k.nextDay = k.nextDay ?? startDay + k.everyDays;
        if (d >= k.nextDay) {
          tickClock(c, k, 1).forEach((text) => out.push({ kind: 'uhr', text }));
          k.nextDay = d + k.everyDays;
        }
      });
    }
  }
  return out;
}
