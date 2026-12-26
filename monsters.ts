// Gegnerbibliothek (SRD-nah). Besonderheiten stehen als `traits` bereit und werden von der App angewendet.
import type { Campaign, EnemyTemplate, EnemyTrait } from './types';

type T = Omit<EnemyTemplate, 'id'>;

export const TRAIT_INFO: Record<EnemyTrait, { label: string; text: string }> = {
  rudel: { label: 'Rudeltaktik', text: 'Vorteil, wenn ein Verbündeter neben dem Ziel steht.' },
  umwerfen: { label: 'Umwerfen', text: 'Treffer: STÄ-Rettungswurf SG 11, sonst liegt das Ziel am Boden.' },
  gift: { label: 'Giftbiss', text: 'Treffer: zusätzlich 2W6 Gift, KON-Rettungswurf SG 11 halbiert.' },
  netz: { label: 'Netz', text: 'Aus bis zu 9 m: GES-Rettungswurf SG 12, sonst festgesetzt (Befreien als Aktion).' },
  zaeh: { label: 'Untote Zähigkeit', text: 'Fällt er auf 0 TP, bleibt er bei gelungenem KON-Rettungswurf mit 1 TP stehen (nicht bei kritischen Treffern oder gleißendem Schaden).' },
  wuchtanfaellig: { label: 'Zerbrechliche Knochen', text: 'Doppelter Schaden durch Wucht.' },
  flink: { label: 'Flinke Flucht', text: 'Kann sich ohne Gelegenheitsangriff zurückziehen.' },
  aggressiv: { label: 'Aggressiv', text: 'Bewegt sich doppelt so weit, wenn es auf einen Feind zugeht.' },
  dunkelsicht: { label: 'Dunkelsicht', text: 'Sieht auch ohne Licht.' },
};

export const ENEMY_LIBRARY: T[] = [
  { name: 'Goblin', maxHp: 7, ac: 13, speed: 9, initiativeBonus: 2, xp: 50, gold: '1W6', saves: { dex: 2 }, traits: ['flink', 'dunkelsicht'], attacks: 'Krummsäbel +4 (1W6+2 Hieb), Kurzbogen +4 (1W6+2 Stich)', notes: 'Feige: flieht, wenn der Anführer fällt.' },
  { name: 'Goblin-Boss', maxHp: 21, ac: 15, speed: 9, initiativeBonus: 2, xp: 200, gold: '4W6', saves: { dex: 2 }, traits: ['flink', 'dunkelsicht'], multi: 2, attacks: 'Krummsäbel +4 (1W6+2 Hieb)', notes: 'Bettelt um sein Leben, sobald er allein ist.' },
  { name: 'Kobold', maxHp: 5, ac: 12, speed: 9, initiativeBonus: 2, xp: 25, gold: '1W4', saves: { dex: 2, str: -2 }, traits: ['rudel', 'dunkelsicht'], attacks: 'Dolch +4 (1W4+2 Stich), Schleuder +4 (1W4+2 Wucht)', notes: '' },
  { name: 'Riesenratte', maxHp: 7, ac: 12, speed: 9, initiativeBonus: 2, xp: 25, saves: { dex: 2, str: -2 }, traits: ['rudel', 'dunkelsicht'], attacks: 'Biss +4 (1W4+2 Stich)', notes: '' },
  { name: 'Wolf', maxHp: 11, ac: 13, speed: 12, initiativeBonus: 2, xp: 50, saves: { dex: 2, str: 1, con: 1 }, traits: ['rudel', 'umwerfen'], attacks: 'Biss +4 (2W4+2 Stich)', notes: 'Flieht vor Feuer.' },
  { name: 'Skelett', maxHp: 13, ac: 13, speed: 9, initiativeBonus: 2, xp: 50, undead: true, saves: { dex: 2, con: 2 }, traits: ['wuchtanfaellig', 'dunkelsicht'], attacks: 'Kurzschwert +4 (1W6+2 Stich), Kurzbogen +4 (1W6+2 Stich)', notes: 'Kennt keine Angst, gehorcht nur seinem Beschwörer.' },
  { name: 'Zombie', maxHp: 22, ac: 8, speed: 6, initiativeBonus: -2, xp: 50, undead: true, saves: { dex: -2, con: 3, wis: 0, str: 1 }, traits: ['zaeh', 'dunkelsicht'], attacks: 'Hieb +3 (1W6+1 Wucht)', notes: '' },
  { name: 'Bandit', maxHp: 11, ac: 12, speed: 9, initiativeBonus: 1, xp: 25, gold: '2W6', saves: { dex: 1, con: 1 }, attacks: 'Krummsäbel +3 (1W6+1 Hieb), Leichte Armbrust +3 (1W8+1 Stich)', notes: 'Ergibt sich, wenn die Hälfte der Bande gefallen ist.' },
  { name: 'Banditenanführer', maxHp: 27, ac: 14, speed: 9, initiativeBonus: 3, xp: 200, gold: '6W6', saves: { dex: 5, str: 4, wis: 2 }, multi: 2, attacks: 'Krummsäbel +5 (1W6+3 Hieb), Dolch +5 (1W4+3 Stich)', notes: 'Verhandelt lieber, als zu sterben.' },
  { name: 'Kultist', maxHp: 9, ac: 12, speed: 9, initiativeBonus: 1, xp: 25, gold: '1W6', saves: { dex: 1, wis: 2 }, attacks: 'Krummsäbel +3 (1W6+1 Hieb)', notes: 'Fanatisch, trägt ein Schlangenzeichen.' },
  { name: 'Ork', maxHp: 15, ac: 13, speed: 9, initiativeBonus: 1, xp: 100, gold: '2W6', saves: { str: 3, con: 3 }, traits: ['aggressiv', 'dunkelsicht'], attacks: 'Zweihandaxt +5 (1W12+3 Hieb)', notes: '' },
  { name: 'Riesenspinne', maxHp: 26, ac: 14, speed: 9, initiativeBonus: 3, xp: 200, saves: { dex: 3, con: 1, str: 2 }, traits: ['gift', 'netz', 'dunkelsicht'], attacks: 'Biss +5 (1W8+3 Stich)', notes: 'Meidet offenes Feuer.' },
  { name: 'Ghul', maxHp: 22, ac: 12, speed: 9, initiativeBonus: 2, xp: 200, undead: true, saves: { dex: 2, con: 0 }, traits: ['dunkelsicht'], attacks: 'Klauen +4 (2W4+2 Hieb)', notes: 'Wird von frischen Gräbern angelockt.' },
  { name: 'Morvan der Bleiche', hidden: true, maxHp: 58, ac: 14, speed: 9, initiativeBonus: 2, xp: 1100, gold: '10W10', saves: { int: 6, wis: 4, con: 2, dex: 2 }, multi: 2, attacks: 'Knochenstab +5 (1W8+2 Nekrotisch), Wurf aus Schattenklingen +6 (2W6+3 Nekrotisch)', notes: 'Endgegner von Akt 1, gedacht für Stufe 4. Flieht nicht: Das Ritual ist sein Leben.' },
];

const LIB = new Map(ENEMY_LIBRARY.map((e) => [e.name.toLowerCase(), e]));

/** Vorlage mit Besonderheiten: eigene Kampagnen-Vorlagen haben Vorrang, fehlende Angaben ergänzt die Bibliothek. */
function complete(e: T): T {
  const l = LIB.get(e.name.toLowerCase());
  return l ? { ...e, xp: e.xp ?? l.xp, saves: e.saves ?? l.saves, traits: e.traits ?? l.traits, multi: e.multi ?? l.multi, gold: e.gold ?? l.gold, undead: e.undead ?? l.undead, hidden: e.hidden ?? l.hidden } : e;
}

export function findTemplate(c: Pick<Campaign, 'enemies'>, name: string): T | undefined {
  const n = name.trim().toLowerCase();
  const own = c.enemies.find((e) => e.name.toLowerCase() === n);
  return own ? complete(own) : LIB.get(n);
}

export function allEnemyTemplates(c: Pick<Campaign, 'enemies'>): T[] {
  const names = new Set(c.enemies.map((e) => e.name.toLowerCase()));
  return [...c.enemies.map(complete), ...ENEMY_LIBRARY.filter((e) => !names.has(e.name.toLowerCase()))];
}

/** Lesbare Besonderheiten für Anzeige und Zusammenfassung. */
export function traitText(traits: EnemyTrait[] | undefined): string {
  return (traits ?? []).map((t) => `${TRAIT_INFO[t].label}: ${TRAIT_INFO[t].text}`).join(' ');
}
