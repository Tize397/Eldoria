// Export- und Importformat für vollständige Spielstände inkl. Prüfung und Migration.
import { z } from 'zod';
import type { Campaign } from './types';
import { APP_VERSION, SCHEMA_VERSION } from './types';
import { enrichSpell } from './spells';
import { defaultAppearance } from './equipment';

export const SAVE_FORMAT = 'eldoria-campaign';

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  revision: number;
  campaign: Campaign;
}

// Prüft die wesentliche Struktur. Unbekannte Zusatzfelder bleiben erhalten (loose).
const itemSchema = z.looseObject({ id: z.string(), name: z.string(), quantity: z.number(), category: z.string() });
const characterSchema = z.looseObject({
  id: z.string(), name: z.string(), level: z.number(), hp: z.number(), maxHp: z.number(), ac: z.number(),
  abilities: z.looseObject({ str: z.number(), dex: z.number(), con: z.number(), int: z.number(), wis: z.number(), cha: z.number() }),
  inventory: z.array(itemSchema), gold: z.number(),
});
const mapSchema = z.looseObject({ id: z.string(), name: z.string(), kind: z.string(), markers: z.array(z.looseObject({ id: z.string(), name: z.string(), x: z.number(), y: z.number() })), areas: z.array(z.looseObject({ id: z.string() })) });

export const campaignSchema = z.looseObject({
  schemaVersion: z.number(),
  id: z.string(),
  name: z.string(),
  revision: z.number(),
  partyGold: z.number(),
  partyInventory: z.array(itemSchema),
  characters: z.array(characterSchema),
  maps: z.array(mapSchema).min(1),
  activeWorldMapId: z.string(),
  party: z.looseObject({ mapId: z.string(), x: z.number(), y: z.number() }),
  quests: z.array(z.looseObject({ id: z.string(), title: z.string(), status: z.string() })),
  journal: z.array(z.looseObject({ id: z.string(), title: z.string() })),
  npcs: z.array(z.looseObject({ id: z.string(), name: z.string() })),
  enemies: z.array(z.looseObject({ id: z.string(), name: z.string() })),
  diceLog: z.array(z.looseObject({ id: z.string(), total: z.number() })),
  tasks: z.array(z.looseObject({ id: z.string(), text: z.string() })),
});

export function buildSaveFile(c: Campaign): SaveFile {
  return { format: SAVE_FORMAT, schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), revision: c.revision, campaign: c };
}

/** Migrationen älterer Schemaversionen. Neue Versionen ergänzen hier einen Schritt. */
const MIGRATIONS: Record<number, (c: any) => any> = {
  // v1 → v2: Aussehen und Ausrüstungssystem. Bestehende Charaktere behalten ihre feste RK (manueller Modus),
  // bis ihr im Charakterbogen auf „Automatisch aus Ausrüstung“ umstellt.
  1: (c) => ({
    ...c,
    schemaVersion: 2,
    characters: (c.characters ?? []).map((ch: any) => ({ appearance: defaultAppearance(ch.race), acMode: 'manuell', acMisc: 0, acMiscLabel: '', ...ch })),
  }),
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
  return {
    chapter: '', ingameDate: '', partyResources: [], combat: null, dmBriefing: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    ...c,
    characters: (c.characters ?? []).map((ch: any) => ({
      xp: 0, tempHp: 0, speed: 9, acMode: 'manuell', acMisc: 0, acMiscLabel: '', initiativeMisc: 0, hitDie: 8, savingThrows: [], skills: {}, attacks: [], classFeatures: [], traits: [], spellSlots: [], conditions: [], deathSaves: { successes: 0, failures: 0 }, notes: '', backstory: '', background: '', race: '', className: '', player: '',
      ...ch,
      appearance: { ...defaultAppearance(ch.race), ...(ch.appearance ?? {}) },
      spells: (ch.spells ?? []).map((sp: any) => enrichSpell(sp)),
    })),
  } as Campaign;
}

export type ParseResult = { ok: true; campaign: Campaign; meta: { schemaVersion: number; appVersion: string; exportedAt?: string; revision: number } } | { ok: false; error: string };

export function parseSaveFile(text: string): ParseResult {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Die Datei ist kein gültiges JSON.' };
  }
  // Erlaubt sowohl die Hülle {format, campaign} als auch eine nackte Kampagne
  const camp = raw?.format === SAVE_FORMAT ? raw.campaign : raw;
  if (raw?.format && raw.format !== SAVE_FORMAT) {
    if (raw.format === 'eldoria-changes') return { ok: false, error: 'Das ist ein Änderungsprotokoll, kein Spielstand. Bitte unter „Änderungen vom Dungeon Master übernehmen“ importieren.' };
    return { ok: false, error: `Unbekanntes Dateiformat „${raw.format}“.` };
  }
  if (typeof camp?.schemaVersion === 'number' && camp.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, error: `Der Spielstand stammt aus einer neueren App-Version (Schema ${camp.schemaVersion}). Bitte Eldoria aktualisieren.` };
  }
  const res = campaignSchema.safeParse(camp);
  if (!res.success) {
    const first = res.error.issues[0];
    return { ok: false, error: `Spielstand unvollständig oder beschädigt: Feld „${first.path.join('.')}“ – ${first.message}` };
  }
  try {
    const campaign = migrate(camp);
    return { ok: true, campaign, meta: { schemaVersion: camp.schemaVersion, appVersion: raw.appVersion ?? 'unbekannt', exportedAt: raw.exportedAt, revision: camp.revision } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
