// Migrationen und Standardwerte für ältere Spielstände – ohne Zod, damit der Start schlank bleibt.
import type { Campaign } from './types';
import { SCHEMA_VERSION } from './types';
import { enrichSpell } from './spells';
import { defaultAppearance } from './equipment';
import { START_TIME, parseDate } from './time';

const MIGRATIONS: Record<number, (c: any) => any> = {
  // v1 → v2: Aussehen und Ausrüstungssystem. Bestehende Charaktere behalten ihre feste RK (manueller Modus),
  // bis ihr im Charakterbogen auf „Automatisch aus Ausrüstung“ umstellt.
  1: (c) => ({
    ...c,
    schemaVersion: 2,
    characters: (c.characters ?? []).map((ch: any) => ({ appearance: defaultAppearance(ch.race), acMode: 'manuell', acMisc: 0, acMiscLabel: '', ...ch })),
  }),
  // v2 → v3: Spielzeit, Uhren, Fundstücke, Licht
  2: (c) => ({ ...c, schemaVersion: 3 }),
};

export function migrate(c: any): Campaign {
  let cur = c;
  while (cur.schemaVersion < SCHEMA_VERSION) {
    const step = MIGRATIONS[cur.schemaVersion];
    if (!step) throw new Error(`Keine Migration von Schemaversion ${cur.schemaVersion} verfügbar.`);
    cur = step(cur);
  }
  return fillDefaults(cur);
}

/** Ergänzt fehlende optionale Felder, damit ältere oder handbearbeitete Dateien stabil laden. */
export function fillDefaults(c: any): Campaign {
  const time = c.time ?? { day: parseDate(c.ingameDate ?? '', START_TIME) ?? START_TIME.day, hour: START_TIME.hour };
  return {
    chapter: '', ingameDate: '', partyResources: [], combat: null, dmBriefing: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    weatherSeed: 1, clocks: [], handouts: [], light: null, lastLongRest: time.day * 24 + time.hour - 11,
    ...c,
    time,
    characters: (c.characters ?? []).map((ch: any) => ({
      hitDiceUsed: 0, featureUses: {}, goal: '', flaw: '', bond: '', heroPoint: true,
      xp: 0, tempHp: 0, speed: 9, acMode: 'manuell', acMisc: 0, acMiscLabel: '', initiativeMisc: 0, hitDie: 8, savingThrows: [], skills: {}, attacks: [], classFeatures: [], traits: [], spellSlots: [], conditions: [], deathSaves: { successes: 0, failures: 0 }, notes: '', backstory: '', background: '', race: '', className: '', player: '',
      ...ch,
      appearance: { ...defaultAppearance(ch.race), ...(ch.appearance ?? {}) },
      spells: (ch.spells ?? []).map((sp: any) => enrichSpell(sp)),
    })),
  } as Campaign;
}

