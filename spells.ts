// Zauber mit hinterlegter Spielmechanik, damit die App Würfel, Boni, Flächen und Dauer selbst bestimmen kann.
// Einsteiger müssen nicht wissen, welcher Würfel wann geworfen wird.
import type { Ability, Spell } from './types';
import type { AreaDef } from './tactics';

export type SpellKind = 'angriff' | 'rettungswurf' | 'auto' | 'heilung' | 'effekt';

export interface SpellInfo {
  kind: SpellKind;
  damage?: string; // Schaden bzw. Heilung (ohne Modifikator)
  damageType?: string;
  save?: Ability; // Rettungswurf des Ziels
  addMod?: boolean; // Zaubermodifikator auf Heilung/Schaden addieren
  halfOnSave?: boolean; // bei gelungenem Rettungswurf halber Schaden
  range?: string;
  area?: AreaDef; // trifft alle in dieser Fläche
  condition?: string; // Zustand bei misslungenem Rettungswurf
  concentration?: boolean; // nur ein solcher Zauber gleichzeitig; endet, wenn Schaden die Konzentration bricht
  cost?: 'bonus' | 'reaktion'; // sonst Aktion
  effect?: 'schlaf' | 'fluch' | 'segen' | 'schild' | 'nebelschritt' | 'unsichtbar' | 'licht';
  after?: 'markiert' | 'abgelenkt' | 'langsam' | 'heran' | 'weg'; // Zusatzwirkung bei Treffer
  short: string; // Ein-Satz-Erklärung für Einsteiger
}

export const SPELL_INFO: Record<string, SpellInfo> = {
  'Feuerpfeil': { kind: 'angriff', damage: '1W10', damageType: 'Feuer', range: '36 m', short: 'Fernangriff mit Zauber, Feuerschaden.' },
  'Schauriger Strahl': { kind: 'angriff', damage: '1W10', damageType: 'Energie', range: '36 m', short: 'Fernangriff mit Zauber, Energieschaden.' },
  'Kältestrahl': { kind: 'angriff', damage: '1W8', damageType: 'Kälte', range: '18 m', after: 'langsam', short: 'Fernangriff mit Zauber; Ziel wird 3 m langsamer.' },
  'Dornenpeitsche': { kind: 'angriff', damage: '1W6', damageType: 'Stich', range: '9 m', after: 'heran', short: 'Angriff auf bis zu 9 m, zieht das Ziel bis zu 3 m heran.' },
  'Lenkendes Geschoss': { kind: 'angriff', damage: '4W6', damageType: 'Gleißend', range: '36 m', after: 'markiert', short: 'Fernangriff; der nächste Angriff gegen das Ziel hat Vorteil.' },
  'Säurepfeil': { kind: 'angriff', damage: '4W4', damageType: 'Säure', range: '27 m', short: 'Fernangriff, der sich durch Rüstungen frisst.' },
  'Heilige Flamme': { kind: 'rettungswurf', save: 'dex', damage: '1W8', damageType: 'Gleißend', range: '18 m', short: 'Ziel würfelt GES-Rettungswurf, sonst Schaden. Deckung hilft nicht.' },
  'Gehässiger Spott': { kind: 'rettungswurf', save: 'wis', damage: '1W4', damageType: 'Psychisch', range: '18 m', after: 'abgelenkt', short: 'WEI-Rettungswurf, sonst Schaden und Nachteil auf den nächsten Angriff.' },
  'Donnerwoge': { kind: 'rettungswurf', save: 'con', damage: '2W8', damageType: 'Schall', halfOnSave: true, range: '4,5 m', area: { shape: 'welle', size: 4.5 }, after: 'weg', short: 'Welle in eine Richtung (4,5 m): KON-Rettungswurf, sonst voller Schaden und 3 m zurückgestoßen.' },
  'Brennende Hände': { kind: 'rettungswurf', save: 'dex', damage: '3W6', damageType: 'Feuer', halfOnSave: true, range: '4,5 m', area: { shape: 'kegel', size: 4.5 }, short: 'Flammenkegel (4,5 m): alle darin, auch Freunde. Halber Schaden bei Erfolg.' },
  'Höllischer Tadel': { kind: 'rettungswurf', save: 'dex', damage: '2W10', damageType: 'Feuer', halfOnSave: true, range: '18 m', cost: 'reaktion', short: 'Reaktion auf einen Treffer: GES-Rettungswurf des Angreifers.' },
  'Verstricken': { kind: 'rettungswurf', save: 'str', range: '27 m', area: { shape: 'kugel', size: 3 }, condition: 'Festgesetzt', concentration: true, short: 'Ranken in 3 m Umkreis: STÄ-Rettungswurf, sonst festgesetzt. Konzentration.' },
  'Zerbersten': { kind: 'rettungswurf', save: 'con', damage: '3W8', damageType: 'Schall', halfOnSave: true, range: '18 m', area: { shape: 'kugel', size: 3 }, short: 'Knall in 3 m Umkreis: KON-Rettungswurf halbiert.' },
  'Feuerball': { kind: 'rettungswurf', save: 'dex', damage: '8W6', damageType: 'Feuer', halfOnSave: true, range: '45 m', area: { shape: 'kugel', size: 6 }, short: 'Explosion in 6 m Umkreis, trifft auch Freunde.' },
  'Schlaf': { kind: 'effekt', effect: 'schlaf', damage: '5W8', range: '27 m', area: { shape: 'kugel', size: 6 }, short: '5W8 TP an Kreaturen schlafen ein, die schwächsten zuerst. Schaden weckt sie. Wirkt nicht auf Untote.' },
  'Magisches Geschoss': { kind: 'auto', damage: '3W4+3', damageType: 'Energie', range: '36 m', short: 'Trifft immer: drei Pfeile, zusammen 3W4+3 Schaden.' },
  'Hexenfluch': { kind: 'effekt', effect: 'fluch', damage: '1W6', damageType: 'Nekrotisch', range: '27 m', cost: 'bonus', concentration: true, short: 'Deine Treffer gegen das Ziel machen +1W6 Schaden. Konzentration.' },
  'Wunden heilen': { kind: 'heilung', damage: '1W8', addMod: true, range: 'Berührung', short: 'Heilt 1W8 + Zaubermodifikator TP.' },
  'Heilendes Wort': { kind: 'heilung', damage: '1W4', addMod: true, range: '18 m', cost: 'bonus', short: 'Bonusaktion: heilt 1W4 + Zaubermodifikator auf Entfernung.' },
  'Segen': { kind: 'effekt', effect: 'segen', range: '9 m', concentration: true, short: 'Bis zu 3 Verbündete: +1W4 auf Angriffe. Konzentration.' },
  'Schild': { kind: 'effekt', effect: 'schild', cost: 'reaktion', short: 'Reaktion: +5 RK bis zu deinem nächsten Zug.' },
  'Nebelschritt': { kind: 'effekt', effect: 'nebelschritt', cost: 'bonus', short: 'Bonusaktion: 9 m weit auf ein freies Feld springen (danach Figur versetzen).' },
  'Unsichtbarkeit': { kind: 'effekt', effect: 'unsichtbar', range: 'Berührung', concentration: true, short: 'Unsichtbar, bis das Ziel angreift oder zaubert. Konzentration.' },
  'Licht': { kind: 'effekt', effect: 'licht', short: 'Ein Gegenstand leuchtet 1 Stunde – ersetzt eine Fackel.' },
  'Magierhand': { kind: 'effekt', short: 'Eine geisterhafte Hand bewegt kleine Gegenstände.' },
  'Thaumaturgie': { kind: 'effekt', short: 'Kleine Wunder: Stimme verstärken, Flammen flackern lassen …' },
  'Kleine Illusion': { kind: 'effekt', short: 'Ein Geräusch oder Bild erschaffen.' },
  'Druidenkunst': { kind: 'effekt', short: 'Kleine Naturphänomene, z. B. Wetter vorhersagen.' },
};

export function spellInfo(s: Pick<Spell, 'name' | 'kind' | 'damage' | 'damageType' | 'save'>): SpellInfo | undefined {
  const known = SPELL_INFO[s.name];
  if (s.kind) return { ...(known ?? { short: '' }), kind: s.kind, damage: s.damage, damageType: s.damageType, save: s.save };
  return known;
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

/** Welche Zauber eine Klasse beim Aufstieg lernen kann: [Name, Grad]. */
export const CLASS_SPELLS: Record<string, [string, number][]> = {
  Kleriker: [['Heilendes Wort', 1], ['Lenkendes Geschoss', 1], ['Segen', 1], ['Wunden heilen', 1]],
  Magier: [['Brennende Hände', 1], ['Donnerwoge', 1], ['Schlaf', 1], ['Magisches Geschoss', 1], ['Säurepfeil', 2], ['Zerbersten', 2], ['Nebelschritt', 2], ['Unsichtbarkeit', 2], ['Feuerball', 3]],
  Hexenmeister: [['Hexenfluch', 1], ['Höllischer Tadel', 1], ['Zerbersten', 2], ['Nebelschritt', 2], ['Unsichtbarkeit', 2]],
  Barde: [['Heilendes Wort', 1], ['Schlaf', 1], ['Donnerwoge', 1], ['Zerbersten', 2], ['Unsichtbarkeit', 2]],
  Druide: [['Heilendes Wort', 1], ['Donnerwoge', 1], ['Verstricken', 1]],
  Zauberer: [['Schild', 1], ['Donnerwoge', 1], ['Schlaf', 1], ['Zerbersten', 2], ['Nebelschritt', 2], ['Unsichtbarkeit', 2], ['Feuerball', 3]],
  Paladin: [['Wunden heilen', 1], ['Segen', 1]],
  Waldläufer: [['Wunden heilen', 1], ['Verstricken', 1]],
};
