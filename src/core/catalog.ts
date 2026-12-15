// Gemeinsamer Gegenstandskatalog: Ausrüstung (equipment.ts) + Verbrauchsgüter und Abenteuerbedarf.
// Wird für die Auswahl im Inventar und für die Zusammenfassung an den Dungeon Master genutzt.
import type { Item, ItemCategory, Rarity } from './types';
import { GEAR, type GearDef } from './equipment';
import { uid } from './id';

export interface CatalogEntry {
  id: string;
  name: string;
  category: ItemCategory;
  group: CatalogGroup;
  value: number;
  weight?: number;
  description: string;
  icon: string;
  rarity: Rarity;
  gearId?: string;
  heal?: string; // Heiltränke: Würfelausdruck
  quantity?: number;
}

export type CatalogGroup = 'Waffen' | 'Rüstungen' | 'Schilde' | 'Kopf' | 'Umhänge & Taschen' | 'Schmuck & Magie' | 'Zauberfokus' | 'Tränke & Heilung' | 'Abenteuerbedarf' | 'Wertsachen & Quest';

export const CATALOG_GROUPS: CatalogGroup[] = ['Waffen', 'Rüstungen', 'Schilde', 'Kopf', 'Zauberfokus', 'Umhänge & Taschen', 'Schmuck & Magie', 'Tränke & Heilung', 'Abenteuerbedarf', 'Wertsachen & Quest'];

const ICONS: Record<ItemCategory, string> = { waffe: 'sword', ruestung: 'shield', trank: 'flask', nahrung: 'food', quest: 'scroll', magisch: 'sparkles', sonstiges: 'package' };

function gearGroup(g: GearDef): CatalogGroup {
  if (g.weapon && !g.weapon.focus) return 'Waffen';
  if (g.armor) return 'Rüstungen';
  if (g.shield) return 'Schilde';
  if (g.slot === 'head') return 'Kopf';
  if (['zauberstab', 'kristallkugel', 'kristall', 'buch', 'symbol'].includes(g.id)) return 'Zauberfokus';
  if (['cloak', 'back', 'belt', 'waist', 'shoulders'].includes(g.slot)) return 'Umhänge & Taschen';
  if (['ring', 'neck'].includes(g.slot) || g.acBonus || g.saveBonus) return 'Schmuck & Magie';
  return 'Abenteuerbedarf';
}

function gearDescription(g: GearDef): string {
  if (g.description) return g.description;
  if (g.weapon?.damage) return `${g.weapon.damage} ${g.weapon.type}${g.weapon.versatile ? `, beidhändig ${g.weapon.versatile}` : ''}${g.weapon.range ? `, ${g.weapon.range}` : ''}${g.weapon.twoHanded ? ', zweihändig' : ''}${g.weapon.finesse ? ', Finesse' : ''}`;
  return '';
}

const C = (id: string, name: string, group: CatalogGroup, category: ItemCategory, value: number, description: string, extra: Partial<CatalogEntry> = {}): CatalogEntry =>
  ({ id, name, group, category, value, description, icon: ICONS[category], rarity: 'gewoehnlich', ...extra });

const GOODS: CatalogEntry[] = [
  C('heiltrank', 'Heiltrank', 'Tränke & Heilung', 'trank', 50, 'Heilt 2W4 + 2 TP. Trinken kostet eine Aktion.', { heal: '2W4+2', weight: 0.25 }),
  C('heiltrank_gross', 'Großer Heiltrank', 'Tränke & Heilung', 'trank', 150, 'Heilt 4W4 + 4 TP.', { heal: '4W4+4', weight: 0.25, rarity: 'ungewoehnlich' }),
  C('heiltrank_klein', 'Kleiner Heiltrank', 'Tränke & Heilung', 'trank', 25, 'Heilt 1W4 + 2 TP.', { heal: '1W4+2', weight: 0.25 }),
  C('gegengift', 'Gegengift', 'Tränke & Heilung', 'trank', 50, 'Vorteil auf Rettungswürfe gegen Gift für 1 Stunde.', { weight: 0.25 }),
  C('heilerset', 'Heilerset', 'Tränke & Heilung', 'sonstiges', 5, 'Stabilisiert eine Kreatur mit 0 TP ohne Probe (10 Anwendungen).', { weight: 1.5 }),
  C('heilkraeuter', 'Heilkräuter', 'Tränke & Heilung', 'sonstiges', 2, 'Getrocknete Kräuter, z. B. für Tränke oder Tee.', { weight: 0.1 }),
  C('rationen', 'Tagesration', 'Abenteuerbedarf', 'nahrung', 0.5, 'Proviant für einen Tag.', { weight: 1, quantity: 5 }),
  C('wasserschlauch', 'Wasserschlauch', 'Abenteuerbedarf', 'nahrung', 0.2, 'Fasst etwa 2 Liter.', { weight: 2.5 }),
  C('seil', 'Hanfseil (15 m)', 'Abenteuerbedarf', 'sonstiges', 1, '15 Meter Seil.', { weight: 5 }),
  C('pfeile', 'Pfeile', 'Abenteuerbedarf', 'waffe', 1, 'Munition für Bögen.', { weight: 0.5, quantity: 20 }),
  C('bolzen', 'Armbrustbolzen', 'Abenteuerbedarf', 'waffe', 1, 'Munition für Armbrüste.', { weight: 0.75, quantity: 20 }),
  C('zunder', 'Zunderkästchen', 'Abenteuerbedarf', 'sonstiges', 0.5, 'Feuerstein und Zunder zum Feuermachen.', { weight: 0.5 }),
  C('kletterhaken', 'Kletterhaken', 'Abenteuerbedarf', 'sonstiges', 0.05, 'Zum Klettern und Sichern.', { weight: 0.125, quantity: 5 }),
  C('brecheisen', 'Brecheisen', 'Abenteuerbedarf', 'sonstiges', 2, 'Vorteil auf Stärkeproben beim Aufhebeln.', { weight: 2.5 }),
  C('diebeswerkzeug', 'Diebeswerkzeug', 'Abenteuerbedarf', 'sonstiges', 25, 'Zum Öffnen von Schlössern und Entschärfen von Fallen.', { weight: 0.5 }),
  C('kerzen', 'Kerzen', 'Abenteuerbedarf', 'sonstiges', 0.01, 'Spenden 1 Stunde schwaches Licht.', { quantity: 5 }),
  C('schlafsack', 'Schlafsack', 'Abenteuerbedarf', 'sonstiges', 1, 'Für die Nacht unter freiem Himmel.', { weight: 3.5 }),
  C('zelt', 'Zelt (2 Personen)', 'Abenteuerbedarf', 'sonstiges', 2, 'Einfaches Zelt.', { weight: 10 }),
  C('oel', 'Lampenöl', 'Abenteuerbedarf', 'sonstiges', 0.1, 'Brennt 6 Stunden in einer Laterne.', { weight: 0.5 }),
  C('weihwasser', 'Weihwasser', 'Tränke & Heilung', 'trank', 25, 'Wurfwaffe gegen Untote und Unholde: 2W6 gleißender Schaden.', { weight: 0.5 }),
  C('schriftrolle', 'Zauberschriftrolle', 'Schmuck & Magie', 'magisch', 50, 'Enthält einen Zauber, der einmal gewirkt werden kann.', { rarity: 'ungewoehnlich' }),
  C('edelstein', 'Edelstein', 'Wertsachen & Quest', 'sonstiges', 50, 'Ein geschliffener Edelstein.'),
  C('goldring', 'Goldring', 'Wertsachen & Quest', 'sonstiges', 25, 'Schmuck ohne magische Wirkung.'),
  C('schluessel', 'Schlüssel', 'Wertsachen & Quest', 'quest', 0, 'Öffnet ein bestimmtes Schloss.'),
  C('brief', 'Versiegelter Brief', 'Wertsachen & Quest', 'quest', 0, 'Ein Brief mit Siegel.'),
  C('karte', 'Karte', 'Wertsachen & Quest', 'quest', 0, 'Eine Landkarte oder Wegskizze.'),
];

export const CATALOG: CatalogEntry[] = [
  ...GEAR.map((g): CatalogEntry => ({ id: g.id, name: g.name, category: g.category, group: gearGroup(g), value: g.value, weight: g.weight, description: gearDescription(g), icon: g.weapon ? 'sword' : g.shield || g.armor ? 'shield' : ICONS[g.category], rarity: g.acBonus || g.saveBonus ? 'ungewoehnlich' : 'gewoehnlich', gearId: g.id })),
  ...GOODS,
];

export const CATALOG_BY_ID: Record<string, CatalogEntry> = Object.fromEntries(CATALOG.map((e) => [e.id, e]));

export function findCatalog(name: string): CatalogEntry | undefined {
  const n = name.trim().toLowerCase().replace(/\s*\+\d+$/, '');
  return CATALOG.find((e) => e.name.toLowerCase() === n || e.id === n);
}

/** Erstellt einen Inventargegenstand aus einem Katalogeintrag. */
export function itemFromCatalog(e: CatalogEntry, opts: { quantity?: number; magicBonus?: number; name?: string } = {}): Item {
  const magic = opts.magicBonus ?? 0;
  return {
    id: uid(),
    name: opts.name ?? (magic ? `${e.name} +${magic}` : e.name),
    description: e.description,
    category: magic && e.category !== 'waffe' && e.category !== 'ruestung' ? 'magisch' : e.category,
    quantity: opts.quantity ?? e.quantity ?? 1,
    weight: e.weight,
    value: e.value,
    rarity: magic >= 3 ? 'sehr_selten' : magic === 2 ? 'selten' : magic === 1 ? 'ungewoehnlich' : e.rarity,
    icon: e.icon,
    gearId: e.gearId,
    magicBonus: magic || undefined,
    condition: 'intakt',
  };
}

/** Heilwert eines Gegenstands (Heiltränke), anhand Katalog oder Name. */
export function healOf(item: Item): string | undefined {
  const e = findCatalog(item.name) ?? CATALOG.find((x) => x.heal && item.name.toLowerCase().includes(x.name.toLowerCase()));
  return e?.heal;
}

/** Kompakte Katalogliste für den Dungeon Master. */
export function catalogForDm(): string {
  return CATALOG_GROUPS.map((g) => {
    const items = CATALOG.filter((e) => e.group === g);
    return `${g}: ${items.map((e) => e.name + (e.heal ? ` (${e.heal})` : '')).join(', ')}`;
  }).join('\n');
}
