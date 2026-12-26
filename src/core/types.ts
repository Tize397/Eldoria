// Zentrales Datenmodell von Eldoria.
// Alles hier ist reines TypeScript ohne UI-Abhängigkeiten, damit Regelberechnung,
// Speicherung und eine spätere KI-Anbindung dieselben Strukturen nutzen können.

export const SCHEMA_VERSION = 3;
export const APP_VERSION = '2.0.0';

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITIES: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export type ItemCategory = 'waffe' | 'ruestung' | 'trank' | 'nahrung' | 'quest' | 'magisch' | 'sonstiges';
export type Rarity = 'gewoehnlich' | 'ungewoehnlich' | 'selten' | 'sehr_selten' | 'legendaer';

export interface Item {
  id: string;
  name: string;
  description: string;
  category: ItemCategory;
  quantity: number;
  weight?: number; // in kg, optional
  value: number; // Wert in Gold pro Stück
  rarity: Rarity;
  icon: string; // Icon-Schlüssel (siehe ui/icons)
  equipped?: boolean;
  /** Ausrüstungstyp aus dem Katalog (core/equipment.ts) – bestimmt Werte und Darstellung */
  gearId?: string;
  /** belegter Platz, wenn angelegt (z. B. Haupthand/Nebenhand) */
  slotUsed?: EquipSlot;
  magicBonus?: number;
  condition?: ItemCondition;
  /** Farbe in der Figurendarstellung (Umhang, Schild, Robe …) */
  color?: string;
}

export type ItemCondition = 'intakt' | 'beschaedigt' | 'zerstoert';
export type EquipSlot = 'armor' | 'head' | 'mainHand' | 'offHand' | 'cloak' | 'back' | 'hands' | 'neck' | 'ring' | 'belt' | 'shoulders' | 'waist';

export interface Appearance {
  build: 'auto' | 'mensch' | 'elf' | 'zwerg' | 'halbling' | 'ork';
  skin: string;
  hair: 'kurz' | 'lang' | 'zopf' | 'glatze' | 'irokese' | 'wild' | 'dutt' | 'locken';
  hairColor: string;
  beard: 'keiner' | 'stoppeln' | 'kinnbart' | 'vollbart' | 'zwergenbart' | 'schnurrbart';
  eyes: string;
  ears: 'auto' | 'mensch' | 'spitz';
  horns: 'keine' | 'widder' | 'spitz';
  expression: 'neutral' | 'laecheln' | 'grimmig';
  scar: boolean;
  warpaint: boolean;
  shirt: 'keins' | 'tunika' | 'hemd';
  shirtColor: string;
  pants: 'hose' | 'rock';
  pantsColor: string;
  boots: 'stiefel' | 'sandalen' | 'barfuss';
  bootsColor: string;
  showMagic: boolean;
}

export interface Attack {
  id: string;
  name: string;
  ability: Ability; // für automatischen Angriffsbonus
  proficient: boolean;
  bonusExtra: number; // z. B. +1 magische Waffe
  damage: string; // z. B. "1W8"
  damageType: string;
  notes: string;
}

export interface Feature {
  id: string;
  name: string;
  description: string;
}

export interface Spell {
  id: string;
  name: string;
  level: number; // 0 = Zaubertrick
  description: string;
  prepared: boolean;
  // Mechanik (optional; wird bei bekannten Zaubern automatisch ergänzt)
  kind?: 'angriff' | 'rettungswurf' | 'auto' | 'heilung' | 'effekt';
  damage?: string;
  damageType?: string;
  save?: Ability;
}

export interface SpellSlotLevel {
  level: number; // 1–9
  max: number;
  used: number;
}

export type SkillId =
  | 'akrobatik' | 'arkane_kunde' | 'athletik' | 'auftreten' | 'einschuechtern' | 'fingerfertigkeit'
  | 'geschichte' | 'heilkunde' | 'heimlichkeit' | 'mit_tieren_umgehen' | 'motiv_erkennen' | 'nachforschungen'
  | 'naturkunde' | 'religion' | 'taeuschen' | 'ueberlebenskunst' | 'ueberzeugen' | 'wahrnehmung';

export type Proficiency = 0 | 1 | 2; // 0 = keine, 1 = geübt, 2 = Expertise

export interface Character {
  id: string;
  name: string;
  player: string;
  race: string;
  className: string;
  background: string;
  backstory: string;
  portrait?: string; // Data-URL, verkleinert
  level: number;
  xp: number;
  abilities: Record<Ability, number>;
  hp: number;
  maxHp: number;
  tempHp: number;
  ac: number; // nur bei acMode 'manuell' maßgeblich
  acMode: 'auto' | 'manuell';
  acMisc: number; // Sonderboni, z. B. Kampfstil Verteidigung
  acMiscLabel: string;
  appearance: Appearance;
  speed: number; // Meter
  initiativeMisc: number;
  hitDie: number; // z. B. 10 für W10
  savingThrows: Ability[];
  skills: Partial<Record<SkillId, Proficiency>>;
  attacks: Attack[];
  classFeatures: Feature[];
  traits: Feature[];
  spellcastingAbility?: Ability;
  spells: Spell[];
  spellSlots: SpellSlotLevel[];
  conditions: string[];
  inventory: Item[];
  gold: number;
  deathSaves: { successes: number; failures: number };
  notes: string;
  hitDiceUsed: number; // verbrauchte Trefferwürfel (kurze Rast)
  featureUses: Record<string, number>; // verbrauchte Einsätze je Fähigkeit
  goal: string; // Was treibt den Helden an?
  flaw: string; // Schwäche
  bond: string; // Verbindung zum anderen Helden
  heroPoint: boolean; // Heldenmut: einmal Vorteil auf einen Wurf
}

export type MarkerType =
  // Weltkarte
  | 'kingdom' | 'city' | 'village' | 'forest' | 'mountain' | 'river' | 'lake' | 'ruin' | 'dungeon' | 'special'
  // Orts- und Dungeonkarten
  | 'room' | 'door' | 'trap' | 'secret' | 'treasure' | 'npc' | 'enemy' | 'note';

export interface MapMarker {
  id: string;
  type: MarkerType;
  name: string;
  x: number;
  y: number;
  description: string; // öffentlich
  knownInfo: string; // was die Gruppe weiß
  dmNotes: string; // nur Spielleiter
  discovered: boolean;
  linkedMapId?: string; // Detailkarte zu diesem Ort
}

export interface MapArea {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'room' | 'corridor' | 'secret' | 'area';
  discovered: boolean;
  description: string;
  dmNotes: string;
}

export type MapKind = 'world' | 'region' | 'local' | 'dungeon';
export type MapBackground = 'eldoria-world' | 'parchment' | 'grid' | 'image';

export interface GameMap {
  id: string;
  name: string;
  kind: MapKind;
  background: MapBackground;
  imageData?: string;
  width: number;
  height: number;
  description: string;
  parentLocationId?: string;
  markers: MapMarker[];
  areas: MapArea[];
  createdAt: string;
}

export type QuestStatus = 'unbekannt' | 'aktiv' | 'abgeschlossen' | 'fehlgeschlagen';

export interface Quest {
  id: string;
  title: string;
  description: string;
  giver: string;
  status: QuestStatus;
  reward: string;
  locationId?: string;
  locationName: string;
  hints: string;
  receivedAt: string; // ISO-Datum
  isMain: boolean;
  dmNotes: string;
}

export interface JournalEntry {
  id: string;
  date: string; // ISO-Zeitpunkt (reale Zeit)
  ingameDate: string;
  title: string;
  text: string;
  important: boolean;
  tags: string[];
}

export type NpcRelation = 'verbuendet' | 'freundlich' | 'neutral' | 'misstrauisch' | 'feindlich' | 'unbekannt';
export type NpcStatus = 'lebendig' | 'verschollen' | 'tot' | 'unbekannt';

export interface Npc {
  id: string;
  name: string;
  image?: string;
  description: string;
  personality: string;
  location: string;
  relation: NpcRelation;
  knownInfo: string;
  secrets: string; // nur Spielleiter
  status: NpcStatus;
  known: boolean; // ist der Gruppe bekannt?
  important: boolean;
  trust?: number; // Vertrauen −3 … +3
  memories?: string[]; // woran sich die Person bei der Gruppe erinnert
  look?: Appearance; // gezeichnetes Porträt
  wears?: string[]; // Katalog-IDs der Kleidung im Porträt
}

export interface EnemyTemplate {
  id: string;
  name: string;
  maxHp: number;
  ac: number;
  speed: number;
  initiativeBonus: number;
  attacks: string;
  notes: string;
  xp?: number;
  saves?: Partial<Record<Ability, number>>;
  traits?: EnemyTrait[]; // Besonderheiten, die die App selbst anwendet
  multi?: number; // Angriffe pro Zug
  gold?: string; // Beute, z. B. „1W6“
  undead?: boolean;
  hidden?: boolean; // Spoiler: nur in der Spielleiteransicht
}

export type EnemyTrait = 'rudel' | 'umwerfen' | 'gift' | 'netz' | 'zaeh' | 'wuchtanfaellig' | 'flink' | 'aggressiv' | 'dunkelsicht';

export type UnitSide = 'player' | 'ally' | 'enemy';

export interface CombatUnit {
  id: string;
  name: string;
  side: UnitSide;
  characterId?: string; // verknüpfter Spielercharakter → Lebenspunkte kommen vom Charakter
  hp: number;
  maxHp: number;
  ac: number;
  speed: number; // Meter
  initiative: number | null;
  x: number | null; // Rasterfeld, null = nicht platziert
  y: number | null;
  conditions: string[];
  movedThisTurn: number; // Meter
  initBonus?: number; // Initiativebonus (Gegner aus Vorlage)
  attacks?: string; // Angriffe der Gegnervorlage, z. B. „Krummsäbel +4 (1W6+2)“
  notes?: string;
  color: string;
  kind?: string; // Name der Gegnervorlage
  xp?: number;
  saves?: Partial<Record<Ability, number>>;
  traits?: EnemyTrait[];
  multi?: number;
  gold?: string;
  undead?: boolean;
  // Was in diesem Zug schon verbraucht ist
  acted?: boolean;
  attacksLeft?: number; // weitere Angriffe derselben Angriffsaktion
  bonusUsed?: boolean;
  reacted?: boolean; // Reaktion verbraucht (bis zum eigenen nächsten Zug)
  sneaked?: boolean; // Hinterhältiger Angriff in diesem Zug genutzt
  attackedWith?: boolean; // hat in diesem Zug mit einer Waffe angegriffen
  // Wirkungen mit kurzer Dauer
  dodging?: boolean; // weicht aus bis zum eigenen nächsten Zug
  disengaged?: boolean;
  dashed?: number; // zusätzliche Bewegung (Sprint)
  shielded?: boolean; // Zauber „Schild“: +5 RK bis zum eigenen nächsten Zug
  marked?: boolean; // nächster Angriff gegen dieses Ziel hat Vorteil
  rattled?: boolean; // eigener nächster Angriff hat Nachteil
  slowed?: boolean; // 3 m langsamer in diesem Zug
  inspired?: boolean; // +1W6 auf den nächsten Angriff
  blessed?: boolean; // +1W4 auf Angriffe
  raging?: boolean;
  hexedBy?: string; // Einheit, deren Treffer +1W6 anrichten
  holdDc?: number; // SG zum Befreien (Netz, Ranken)
  heldBy?: string; // Einheit, deren Zauber festhält
  webUsed?: boolean;
  revealed?: boolean; // hat sich im Dunkeln durch einen Angriff verraten
  concentration?: string; // aufrechterhaltener Zauber
  autoShield?: boolean; // „Schild“ automatisch wirken, wenn es einen Treffer verhindert
  autoRebuke?: boolean; // „Höllischer Tadel“ automatisch
}

export interface Combat {
  id: string;
  name: string;
  cols: number;
  rows: number;
  units: CombatUnit[];
  round: number;
  turnIndex: number; // Index in der Initiative-Reihenfolge
  started: boolean;
  obstacles: { x: number; y: number; t?: string }[]; // t = Geländeart (siehe arenas.ts)
  log: string[];
  arenaId?: string;
  ground?: string; // Bodenfarbe der Arena
  loose?: boolean; // Regeln gelockert (Korrekturen durch den Spielleiter)
  dark?: boolean; // Dunkelheit: Sicht nur mit Licht oder Dunkelsicht
  rewarded?: boolean;
}

export interface DiceTerm {
  count: number;
  sides: number;
  rolls: number[];
  kept: number[]; // tatsächlich gewertete Würfe (Vorteil/Nachteil)
}

export type RollMode = 'normal' | 'vorteil' | 'nachteil';

export interface DiceRoll {
  id: string;
  timestamp: string;
  expression: string;
  label: string;
  roller: string;
  mode: RollMode;
  terms: DiceTerm[];
  modifier: number;
  total: number;
  dc?: number;
  success?: boolean; // nur gesetzt, wenn ein Schwierigkeitsgrad hinterlegt wurde
  natural?: number; // natürlicher W20-Wurf, falls genau ein W20
}

export interface PartyResource {
  id: string;
  name: string;
  current: number;
  max?: number;
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface PartyPosition {
  mapId: string;
  x: number;
  y: number;
  locationId?: string;
}

/** Spielzeit: fortlaufender Tag (1 = 1. Frostmond des Jahres 1042) und Stunde (0–24, auch Bruchteile). */
export interface GameTime { day: number; hour: number }

export interface ClockStep { text: string; dm?: string }

/** Bedrohungs- oder Fortschrittsuhr: füllt sich Abschnitt für Abschnitt. */
export interface Clock {
  id: string;
  name: string;
  kind: 'bedrohung' | 'fortschritt';
  segments: number;
  filled: number;
  visible: boolean; // sehen die Spieler die Uhr?
  everyDays?: number; // rückt von selbst alle x Tage vor
  nextDay?: number;
  paused?: boolean;
  finaleAtFullMoon?: boolean; // letzter Abschnitt füllt sich nur bei Vollmond
  description: string;
  dmNotes: string;
  steps: ClockStep[]; // steps[i] geschieht, wenn Abschnitt i+1 voll ist
}

export type HandoutKind = 'brief' | 'aushang' | 'chronik' | 'inschrift' | 'karte' | 'notiz';
export type SealKind = 'schlange' | 'flamme' | 'krone';

/** Fundstück: Brief, Aushang, Inschrift … das die Spieler wirklich ansehen können. */
export interface Handout {
  id: string;
  title: string;
  kind: HandoutKind;
  text: string;
  from: string;
  seal?: SealKind;
  sealed?: boolean; // noch versiegelt: Text erst nach dem Öffnen lesbar
  found: boolean;
  foundOn?: string;
  dmNotes: string;
}

export interface PartyLight { kind: 'Fackel' | 'Laterne' | 'Lichtzauber'; hoursLeft: number }

export interface Campaign {
  schemaVersion: number;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  chapter: string;
  ingameDate: string;
  partyGold: number;
  partyResources: PartyResource[];
  partyInventory: Item[];
  characters: Character[];
  maps: GameMap[];
  activeWorldMapId: string;
  party: PartyPosition;
  quests: Quest[];
  journal: JournalEntry[];
  npcs: Npc[];
  enemies: EnemyTemplate[];
  combat: Combat | null;
  diceLog: DiceRoll[];
  tasks: TaskItem[];
  dmBriefing: string; // Hintergrund der Kampagne für den Spielleiter
  time: GameTime;
  weatherSeed: number;
  clocks: Clock[];
  handouts: Handout[];
  light: PartyLight | null;
  lastLongRest: number; // Spielstunde (Tag × 24 + Stunde) der letzten langen Rast
  lastPlayed?: string; // echte Zeit der letzten Sitzung (für den Rückblick)
}

export interface Snapshot {
  id: string;
  name: string;
  createdAt: string;
  auto: boolean;
  schemaVersion: number;
  appVersion: string;
  revision: number;
  data: Campaign;
}
