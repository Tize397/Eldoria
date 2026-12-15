// Zauber mit hinterlegter Spielmechanik, damit die App Würfel und Boni selbst bestimmen kann.
// Einsteiger müssen nicht wissen, welcher Würfel wann geworfen wird.
import type { Ability, Spell } from './types';

export type SpellKind = 'angriff' | 'rettungswurf' | 'auto' | 'heilung' | 'effekt';

export interface SpellInfo {
  kind: SpellKind;
  damage?: string; // Schaden bzw. Heilung (ohne Modifikator)
  damageType?: string;
  save?: Ability; // Rettungswurf des Ziels
  addMod?: boolean; // Zaubermodifikator auf Heilung/Schaden addieren
  halfOnSave?: boolean; // bei gelungenem Rettungswurf halber Schaden
  range?: string;
  short: string; // Ein-Satz-Erklärung für Einsteiger
}

export const SPELL_INFO: Record<string, SpellInfo> = {
  'Feuerpfeil': { kind: 'angriff', damage: '1W10', damageType: 'Feuer', range: '36 m', short: 'Fernangriff mit Zauber, Feuerschaden.' },
  'Schauriger Strahl': { kind: 'angriff', damage: '1W10', damageType: 'Energie', range: '36 m', short: 'Fernangriff mit Zauber, Energieschaden.' },
  'Kältestrahl': { kind: 'angriff', damage: '1W8', damageType: 'Kälte', range: '18 m', short: 'Fernangriff mit Zauber; Ziel wird 3 m langsamer.' },
  'Dornenpeitsche': { kind: 'angriff', damage: '1W6', damageType: 'Stich', range: '9 m', short: 'Nahangriff mit Zauber auf 9 m, zieht das Ziel heran.' },
  'Lenkendes Geschoss': { kind: 'angriff', damage: '4W6', damageType: 'Gleißend', range: '36 m', short: 'Fernangriff; der nächste Angriff gegen das Ziel hat Vorteil.' },
  'Heilige Flamme': { kind: 'rettungswurf', save: 'dex', damage: '1W8', damageType: 'Gleißend', range: '18 m', short: 'Ziel würfelt GES-Rettungswurf, sonst Schaden.' },
  'Gehässiger Spott': { kind: 'rettungswurf', save: 'wis', damage: '1W4', damageType: 'Psychisch', range: '18 m', short: 'Ziel würfelt WEI-Rettungswurf, sonst Schaden und Nachteil.' },
  'Donnerwoge': { kind: 'rettungswurf', save: 'con', damage: '2W8', damageType: 'Schall', halfOnSave: true, range: '4,5 m Würfel', short: 'Ziel würfelt KON-Rettungswurf; halber Schaden bei Erfolg.' },
  'Brennende Hände': { kind: 'rettungswurf', save: 'dex', damage: '3W6', damageType: 'Feuer', halfOnSave: true, range: '4,5 m Kegel', short: 'Ziel würfelt GES-Rettungswurf; halber Schaden bei Erfolg.' },
  'Höllischer Tadel': { kind: 'rettungswurf', save: 'dex', damage: '2W10', damageType: 'Feuer', halfOnSave: true, range: '18 m', short: 'Reaktion auf einen Treffer: GES-Rettungswurf des Angreifers.' },
  'Verstricken': { kind: 'rettungswurf', save: 'str', range: '27 m', short: 'Ziel würfelt STÄ-Rettungswurf, sonst festgesetzt.' },
  'Schlaf': { kind: 'effekt', damage: '5W8', range: '27 m', short: 'Würfle 5W8: so viele TP an Kreaturen schlafen ein (schwächste zuerst).' },
  'Magisches Geschoss': { kind: 'auto', damage: '3W4+3', damageType: 'Energie', range: '36 m', short: 'Trifft immer: drei Pfeile, zusammen 3W4+3 Schaden.' },
  'Hexenfluch': { kind: 'effekt', damage: '1W6', damageType: 'Nekrotisch', range: '27 m', short: 'Bonusaktion: deine Treffer machen +1W6 Schaden gegen das Ziel.' },
  'Wunden heilen': { kind: 'heilung', damage: '1W8', addMod: true, range: 'Berührung', short: 'Heilt 1W8 + Zaubermodifikator TP.' },
  'Segen': { kind: 'effekt', range: '9 m', short: 'Bis zu 3 Verbündete addieren 1W4 auf Angriffe und Rettungswürfe.' },
  'Schild': { kind: 'effekt', short: 'Reaktion: +5 RK bis zu deinem nächsten Zug.' },
  'Licht': { kind: 'effekt', short: 'Ein Gegenstand leuchtet 1 Stunde.' },
  'Magierhand': { kind: 'effekt', short: 'Eine geisterhafte Hand bewegt kleine Gegenstände.' },
  'Thaumaturgie': { kind: 'effekt', short: 'Kleine Wunder: Stimme verstärken, Flammen flackern lassen …' },
  'Kleine Illusion': { kind: 'effekt', short: 'Ein Geräusch oder Bild erschaffen.' },
  'Druidenkunst': { kind: 'effekt', short: 'Kleine Naturphänomene, z. B. Wetter vorhersagen.' },
};

export function spellInfo(s: Pick<Spell, 'name' | 'kind' | 'damage' | 'damageType' | 'save'>): SpellInfo | undefined {
  if (s.kind) return { kind: s.kind, damage: s.damage, damageType: s.damageType, save: s.save, short: '' , ...(SPELL_INFO[s.name] ? { addMod: SPELL_INFO[s.name].addMod, halfOnSave: SPELL_INFO[s.name].halfOnSave, range: SPELL_INFO[s.name].range, short: SPELL_INFO[s.name].short } : {}) };
  return SPELL_INFO[s.name];
}

/** Ergänzt fehlende Mechanik anhand des Zaubernamens (für ältere Spielstände und neue Charaktere). */
export function enrichSpell<T extends Spell>(s: T): T {
  const info = SPELL_INFO[s.name];
  if (!info || s.kind) return s;
  return { ...s, kind: info.kind, damage: info.damage, damageType: info.damageType, save: info.save };
}

export const KIND_LABELS: Record<SpellKind, string> = {
  angriff: 'Zauberangriff',
  rettungswurf: 'Rettungswurf des Ziels',
  auto: 'trifft automatisch',
  heilung: 'Heilung',
  effekt: 'Effekt',
};
