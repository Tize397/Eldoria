// Vorlagen für Völker und Klassen (stark vereinfacht nach SRD 5.1), damit Einsteiger
// in wenigen Schritten einen spielbaren Charakter der Stufe 1 bekommen.
import type { Ability, Attack, Character, Feature, SkillId, Spell, SpellSlotLevel } from './types';
import { abilityMod } from './rules';
import { GEAR_BY_ID, defaultAppearance, equipItem } from './equipment';
import type { Item } from './types';
import { uid } from './id';
import { enrichSpell } from './spells';

export interface RacePreset {
  name: string;
  bonuses: Partial<Record<Ability, number>>;
  speed: number;
  traits: [string, string][];
}

export const RACES: RacePreset[] = [
  { name: 'Mensch', bonuses: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, speed: 9, traits: [['Vielseitig', 'Menschen erhalten +1 auf alle Attribute.']] },
  { name: 'Elf', bonuses: { dex: 2, int: 1 }, speed: 9, traits: [['Dunkelsicht', 'Sicht im Dämmerlicht bis 18 m.'], ['Feenblut', 'Vorteil gegen Bezauberung, kann nicht magisch eingeschläfert werden.'], ['Trance', '4 Stunden Meditation ersetzen 8 Stunden Schlaf.']] },
  { name: 'Zwerg', bonuses: { con: 2, str: 2 }, speed: 7.5, traits: [['Dunkelsicht', 'Sicht im Dämmerlicht bis 18 m.'], ['Zwergische Unverwüstlichkeit', 'Vorteil bei Rettungswürfen gegen Gift, Resistenz gegen Giftschaden.'], ['Steingespür', 'Gespür für Steinmetzarbeiten und Bauwerke.']] },
  { name: 'Halbling', bonuses: { dex: 2, cha: 1 }, speed: 7.5, traits: [['Glückspilz', 'Eine gewürfelte 1 bei W20 darf neu gewürfelt werden.'], ['Tapfer', 'Vorteil gegen Verängstigung.'], ['Flink', 'Kann sich durch den Bereich größerer Kreaturen bewegen.']] },
  { name: 'Gnom', bonuses: { int: 2, con: 1 }, speed: 7.5, traits: [['Dunkelsicht', 'Sicht im Dämmerlicht bis 18 m.'], ['Gnomische Gerissenheit', 'Vorteil bei INT-, WEI- und CHA-Rettungswürfen gegen Magie.']] },
  { name: 'Halbelf', bonuses: { cha: 2, dex: 1, con: 1 }, speed: 9, traits: [['Dunkelsicht', 'Sicht im Dämmerlicht bis 18 m.'], ['Feenblut', 'Vorteil gegen Bezauberung.']] },
  { name: 'Halbork', bonuses: { str: 2, con: 1 }, speed: 9, traits: [['Dunkelsicht', 'Sicht im Dämmerlicht bis 18 m.'], ['Unerbittliche Ausdauer', 'Einmal pro langer Rast: statt auf 0 TP auf 1 TP fallen.'], ['Wilde Angriffe', 'Bei kritischen Nahkampftreffern ein Schadenswürfel zusätzlich.']] },
  { name: 'Tiefling', bonuses: { cha: 2, int: 1 }, speed: 9, traits: [['Dunkelsicht', 'Sicht im Dämmerlicht bis 18 m.'], ['Höllische Resistenz', 'Resistenz gegen Feuerschaden.'], ['Höllisches Erbe', 'Kennt den Zaubertrick Thaumaturgie.']] },
  { name: 'Drachenblütiger', bonuses: { str: 2, cha: 1 }, speed: 9, traits: [['Odemwaffe', 'Einmal pro kurzer Rast: 2W6 Elementarschaden in einem Bereich.'], ['Schadensresistenz', 'Resistenz gegen das Element deiner Abstammung.']] },
];

export interface ClassPreset {
  name: string;
  hitDie: number;
  saves: Ability[];
  primary: Ability[];
  baseAc: (dexMod: number) => number;
  acNote: string;
  skillChoices: SkillId[];
  skillCount: number;
  attacks: Omit<Attack, 'id'>[];
  features: [string, string][];
  spellcasting?: Ability;
  slots1?: number;
  spells?: [string, number, string][];
  description: string;
  /** Startausrüstung: [Katalog-ID, angelegt?, Menge] */
  gear: [string, boolean, number?][];
}

const meleeAtk = (name: string, ability: Ability, damage: string, type: string, notes = ''): Omit<Attack, 'id'> => ({ name, ability, proficient: true, bonusExtra: 0, damage, damageType: type, notes });

export const CLASSES: ClassPreset[] = [
  { name: 'Kämpfer', hitDie: 10, saves: ['str', 'con'], primary: ['str', 'con'], baseAc: () => 16, acNote: 'Kettenhemd', skillChoices: ['akrobatik', 'athletik', 'einschuechtern', 'geschichte', 'motiv_erkennen', 'wahrnehmung', 'ueberlebenskunst', 'mit_tieren_umgehen'], skillCount: 2,
    attacks: [meleeAtk('Langschwert', 'str', '1W8', 'Hieb'), meleeAtk('Leichte Armbrust', 'dex', '1W8', 'Stich', 'Reichweite 24/96 m')],
    features: [['Kampfstil: Verteidigung', '+1 auf die Rüstungsklasse, solange du Rüstung trägst.'], ['Durchschnaufen', 'Einmal pro kurzer Rast als Bonusaktion 1W10 + Stufe TP heilen.']],
    gear: [['kettenpanzer', true], ['langschwert', true], ['wappenschild', true], ['armbrust', false], ['rucksack', true], ['guertel', true]],
    description: 'Robuster Nahkämpfer – ideal für Einsteiger.' },
  { name: 'Barbar', hitDie: 12, saves: ['str', 'con'], primary: ['str', 'con'], baseAc: (d) => 10 + d + 2, acNote: 'Ungerüstete Verteidigung (10 + GES + KON)', skillChoices: ['athletik', 'einschuechtern', 'naturkunde', 'wahrnehmung', 'ueberlebenskunst', 'mit_tieren_umgehen'], skillCount: 2,
    attacks: [meleeAtk('Zweihandaxt', 'str', '1W12', 'Hieb'), meleeAtk('Wurfspeer', 'str', '1W6', 'Stich', 'Wurf 9/36 m')],
    features: [['Kampfrausch', '2× pro langer Rast: Vorteil auf STÄ-Würfe, +2 Schaden, Resistenz gegen physischen Schaden.'], ['Ungerüstete Verteidigung', 'Ohne Rüstung: RK = 10 + GES-Mod + KON-Mod.']],
    gear: [['zweihandaxt', true], ['handaxt', false, 2], ['speer', false], ['schulterpelz', true], ['rucksack', true], ['guertel', true]],
    description: 'Wilder Krieger mit enormer Ausdauer.' },
  { name: 'Schurke', hitDie: 8, saves: ['dex', 'int'], primary: ['dex'], baseAc: (d) => 11 + d, acNote: 'Lederrüstung', skillChoices: ['akrobatik', 'athletik', 'auftreten', 'einschuechtern', 'fingerfertigkeit', 'heimlichkeit', 'motiv_erkennen', 'nachforschungen', 'taeuschen', 'ueberzeugen', 'wahrnehmung'], skillCount: 4,
    attacks: [meleeAtk('Kurzschwert', 'dex', '1W6', 'Stich'), meleeAtk('Kurzbogen', 'dex', '1W6', 'Stich', 'Reichweite 24/96 m')],
    features: [['Hinterhältiger Angriff', 'Einmal pro Zug +1W6 Schaden, wenn du Vorteil hast oder ein Verbündeter neben dem Ziel steht.'], ['Diebessprache', 'Geheime Zeichen und Jargon der Unterwelt.'], ['Expertise', 'Zwei Fertigkeiten mit doppeltem Übungsbonus.']],
    gear: [['leder', true], ['kurzschwert', true], ['dolch', true], ['kurzbogen', false], ['kapuzenumhang', true], ['guertel', true], ['koecher', true]],
    description: 'Geschickt, leise und tödlich aus dem Hinterhalt.' },
  { name: 'Waldläufer', hitDie: 10, saves: ['str', 'dex'], primary: ['dex', 'wis'], baseAc: (d) => 11 + d, acNote: 'Lederrüstung', skillChoices: ['athletik', 'heimlichkeit', 'motiv_erkennen', 'naturkunde', 'nachforschungen', 'wahrnehmung', 'ueberlebenskunst', 'mit_tieren_umgehen'], skillCount: 3,
    attacks: [meleeAtk('Langbogen', 'dex', '1W8', 'Stich', 'Reichweite 45/180 m'), meleeAtk('Kurzschwert', 'dex', '1W6', 'Stich')],
    features: [['Erzfeind', 'Vorteil beim Aufspüren und Erinnern an Wissen über eine Gegnerart.'], ['Kundiger Entdecker', 'In bevorzugtem Gelände verirrst du dich nicht und reist schneller.']],
    gear: [['leder', true], ['langbogen', true], ['kurzschwert', false, 2], ['koecher', true], ['umhang', true], ['guertel', true]],
    description: 'Fährtenleser und Fernkämpfer der Wildnis.' },
  { name: 'Paladin', hitDie: 10, saves: ['wis', 'cha'], primary: ['str', 'cha'], baseAc: () => 18, acNote: 'Kettenhemd + Schild', skillChoices: ['athletik', 'einschuechtern', 'heilkunde', 'motiv_erkennen', 'religion', 'ueberzeugen'], skillCount: 2,
    attacks: [meleeAtk('Langschwert', 'str', '1W8', 'Hieb'), meleeAtk('Wurfspeer', 'str', '1W6', 'Stich', 'Wurf 9/36 m')],
    features: [['Göttliches Gespür', 'Spüre Himmlische, Unholde und Untote in 18 m (1 + CHA-Mod pro langer Rast).'], ['Handauflegen', 'Heilvorrat von 5 × Stufe TP pro langer Rast.']],
    gear: [['kettenpanzer', true], ['langschwert', true], ['wappenschild', true], ['symbol', false], ['guertel', true], ['rucksack', true]],
    description: 'Heiliger Streiter mit Heilkräften.' },
  { name: 'Kleriker', hitDie: 8, saves: ['wis', 'cha'], primary: ['wis'], baseAc: (d) => 14 + Math.min(2, d) + 2, acNote: 'Schuppenpanzer + Schild', skillChoices: ['geschichte', 'heilkunde', 'motiv_erkennen', 'religion', 'ueberzeugen'], skillCount: 2,
    attacks: [meleeAtk('Streitkolben', 'str', '1W6', 'Wucht')], spellcasting: 'wis', slots1: 2,
    spells: [['Heilige Flamme', 0, 'Ziel macht GES-Rettungswurf oder erleidet 1W8 gleißenden Schaden.'], ['Licht', 0, 'Ein Gegenstand leuchtet 1 Stunde hell.'], ['Thaumaturgie', 0, 'Kleine Wundererscheinungen.'], ['Wunden heilen', 1, 'Berührung: 1W8 + WEI-Mod TP heilen.'], ['Segen', 1, 'Bis zu 3 Kreaturen addieren 1W4 auf Angriffe und Rettungswürfe.'], ['Lenkendes Geschoss', 1, 'Fernangriff, 4W6 gleißender Schaden, nächster Angriff mit Vorteil.']],
    features: [['Zauberwirken', 'Wirkt Klerikerzauber mit Weisheit.'], ['Göttliche Domäne: Leben', 'Heilzauber heilen zusätzlich 2 + Zauberstufe TP.']],
    gear: [['schuppen', true], ['streitkolben', true], ['wappenschild', true], ['symbol', false], ['guertel', true], ['rucksack', true]],
    description: 'Heiler und Stütze der Gruppe.' },
  { name: 'Magier', hitDie: 6, saves: ['int', 'wis'], primary: ['int'], baseAc: (d) => 10 + d, acNote: 'Keine Rüstung', skillChoices: ['arkane_kunde', 'geschichte', 'heilkunde', 'motiv_erkennen', 'nachforschungen', 'religion'], skillCount: 2,
    attacks: [meleeAtk('Kampfstab', 'str', '1W6', 'Wucht')], spellcasting: 'int', slots1: 2,
    spells: [['Feuerpfeil', 0, 'Fernangriff mit Zauber, 1W10 Feuerschaden.'], ['Magierhand', 0, 'Geisterhafte Hand bewegt kleine Gegenstände.'], ['Licht', 0, 'Ein Gegenstand leuchtet 1 Stunde hell.'], ['Magisches Geschoss', 1, 'Drei Pfeile treffen automatisch, je 1W4 + 1 Energieschaden.'], ['Schild', 1, 'Reaktion: +5 RK bis zu deinem nächsten Zug.'], ['Schlaf', 1, '5W8 TP an Kreaturen schlafen ein.']],
    features: [['Zauberwirken', 'Wirkt Magierzauber mit Intelligenz aus dem Zauberbuch.'], ['Arkane Erholung', 'Einmal pro Tag bei kurzer Rast verbrauchte Zauberplätze zurückgewinnen.']],
    gear: [['robe', true], ['kampfstab', true], ['buch', true], ['dolch', false], ['rucksack', true]],
    description: 'Mächtige Zauber, aber zerbrechlich.' },
  { name: 'Hexenmeister', hitDie: 8, saves: ['wis', 'cha'], primary: ['cha'], baseAc: (d) => 11 + d, acNote: 'Lederrüstung', skillChoices: ['arkane_kunde', 'einschuechtern', 'geschichte', 'nachforschungen', 'naturkunde', 'religion', 'taeuschen'], skillCount: 2,
    attacks: [meleeAtk('Dolch', 'dex', '1W4', 'Stich')], spellcasting: 'cha', slots1: 1,
    spells: [['Schauriger Strahl', 0, 'Fernangriff mit Zauber, 1W10 Energieschaden.'], ['Kleine Illusion', 0, 'Ein Geräusch oder Bild erschaffen.'], ['Hexenfluch', 1, 'Zusätzlich 1W6 nekrotischer Schaden gegen ein verfluchtes Ziel.'], ['Höllischer Tadel', 1, 'Reaktion: 2W10 Feuerschaden gegen einen Angreifer.']],
    features: [['Pakt mit einem Schutzpatron', 'Deine Magie stammt aus einem Pakt. Zauberplätze kehren nach kurzer Rast zurück.']],
    gear: [['leder', true], ['dolch', true], ['kristallkugel', true], ['dolch', false], ['guertel', true], ['rucksack', true]],
    description: 'Zauberer mit geheimnisvollem Pakt.' },
  { name: 'Barde', hitDie: 8, saves: ['dex', 'cha'], primary: ['cha'], baseAc: (d) => 11 + d, acNote: 'Lederrüstung', skillChoices: ['auftreten', 'ueberzeugen', 'taeuschen', 'motiv_erkennen', 'geschichte', 'akrobatik', 'wahrnehmung', 'fingerfertigkeit'], skillCount: 3,
    attacks: [meleeAtk('Rapier', 'dex', '1W8', 'Stich')], spellcasting: 'cha', slots1: 2,
    spells: [['Gehässiger Spott', 0, 'Ziel macht WEI-Rettungswurf oder erleidet 1W4 psychischen Schaden und Nachteil.'], ['Magierhand', 0, 'Geisterhafte Hand bewegt kleine Gegenstände.'], ['Wunden heilen', 1, 'Berührung: 1W8 + CHA-Mod TP heilen.'], ['Donnerwoge', 1, 'Welle aus Donner: 2W8 Schaden und Zurückstoßen.']],
    features: [['Bardische Inspiration', 'Bonusaktion: Verbündeter erhält 1W6 für einen Wurf (CHA-Mod pro langer Rast).']],
    gear: [['leder', true], ['rapier', true], ['dolch', true], ['guertel', true], ['rucksack', true]],
    description: 'Charismatischer Unterstützer und Redner.' },
  { name: 'Druide', hitDie: 8, saves: ['int', 'wis'], primary: ['wis'], baseAc: (d) => 11 + d + 2, acNote: 'Lederrüstung + Holzschild', skillChoices: ['arkane_kunde', 'heilkunde', 'motiv_erkennen', 'naturkunde', 'religion', 'wahrnehmung', 'ueberlebenskunst', 'mit_tieren_umgehen'], skillCount: 2,
    attacks: [meleeAtk('Kampfstab', 'str', '1W6', 'Wucht')], spellcasting: 'wis', slots1: 2,
    spells: [['Dornenpeitsche', 0, 'Nahangriff mit Zauber (9 m), 1W6 Stichschaden, zieht Ziel heran.'], ['Druidenkunst', 0, 'Kleine Naturphänomene.'], ['Wunden heilen', 1, 'Berührung: 1W8 + WEI-Mod TP heilen.'], ['Verstricken', 1, 'Ranken halten Kreaturen in einem Bereich fest.']],
    features: [['Druidisch', 'Geheime Sprache der Druiden.'], ['Zauberwirken', 'Wirkt Druidenzauber mit Weisheit.']],
    gear: [['leder', true], ['kampfstab', true], ['rundschild', true], ['guertel', true], ['rucksack', true]],
    description: 'Naturmagier und Heiler.' },
  { name: 'Mönch', hitDie: 8, saves: ['str', 'dex'], primary: ['dex', 'wis'], baseAc: (d) => 10 + d + 2, acNote: 'Ungerüstete Verteidigung (10 + GES + WEI)', skillChoices: ['akrobatik', 'athletik', 'geschichte', 'motiv_erkennen', 'religion', 'heimlichkeit'], skillCount: 2,
    attacks: [meleeAtk('Waffenloser Schlag', 'dex', '1W4', 'Wucht'), meleeAtk('Kurzschwert', 'dex', '1W6', 'Stich')],
    features: [['Kampfkunst', 'Waffenloser Schlag als Bonusaktion nach einem Angriff.'], ['Ungerüstete Verteidigung', 'Ohne Rüstung: RK = 10 + GES-Mod + WEI-Mod.']],
    gear: [['kurzschwert', true], ['dolch', false, 5], ['schaerpe', true], ['rucksack', true]],
    description: 'Schneller Kampfkünstler ohne Rüstung.' },
  { name: 'Zauberer', hitDie: 6, saves: ['con', 'cha'], primary: ['cha'], baseAc: (d) => 10 + d, acNote: 'Keine Rüstung', skillChoices: ['arkane_kunde', 'einschuechtern', 'motiv_erkennen', 'religion', 'taeuschen', 'ueberzeugen'], skillCount: 2,
    attacks: [meleeAtk('Dolch', 'dex', '1W4', 'Stich')], spellcasting: 'cha', slots1: 2,
    spells: [['Feuerpfeil', 0, 'Fernangriff mit Zauber, 1W10 Feuerschaden.'], ['Kältestrahl', 0, '1W8 Kälteschaden, Ziel wird 3 m langsamer.'], ['Magisches Geschoss', 1, 'Drei Pfeile treffen automatisch, je 1W4 + 1 Energieschaden.'], ['Brennende Hände', 1, 'Flammenkegel: 3W6 Feuerschaden.']],
    features: [['Zauberwirken', 'Wirkt Zauber mit Charisma aus angeborener Magie.'], ['Wilde Magie', 'Deine Magie ist manchmal unberechenbar.']],
    gear: [['robe', true], ['dolch', true], ['kristallkugel', true], ['rucksack', true]],
    description: 'Angeborene, wilde Magie.' },
];

/** Hausregel Eldoria: Grundwerte nach Klasse + Volksbonus, dazu Bonuspunkte zum freien Verteilen. */
export const BONUS_POINTS = 8;
export const BONUS_MAX_PER_ABILITY = 2;
export const START_ABILITY_CAP = 18;

export function raceBonus(race: string, a: Ability): number {
  return RACES.find((r) => r.name === race)?.bonuses[a] ?? 0;
}

/** Wie viele Bonuspunkte darf dieses Attribut noch bekommen? */
export function bonusRoom(base: number, race: string, a: Ability, bonus: number, spent: number): boolean {
  return bonus < BONUS_MAX_PER_ABILITY && spent < BONUS_POINTS && base + raceBonus(race, a) + bonus < START_ABILITY_CAP;
}

/** Standard-Attributsreihe für schnelle Charaktererstellung. */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

export function suggestedAbilities(cls: ClassPreset): Record<Ability, number> {
  const order: Ability[] = [...cls.primary, ...(['con', 'dex', 'wis', 'str', 'cha', 'int'] as Ability[]).filter((a) => !cls.primary.includes(a))];
  const unique = Array.from(new Set(order)).slice(0, 6);
  const r = {} as Record<Ability, number>;
  unique.forEach((a, i) => (r[a] = STANDARD_ARRAY[i]));
  return r;
}

export function emptyCharacter(): Character {
  return {
    id: uid(), name: '', player: '', race: '', className: '', background: '', backstory: '',
    level: 1, xp: 0,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    hp: 8, maxHp: 8, tempHp: 0, ac: 10, acMode: 'auto', acMisc: 0, acMiscLabel: '', appearance: defaultAppearance(), speed: 9, initiativeMisc: 0, hitDie: 8,
    savingThrows: [], skills: {}, attacks: [], classFeatures: [], traits: [], spells: [], spellSlots: [],
    conditions: [], inventory: [], gold: 10, deathSaves: { successes: 0, failures: 0 }, notes: '', hitDiceUsed: 0, featureUses: {}, goal: '', flaw: '', bond: '', heroPoint: true,
  };
}

/** Baut einen spielbaren Stufe-1-Charakter aus Volk, Klasse und Basisattributen. */
export function buildCharacter(opts: { name: string; player: string; race: string; className: string; base: Record<Ability, number>; skills: SkillId[]; background: string; backstory: string; portrait?: string; appearance?: Character['appearance']; goal?: string; flaw?: string; bond?: string }): Character {
  const race = RACES.find((r) => r.name === opts.race) ?? RACES[0];
  const cls = CLASSES.find((c) => c.name === opts.className) ?? CLASSES[0];
  const abilities = { ...opts.base };
  (Object.keys(race.bonuses) as Ability[]).forEach((a) => (abilities[a] = Math.min(START_ABILITY_CAP, abilities[a] + (race.bonuses[a] ?? 0))));
  const conMod = abilityMod(abilities.con);
  const maxHp = Math.max(1, cls.hitDie + conMod);
  const feat = (x: [string, string]): Feature => ({ id: uid(), name: x[0], description: x[1] });
  const spells: Spell[] = (cls.spells ?? []).map(([name, level, description]) => enrichSpell({ id: uid(), name, level, description, prepared: true }));
  const slots: SpellSlotLevel[] = cls.slots1 ? [{ level: 1, max: cls.slots1, used: 0 }] : [];
  const skills: Character['skills'] = {};
  opts.skills.forEach((s) => (skills[s] = 1));
  const ch: Character = {
    ...emptyCharacter(),
    name: opts.name.trim(), player: opts.player.trim(), race: race.name, className: cls.name,
    background: opts.background, backstory: opts.backstory, portrait: opts.portrait, goal: opts.goal ?? '', flaw: opts.flaw ?? '', bond: opts.bond ?? '',
    appearance: opts.appearance ?? defaultAppearance(race.name),
    abilities, hp: maxHp, maxHp, speed: race.speed, hitDie: cls.hitDie,
    acMode: 'auto', acMisc: cls.name === 'Kämpfer' ? 1 : 0, acMiscLabel: cls.name === 'Kämpfer' ? 'Kampfstil Verteidigung' : '',
    savingThrows: [...cls.saves], skills,
    // Angriffe ergeben sich aus den angelegten Waffen – nur Sonderangriffe werden manuell geführt
    attacks: cls.name === 'Mönch' ? [{ id: uid(), name: 'Waffenloser Schlag', ability: 'dex', proficient: true, bonusExtra: 0, damage: '1W4', damageType: 'Wucht', notes: 'Kampfkunst' }] : [],
    classFeatures: cls.features.map(feat), traits: race.traits.map(feat),
    spellcastingAbility: cls.spellcasting, spells, spellSlots: slots,
    gold: 15,
    inventory: [],
  };
  ch.inventory = startingGear(cls);
  const toEquip = ch.inventory.filter((i) => i.equipped);
  toEquip.forEach((i) => (i.equipped = false));
  toEquip.forEach((i) => equipItem(ch, i.id));
  ch.ac = 10;
  return ch;
}

export function startingGear(cls: ClassPreset): Item[] {
  return cls.gear.map(([id, equipped, qty]) => {
    const g = GEAR_BY_ID[id];
    return { id: uid(), name: g.name, description: g.description, category: g.category, quantity: qty ?? 1, value: g.value, weight: g.weight, rarity: 'gewoehnlich', icon: g.category === 'waffe' ? 'sword' : g.category === 'ruestung' ? 'shield' : g.category === 'magisch' ? 'sparkles' : 'package', gearId: id, equipped, condition: 'intakt' } as Item;
  });
}
