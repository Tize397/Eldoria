// Zentrales Datenmodell von Eldoria.
// Alles hier ist reines TypeScript ohne UI-Abhängigkeiten, damit Regelberechnung,
// Speicherung und eine spätere KI-Anbindung dieselben Strukturen nutzen können.

export const SCHEMA_VERSION = 2;
export const APP_VERSION = '1.1.0';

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
}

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
