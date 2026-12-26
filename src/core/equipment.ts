// Ausrüstung: Katalog (SRD-Werte), Namenserkennung, An-/Ablegen und daraus berechnete Werte.
// Das Inventar ist die einzige Quelle: Werte UND Figurendarstellung werden daraus abgeleitet.
import type { Ability, Character, EquipSlot, Item, ItemCategory, Appearance } from './types';
import { abilityMod, proficiencyBonus, fmtMod } from './rules';

export type GearSlot = EquipSlot | 'twoHand';

export interface GearDef {
  id: string;
  name: string;
  category: ItemCategory;
  slot: GearSlot;
  visual: string; // Schlüssel für den Figuren-Renderer
  keywords: string[]; // Erkennung über den Gegenstandsnamen (klein geschrieben)
  value: number;
  weight: number;
  description: string;
  armor?: { base: number; dexMax?: number; strReq?: number; stealthDisadv?: boolean; type: 'leicht' | 'mittel' | 'schwer' | 'kleidung' };
  shield?: number;
  weapon?: { damage: string; type: string; finesse?: boolean; ranged?: boolean; twoHanded?: boolean; light?: boolean; versatile?: string; range?: string; focus?: boolean; group?: 'einfach' | 'kriegs' };
  acBonus?: number;
  saveBonus?: number;
  colorable?: boolean;
}

const A = (id: string, name: string, visual: string, keywords: string[], armor: GearDef['armor'], value: number, weight: number, description: string): GearDef => ({ id, name, category: 'ruestung', slot: 'armor', visual, keywords, armor, value, weight, description, colorable: visual === 'robe' || visual === 'leder' || visual === 'gambeson' });
const W = (id: string, name: string, visual: string, keywords: string[], weapon: GearDef['weapon'], value: number, weight: number, slot: GearSlot = 'mainHand'): GearDef => ({ id, name, category: 'waffe', slot: weapon?.twoHanded ? 'twoHand' : slot, visual, keywords, weapon, value, weight, description: '' });
const X = (id: string, name: string, slot: GearSlot, visual: string, keywords: string[], extra: Partial<GearDef> = {}): GearDef => ({ id, name, category: 'sonstiges', slot, visual, keywords, value: 1, weight: 0.5, description: '', ...extra });

export const GEAR: GearDef[] = [
  // Rüstungen (SRD 5.1)
  A('gambeson', 'Gepolsterte Rüstung (Gambeson)', 'gambeson', ['gambeson', 'gepolstert', 'wattiert', 'steppwams'], { base: 11, type: 'leicht', stealthDisadv: true }, 5, 4, 'Leichte Rüstung: RK 11 + GES. Nachteil auf Heimlichkeit.'),
  A('leder', 'Lederrüstung', 'leder', ['lederrüstung', 'lederwams', 'lederpanzer', 'leder'], { base: 11, type: 'leicht' }, 10, 5, 'Leichte Rüstung: RK 11 + GES.'),
  A('beschlagen', 'Beschlagenes Leder', 'beschlagen', ['beschlagen', 'nietenleder', 'verstärkt'], { base: 12, type: 'leicht' }, 45, 6.5, 'Leichte Rüstung: RK 12 + GES.'),
  A('kettenhemd', 'Kettenhemd', 'kette', ['kettenhemd'], { base: 13, dexMax: 2, type: 'mittel' }, 50, 10, 'Mittelschwere Rüstung: RK 13 + GES (max. 2).'),
  A('schuppen', 'Schuppenpanzer', 'schuppen', ['schuppen'], { base: 14, dexMax: 2, type: 'mittel', stealthDisadv: true }, 50, 22.5, 'Mittelschwere Rüstung: RK 14 + GES (max. 2). Nachteil auf Heimlichkeit.'),
  A('brustplatte', 'Brustplatte', 'brustplatte', ['brustplatte', 'harnisch', 'kürass'], { base: 14, dexMax: 2, type: 'mittel' }, 400, 10, 'Mittelschwere Rüstung: RK 14 + GES (max. 2).'),
  A('kettenpanzer', 'Kettenpanzer', 'kettenpanzer', ['kettenpanzer', 'kettenrüstung', 'kette'], { base: 16, type: 'schwer', strReq: 13, stealthDisadv: true }, 75, 27.5, 'Schwere Rüstung: RK 16. Stärke 13 nötig, sonst −3 m Bewegung.'),
  A('platte', 'Plattenrüstung', 'platte', ['plattenrüstung', 'plattenpanzer', 'ritterrüstung', 'vollplatte', 'platte'], { base: 18, type: 'schwer', strReq: 15, stealthDisadv: true }, 1500, 32.5, 'Schwere Rüstung: RK 18. Stärke 15 nötig, sonst −3 m Bewegung.'),
  A('robe', 'Robe', 'robe', ['robe', 'gewand', 'kutte', 'ornat'], { base: 10, type: 'kleidung' }, 1, 2, 'Keine Rüstung: RK 10 + GES.'),
  // Schilde
  { id: 'rundschild', name: 'Holzschild', category: 'ruestung', slot: 'offHand', visual: 'rundschild', keywords: ['rundschild', 'holzschild'], shield: 2, value: 10, weight: 3, description: 'Runder Holzschild: +2 RK. Auch für Druiden geeignet.', colorable: true },
  { id: 'wappenschild', name: 'Wappenschild', category: 'ruestung', slot: 'offHand', visual: 'wappenschild', keywords: ['wappenschild', 'kampfschild', 'schild'], shield: 2, value: 10, weight: 3, description: 'Schild: +2 RK.', colorable: true },
  { id: 'turmschild', name: 'Turmschild', category: 'ruestung', slot: 'offHand', visual: 'turmschild', keywords: ['turmschild', 'setzschild', 'pavese'], shield: 2, value: 20, weight: 7, description: 'Schild: +2 RK.', colorable: true },
  // Waffen (SRD 5.1)
  W('dolch', 'Dolch', 'dolch', ['dolch', 'messer'], { group: 'einfach', damage: '1W4', type: 'Stich', finesse: true, light: true, range: 'Wurf 6/18 m' }, 2, 0.5),
  W('kurzschwert', 'Kurzschwert', 'kurzschwert', ['kurzschwert'], { group: 'kriegs', damage: '1W6', type: 'Stich', finesse: true, light: true }, 10, 1),
  W('langschwert', 'Langschwert', 'langschwert', ['langschwert', 'schwert', 'klinge'], { group: 'kriegs', damage: '1W8', type: 'Hieb', versatile: '1W10' }, 15, 1.5),
  W('zweihaender', 'Zweihänder', 'zweihaender', ['zweihänder', 'großschwert', 'bihänder'], { group: 'kriegs', damage: '2W6', type: 'Hieb', twoHanded: true }, 50, 3),
  W('rapier', 'Rapier', 'rapier', ['rapier', 'degen', 'florett'], { group: 'kriegs', damage: '1W8', type: 'Stich', finesse: true }, 25, 1),
  W('krummsaebel', 'Krummsäbel', 'krummsaebel', ['krummsäbel', 'säbel', 'scimitar'], { group: 'kriegs', damage: '1W6', type: 'Hieb', finesse: true, light: true }, 25, 1.5),
  W('handaxt', 'Handaxt', 'axt', ['handaxt', 'beil'], { group: 'einfach', damage: '1W6', type: 'Hieb', light: true, range: 'Wurf 6/18 m' }, 5, 1),
  W('streitaxt', 'Streitaxt', 'axt', ['streitaxt', 'kriegsaxt', 'axt'], { group: 'kriegs', damage: '1W8', type: 'Hieb', versatile: '1W10' }, 10, 2),
  W('zweihandaxt', 'Zweihandaxt', 'streitaxt', ['zweihandaxt', 'doppelaxt', 'große axt'], { group: 'kriegs', damage: '1W12', type: 'Hieb', twoHanded: true }, 30, 3.5),
  W('kriegshammer', 'Kriegshammer', 'kriegshammer', ['kriegshammer', 'hammer'], { group: 'kriegs', damage: '1W8', type: 'Wucht', versatile: '1W10' }, 15, 1),
  W('streitkolben', 'Streitkolben', 'streitkolben', ['streitkolben', 'morgenstern', 'keule'], { group: 'einfach', damage: '1W6', type: 'Wucht' }, 5, 2),
  W('speer', 'Speer', 'speer', ['speer', 'lanze', 'wurfspeer'], { group: 'einfach', damage: '1W6', type: 'Stich', versatile: '1W8', range: 'Wurf 6/18 m' }, 1, 1.5),
  W('hellebarde', 'Hellebarde', 'hellebarde', ['hellebarde', 'glefe', 'stangenwaffe'], { group: 'kriegs', damage: '1W10', type: 'Hieb', twoHanded: true, range: 'Reichweite 3 m' }, 20, 3),
  W('kampfstab', 'Kampfstab', 'stab', ['kampfstab', 'stab', 'wanderstab'], { group: 'einfach', damage: '1W6', type: 'Wucht', versatile: '1W8' }, 0.2, 2),
  W('zauberstab', 'Zauberstab', 'zauberstab', ['zauberstab', 'magierstab des', 'zauberrute'], { damage: '', type: '', focus: true }, 10, 0.5),
  W('kurzbogen', 'Kurzbogen', 'bogen', ['kurzbogen'], { group: 'einfach', damage: '1W6', type: 'Stich', ranged: true, twoHanded: true, range: '24/96 m' }, 25, 1),
  W('langbogen', 'Langbogen', 'bogen', ['langbogen', 'bogen'], { group: 'kriegs', damage: '1W8', type: 'Stich', ranged: true, twoHanded: true, range: '45/180 m' }, 50, 1),
  W('armbrust', 'Leichte Armbrust', 'armbrust', ['armbrust'], { group: 'einfach', damage: '1W8', type: 'Stich', ranged: true, twoHanded: true, range: '24/96 m' }, 25, 2.5),
  // Nebenhand
  X('buch', 'Zauberbuch', 'offHand', 'buch', ['zauberbuch', 'buch', 'foliant', 'grimoire'], { category: 'magisch' }),
  X('fackel', 'Fackel', 'offHand', 'fackel', ['fackel']),
  X('laterne', 'Laterne', 'offHand', 'laterne', ['laterne', 'lampe']),
  X('symbol', 'Heiliges Symbol', 'offHand', 'heiliges_symbol', ['heiliges symbol', 'symbol', 'reliquie']),
  X('kristallkugel', 'Kristallkugel', 'offHand', 'kristallkugel', ['kristallkugel', 'kugel', 'orb'], { category: 'magisch', description: 'Arkaner Zauberfokus.' }),
  X('kristall', 'Kristall (Zauberfokus)', 'offHand', 'kristallkugel', ['kristall', 'zauberfokus', 'arkaner fokus', 'fokus'], { category: 'magisch', description: 'Arkaner Zauberfokus. Magische Kristalle (+1 bis +3) erhöhen den Zauberangriff.' }),
  // Kopf
  X('nasalhelm', 'Nasalhelm', 'head', 'nasal', ['nasalhelm', 'helm'], { category: 'ruestung' }),
  X('topfhelm', 'Topfhelm', 'head', 'topf', ['topfhelm', 'kübelhelm', 'vollhelm']),
  X('fluegelhelm', 'Flügelhelm', 'head', 'fluegel', ['flügelhelm']),
  X('zaubererhut', 'Zaubererhut', 'head', 'zaubererhut', ['zaubererhut', 'spitzhut', 'magierhut'], { colorable: true }),
  X('stirnreif', 'Stirnreif', 'head', 'reif', ['stirnreif', 'diadem']),
  X('krone', 'Krone', 'head', 'krone', ['krone']),
  X('kapuze', 'Kapuze', 'head', 'kapuze', ['kapuze', 'gugel'], { colorable: true }),
  X('maske', 'Maske', 'head', 'maske', ['maske', 'halstuch']),
  // Umhänge, Taschen, Accessoires
  X('kapuzenumhang', 'Kapuzenumhang', 'cloak', 'kapuzenumhang', ['kapuzenumhang', 'kapuzenmantel'], { colorable: true }),
  X('umhang', 'Umhang', 'cloak', 'umhang', ['umhang', 'mantel', 'cape'], { colorable: true }),
  X('koecher', 'Köcher', 'back', 'koecher', ['köcher']),
  X('rucksack', 'Rucksack', 'back', 'rucksack', ['rucksack', 'tornister']),
  X('handschuhe', 'Handschuhe', 'hands', 'handschuhe', ['handschuh', 'stulpen', 'panzerhandschuh']),
  X('amulett', 'Amulett', 'neck', 'amulett', ['amulett', 'anhänger', 'halskette', 'kette um den hals', 'talisman'], { category: 'magisch' }),
  X('ring', 'Ring', 'ring', 'ring', ['ring'], { category: 'magisch' }),
  X('guertel', 'Gürtel', 'belt', 'guertel', ['gürtel'], {}),
  X('schulterpelz', 'Schulterpelz', 'shoulders', 'schulterpelz', ['schulterpelz', 'pelzkragen', 'pelzumhang']),
  X('schaerpe', 'Schärpe', 'waist', 'schaerpe', ['schärpe'], { colorable: true }),
  // Magische Schutzgegenstände
  X('ring_schutz', 'Ring des Schutzes', 'ring', 'ring', ['ring des schutzes', 'schutzring'], { category: 'magisch', acBonus: 1, saveBonus: 1, description: '+1 RK und +1 auf Rettungswürfe.' }),
  X('umhang_schutz', 'Umhang des Schutzes', 'cloak', 'umhang', ['umhang des schutzes'], { category: 'magisch', acBonus: 1, saveBonus: 1, colorable: true, description: '+1 RK und +1 auf Rettungswürfe.' }),
];

export const GEAR_BY_ID = Object.fromEntries(GEAR.map((g) => [g.id, g])) as Record<string, GearDef>;

export const SLOT_LABELS: Record<GearSlot, string> = {
  armor: 'Rüstung', head: 'Kopf', mainHand: 'Haupthand', offHand: 'Nebenhand', twoHand: 'Beide Hände', cloak: 'Umhang', back: 'Rücken',
  hands: 'Hände', neck: 'Hals', ring: 'Ring', belt: 'Gürtel', shoulders: 'Schultern', waist: 'Hüfte',
};

/** Passt die Kategorie des Gegenstands zum Ausrüstungstyp? Verhindert z. B. „Lederbeutel“ → Lederrüstung. */
function compatible(g: GearDef, cat: ItemCategory): boolean {
  if (['nahrung', 'trank', 'quest'].includes(cat)) return false;
  if (g.slot === 'armor' || g.shield) return cat === 'ruestung' || cat === 'magisch';
  if (g.category === 'waffe') return cat === 'waffe' || cat === 'magisch';
  return true;
}

const norm = (s: string) => s.toLocaleLowerCase('de-DE').replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü');

/** Erkennt den Ausrüstungstyp aus dem Namen. Längere (spezifischere) Schlüsselwörter haben Vorrang. */
export function detectGear(name: string, category?: ItemCategory): GearDef | undefined {
  const n = norm(name);
  let best: { g: GearDef; len: number } | undefined;
  for (const g of GEAR) {
    for (const k of g.keywords) {
      if (n.includes(k) && (!best || k.length > best.len)) best = { g, len: k.length };
    }
  }
  if (!best) return undefined;
  if (category && !compatible(best.g, category)) return undefined;
  if (best.g.id === 'ring' && !/\bring\b|ring des|ring der|-ring|ring$/.test(n)) return undefined;
  return best.g;
}

/** Liest einen magischen Bonus aus dem Namen, z. B. „Langschwert +1“. */
export function detectMagicBonus(name: string): number {
  const m = name.match(/\+\s?([1-3])\b/);
  return m ? Number(m[1]) : 0;
}

export function gearOf(item: Item): GearDef | undefined {
  return item.gearId ? GEAR_BY_ID[item.gearId] : undefined;
}

export function isEquippable(item: Item): boolean {
  return !!(item.gearId ? GEAR_BY_ID[item.gearId] : detectGear(item.name, item.category));
}

/** Ein angelegter Gegenstand wirkt nur, wenn er nicht zerstört ist. */
export const isActive = (i: Item) => !!i.equipped && i.condition !== 'zerstoert' && !!gearOf(i);
const dmgPenalty = (i: Item) => (i.condition === 'beschaedigt' ? 1 : 0);

export function equippedItems(c: Character): Item[] {
  return c.inventory.filter((i) => i.equipped && gearOf(i));
}

/**
 * Legt einen Gegenstand an (verändert den übergebenen Charakter, z. B. einen Immer-Entwurf).
 * Konflikte werden automatisch gelöst: Was den Platz belegt, wird abgelegt. Rückgabe: Hinweise für die Oberfläche.
 */
export function equipItem(c: Character, itemId: string): string[] {
  const notes: string[] = [];
  const item = c.inventory.find((i) => i.id === itemId);
  if (!item) return ['Gegenstand nicht gefunden.'];
  if (!item.gearId) {
    const g = detectGear(item.name, item.category);
    if (!g) return ['Dieser Gegenstand kann nicht angelegt werden.'];
    item.gearId = g.id;
    if (!item.magicBonus) item.magicBonus = detectMagicBonus(item.name) || undefined;
  }
  if (item.condition === 'zerstoert') return [`${item.name} ist zerstört und kann nicht angelegt werden.`];
  const g = GEAR_BY_ID[item.gearId];
  if (!g) return [`${item.name} ist kein Ausrüstungsgegenstand.`];
  const others = c.inventory.filter((i) => i.equipped && i.id !== item.id && gearOf(i));
  const unequip = (i: Item) => { i.equipped = false; i.slotUsed = undefined; notes.push(`${i.name} abgelegt.`); };
  const slotOf = (i: Item) => i.slotUsed ?? gearOf(i)!.slot;
  let slot: EquipSlot;

  if (g.slot === 'twoHand') {
    others.filter((i) => ['mainHand', 'offHand'].includes(slotOf(i) as string) || gearOf(i)!.slot === 'twoHand').forEach(unequip);
    slot = 'mainHand';
  } else if (g.slot === 'mainHand') {
    const main = others.find((i) => slotOf(i) === 'mainHand');
    const twoH = others.find((i) => gearOf(i)!.slot === 'twoHand');
    const offFree = !others.some((i) => slotOf(i) === 'offHand');
    // Leichte Waffe in die Nebenhand, wenn die Haupthand bereits eine leichte Waffe führt
    if (main && !twoH && g.weapon?.light && GEAR_BY_ID[main.gearId!]?.weapon?.light && offFree) slot = 'offHand';
    else {
      if (main) unequip(main);
      if (twoH) unequip(twoH);
      slot = 'mainHand';
    }
  } else if (g.slot === 'offHand') {
    others.filter((i) => slotOf(i) === 'offHand' || gearOf(i)!.slot === 'twoHand').forEach(unequip);
    slot = 'offHand';
  } else if (g.slot === 'ring') {
    const rings = others.filter((i) => slotOf(i) === 'ring');
    if (rings.length >= 2) unequip(rings[0]);
    slot = 'ring';
  } else {
    others.filter((i) => slotOf(i) === g.slot).forEach(unequip);
    slot = g.slot;
  }
  item.equipped = true;
  item.slotUsed = slot;
  if (item.quantity > 1 && g.slot !== 'back') {
    // Nur ein Exemplar anlegen – Stapel aufteilen
    item.quantity -= 1;
    item.equipped = false;
    item.slotUsed = undefined;
    const single: Item = { ...item, id: `${item.id}-e${Date.now().toString(36)}`, quantity: 1, equipped: true, slotUsed: slot };
    c.inventory.push(single);
  }
  if (g.armor?.strReq && c.abilities.str < g.armor.strReq) notes.push(`Stärke ${c.abilities.str} < ${g.armor.strReq}: Bewegung −3 m.`);
  const chk = checkProficiency(c, g);
  if (!chk.ok) notes.push(`⚠ ${chk.reason} – ${chk.effect}.`);
  return notes;
}

export function unequipItem(c: Character, itemId: string) {
  const item = c.inventory.find((i) => i.id === itemId);
  if (item) { item.equipped = false; item.slotUsed = undefined; }
}

// ---------- Werte aus der Ausrüstung ----------

export interface AcPart { label: string; value: number }
export interface DerivedAttack { finesse?: boolean; light?: boolean; offHand?: boolean; id: string; name: string; range?: string; ranged?: boolean; bonus: number; damage: string; damageMod: number; damageType: string; notes: string; ability: Ability; damaged: boolean; proficient: boolean }

// ---------- Übung (Proficiency) nach SRD 5.1 ----------

type ArmorType = 'leicht' | 'mittel' | 'schwer';
interface ClassProf { armor: ArmorType[]; shield: boolean; weapons: ('einfach' | 'kriegs')[]; extra: string[]; noMetal?: boolean }

/** Welche Klasse was beherrscht. Unbekannte (selbst eingetragene) Klassen gelten als in allem geübt. */
export const CLASS_PROFICIENCY: Record<string, ClassProf> = {
  Barbar: { armor: ['leicht', 'mittel'], shield: true, weapons: ['einfach', 'kriegs'], extra: [] },
  Barde: { armor: ['leicht'], shield: false, weapons: ['einfach'], extra: ['langschwert', 'rapier', 'kurzschwert'] },
  Druide: { armor: ['leicht', 'mittel'], shield: true, weapons: [], extra: ['dolch', 'streitkolben', 'kampfstab', 'krummsaebel', 'speer'], noMetal: true },
  Hexenmeister: { armor: ['leicht'], shield: false, weapons: ['einfach'], extra: [] },
  Kämpfer: { armor: ['leicht', 'mittel', 'schwer'], shield: true, weapons: ['einfach', 'kriegs'], extra: [] },
  Kleriker: { armor: ['leicht', 'mittel'], shield: true, weapons: ['einfach'], extra: [] },
  Magier: { armor: [], shield: false, weapons: [], extra: ['dolch', 'kampfstab', 'armbrust'] },
  Mönch: { armor: [], shield: false, weapons: ['einfach'], extra: ['kurzschwert'] },
  Paladin: { armor: ['leicht', 'mittel', 'schwer'], shield: true, weapons: ['einfach', 'kriegs'], extra: [] },
  Schurke: { armor: ['leicht'], shield: false, weapons: ['einfach'], extra: ['langschwert', 'rapier', 'kurzschwert'] },
  Waldläufer: { armor: ['leicht', 'mittel'], shield: true, weapons: ['einfach', 'kriegs'], extra: [] },
  Zauberer: { armor: [], shield: false, weapons: [], extra: ['dolch', 'kampfstab', 'armbrust'] },
};

/** Gegenstände mit Metall (Druiden lehnen sie ab). */
const METAL = new Set(['beschlagen', 'kettenhemd', 'schuppen', 'brustplatte', 'kettenpanzer', 'platte', 'wappenschild', 'turmschild']);

export interface ProfCheck { ok: boolean; reason?: string; effect?: string }

const ARMOR_EFFECT = 'Nachteil auf Angriffe sowie STÄ- und GES-Proben und -Rettungswürfe, kein Zauberwirken';

/** Prüft, ob ein Charakter mit einem Ausrüstungsteil geübt ist. */
export function checkProficiency(c: Character, g: GearDef): ProfCheck {
  const p = CLASS_PROFICIENCY[c.className];
  if (!p) return { ok: true };
  if (p.noMetal && METAL.has(g.id)) return { ok: false, reason: `Druiden tragen kein Metall`, effect: g.weapon ? 'kein Übungsbonus' : ARMOR_EFFECT };
  if (g.armor) {
    if (g.armor.type === 'kleidung' || p.armor.includes(g.armor.type)) return { ok: true };
    return { ok: false, reason: `${c.className}: nicht geübt mit ${g.armor.type === 'leicht' ? 'leichter' : g.armor.type === 'mittel' ? 'mittelschwerer' : 'schwerer'} Rüstung`, effect: ARMOR_EFFECT };
  }
  if (g.shield) return p.shield ? { ok: true } : { ok: false, reason: `${c.className}: nicht geübt mit Schilden`, effect: ARMOR_EFFECT };
  if (g.weapon && !g.weapon.focus) {
    if (p.extra.includes(g.id) || (g.weapon.group && p.weapons.includes(g.weapon.group))) return { ok: true };
    return { ok: false, reason: `${c.className}: nicht geübt mit ${g.name}`, effect: 'kein Übungsbonus auf den Angriff' };
  }
  return { ok: true };
}

export interface ProfWarning { itemId: string; itemName: string; reason: string; effect: string }

export interface EffectiveStats {
  ac: number;
  acParts: AcPart[];
  acAuto: boolean;
  speed: number;
  speedNote?: string;
  stealthDisadv: boolean;
  saveBonus: number;
  attacks: DerivedAttack[];
  hasArmor: boolean;
  hasShield: boolean;
  /** Angelegte Teile, mit denen der Charakter nicht geübt ist (Regelvariante A: erlaubt, aber mit Nachteilen). */
  warnings: ProfWarning[];
  /** Nicht geübte Rüstung/Schild: Nachteil auf Angriffe, kein Zauberwirken */
  armorPenalty: boolean;
}

export function effectiveStats(c: Character): EffectiveStats {
  const active = c.inventory.filter(isActive);
  const dex = abilityMod(c.abilities.dex);
  const armorItem = active.find((i) => gearOf(i)!.slot === 'armor');
  const armor = armorItem ? gearOf(armorItem)!.armor : undefined;
  const shieldItem = active.find((i) => gearOf(i)!.shield);
  const parts: AcPart[] = [];
  const realArmor = armor && armor.type !== 'kleidung';

  if (realArmor && armorItem) {
    parts.push({ label: armorItem.name, value: armor!.base });
    if (armor!.type !== 'schwer') {
      const d = armor!.dexMax !== undefined ? Math.min(dex, armor!.dexMax) : dex;
      if (d) parts.push({ label: `Geschicklichkeit${armor!.dexMax !== undefined && dex > armor!.dexMax ? ` (max. ${armor!.dexMax})` : ''}`, value: d });
    }
    if (armorItem.magicBonus) parts.push({ label: 'Magie der Rüstung', value: armorItem.magicBonus });
    if (dmgPenalty(armorItem)) parts.push({ label: 'Rüstung beschädigt', value: -1 });
  } else {
    parts.push({ label: 'Grundwert', value: 10 });
    if (dex) parts.push({ label: 'Geschicklichkeit', value: dex });
    if (c.className === 'Barbar') parts.push({ label: 'Ungerüstete Verteidigung (KON)', value: abilityMod(c.abilities.con) });
    if (c.className === 'Mönch' && !shieldItem) parts.push({ label: 'Ungerüstete Verteidigung (WEI)', value: abilityMod(c.abilities.wis) });
  }
  if (shieldItem) {
    parts.push({ label: shieldItem.name, value: gearOf(shieldItem)!.shield! });
    if (shieldItem.magicBonus) parts.push({ label: 'Magie des Schilds', value: shieldItem.magicBonus });
    if (dmgPenalty(shieldItem)) parts.push({ label: 'Schild beschädigt', value: -1 });
  }
  active.forEach((i) => {
    const g = gearOf(i)!;
    if (g.acBonus) parts.push({ label: i.name, value: g.acBonus });
  });
  if (c.acMisc) parts.push({ label: c.acMiscLabel || 'Sonstiges', value: c.acMisc });
  const autoAc = parts.reduce((s, p) => s + p.value, 0);

  let speed = c.speed;
  let speedNote: string | undefined;
  if (armor?.strReq && c.abilities.str < armor.strReq) {
    speed = Math.max(0, speed - 3);
    speedNote = `${armorItem!.name} erfordert Stärke ${armor.strReq}: −3 m`;
  }

  const prof = proficiencyBonus(c.level);
  const attacks: DerivedAttack[] = [];
  active.forEach((i) => {
    const g = gearOf(i)!;
    const w = g.weapon;
    if (!w || w.focus || !w.damage) return;
    const str = abilityMod(c.abilities.str);
    const ability: Ability = w.ranged ? 'dex' : w.finesse && dex > str ? 'dex' : 'str';
    const mod = abilityMod(c.abilities[ability]);
    const magic = i.magicBonus ?? 0;
    const pen = dmgPenalty(i);
    const offHand = i.slotUsed === 'offHand';
    const proficient = checkProficiency(c, g).ok;
    const twoHandedUse = !!w.versatile && !active.some((x) => x !== i && (x.slotUsed === 'offHand'));
    const notes = [w.range, w.finesse ? 'Finesse' : '', w.light ? 'leicht' : '', w.twoHanded ? 'zweihändig' : '', twoHandedUse ? `beidhändig ${w.versatile}` : '', offHand ? 'Nebenhand: kein Attributsbonus auf Schaden' : '', pen ? 'beschädigt: −1' : '', proficient ? '' : 'nicht geübt: kein Übungsbonus'].filter(Boolean).join(' · ');
    attacks.push({
      id: i.id,
      name: i.name,
      ability,
      bonus: mod + (proficient ? prof : 0) + magic - pen,
      damage: twoHandedUse ? w.versatile! : w.damage,
      damageMod: (offHand ? Math.min(0, mod) : mod) + magic - pen,
      damageType: w.type,
      range: w.range,
      ranged: !!w.ranged,
      finesse: !!w.finesse,
      light: !!w.light,
      offHand,
      notes,
      damaged: !!pen,
      proficient,
    });
  });

  const saveBonus = active.reduce((s, i) => s + (gearOf(i)!.saveBonus ?? 0), 0);
  const stealthDisadv = !!(armorItem && armor?.stealthDisadv);
  const acAuto = c.acMode !== 'manuell';
  const warnings: ProfWarning[] = [];
  active.forEach((i) => {
    const chk = checkProficiency(c, gearOf(i)!);
    if (!chk.ok) warnings.push({ itemId: i.id, itemName: i.name, reason: chk.reason!, effect: chk.effect! });
  });
  const armorPenalty = active.some((i) => { const g = gearOf(i)!; return (g.armor || g.shield) && !checkProficiency(c, g).ok; });
  return {
    ac: acAuto ? autoAc : c.ac,
    acParts: acAuto ? parts : [{ label: 'Manuell festgelegt', value: c.ac }],
    acAuto,
    speed,
    speedNote,
    stealthDisadv,
    saveBonus,
    attacks,
    hasArmor: !!realArmor,
    hasShield: !!shieldItem,
    warnings,
    armorPenalty,
  };
}

export function formatAcParts(parts: AcPart[]) {
  return parts.map((p, i) => `${i === 0 ? '' : p.value < 0 ? ' − ' : ' + '}${i === 0 ? p.value : Math.abs(p.value)} ${p.label}`).join('');
}

export const fmtDamage = (a: DerivedAttack) => `${a.damage}${a.damageMod ? fmtMod(a.damageMod) : ''}`;

// ---------- Darstellung ----------

export interface GearPiece { visual: string; color?: string; damaged: boolean; magic?: string; name: string }
export interface GearVisuals {
  armor?: GearPiece; head?: GearPiece; mainHand?: GearPiece; offHand?: GearPiece; cloak?: GearPiece;
  back: GearPiece[]; hands?: GearPiece; neck?: GearPiece; rings: GearPiece[]; belt?: GearPiece; shoulders?: GearPiece; waist?: GearPiece;
  potions: number;
}

export const RARITY_GLOW: Record<string, string | undefined> = { gewoehnlich: undefined, ungewoehnlich: '#8fd36a', selten: '#7fa8ff', sehr_selten: '#c58af0', legendaer: '#ffcf5a' };

/** Wandelt die angelegten Gegenstände in Darstellungsebenen um. Zerstörte Gegenstände verschwinden. */
export function gearVisuals(c: Character): GearVisuals {
  const out: GearVisuals = { back: [], rings: [], potions: 0 };
  c.inventory.filter(isActive).forEach((i) => {
    const g = gearOf(i)!;
    const magic = (i.magicBonus ?? 0) > 0 || g.category === 'magisch' || i.rarity !== 'gewoehnlich' ? RARITY_GLOW[i.rarity] ?? (i.magicBonus ? RARITY_GLOW.ungewoehnlich : undefined) : undefined;
    const piece: GearPiece = { visual: g.visual, color: i.color, damaged: i.condition === 'beschaedigt', magic, name: i.name };
    const slot = i.slotUsed ?? (g.slot === 'twoHand' ? 'mainHand' : g.slot);
    if (g.visual === 'bogen') { out.offHand = piece; return; } // Bogen wird in der linken Hand gehalten
    switch (slot) {
      case 'back': out.back.push(piece); break;
      case 'ring': out.rings.push(piece); break;
      default: (out as unknown as Record<string, GearPiece>)[slot] = piece;
    }
  });
  // Tränke im Inventar hängen sichtbar am Gürtel (max. 3)
  out.potions = Math.min(3, c.inventory.filter((i) => i.category === 'trank').reduce((s, i) => s + i.quantity, 0));
  return out;
}

const RACE_BUILD: Record<string, Exclude<Appearance['build'], 'auto'>> = { Elf: 'elf', Halbelf: 'mensch', Zwerg: 'zwerg', Halbling: 'halbling', Gnom: 'halbling', Halbork: 'ork' };
export function resolveBuild(c: Character) {
  return c.appearance.build === 'auto' ? RACE_BUILD[c.race] ?? 'mensch' : c.appearance.build;
}
export function resolveEars(c: Character): 'mensch' | 'spitz' {
  if (c.appearance.ears !== 'auto') return c.appearance.ears;
  return ['Elf', 'Halbelf'].includes(c.race) ? 'spitz' : 'mensch';
}

export function defaultAppearance(race = 'Mensch'): Appearance {
  const base: Appearance = {
    build: 'auto', skin: '#d9a77e', hair: 'kurz', hairColor: '#4a3020', beard: 'keiner', eyes: '#4a6b8a', ears: 'auto', horns: 'keine', expression: 'neutral', scar: false, warpaint: false,
    shirt: 'hemd', shirtColor: '#7a6a4f', pants: 'hose', pantsColor: '#4a4238', boots: 'stiefel', bootsColor: '#5b3e28', showMagic: true,
  };
  switch (race) {
    case 'Elf': return { ...base, skin: '#ecd0b4', hair: 'lang', hairColor: '#cfc6ad', eyes: '#4f7f62' };
    case 'Zwerg': return { ...base, skin: '#d29a78', hair: 'wild', hairColor: '#9a4a26', beard: 'zwergenbart', eyes: '#5a3a22' };
    case 'Halbling': return { ...base, skin: '#e2b48e', hair: 'locken', hairColor: '#6b4428', boots: 'barfuss' };
    case 'Tiefling': return { ...base, skin: '#a4585e', hair: 'lang', hairColor: '#231d2b', horns: 'widder', eyes: '#d4a640' };
    case 'Halbork': return { ...base, skin: '#8c9a6a', hair: 'irokese', hairColor: '#1f1a14', expression: 'grimmig' };
    case 'Drachenblütiger': return { ...base, skin: '#9a6a4a', hair: 'glatze', horns: 'spitz', eyes: '#d4a640' };
    case 'Gnom': return { ...base, skin: '#e6bb94', hair: 'wild', hairColor: '#c9a24a', eyes: '#3f7fa8' };
    default: return base;
  }
}
