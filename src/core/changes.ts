// Änderungsprotokoll: strukturierte Änderungen, die Claude (oder später eine KI-API) vorschlägt.
// Ablauf: parseChangeFile → evaluateChanges (Vorschau, Plausibilitätsprüfung) → applyChanges (nur gültige).
import { z } from 'zod';
import type { Campaign, Character, Item, ItemCategory, MarkerType, QuestStatus, NpcRelation, NpcStatus } from './types';
import { applyHpChange, gridDistanceMeters, levelForXp } from './rules';
import { uid } from './id';
import { item as makeItem } from './seed';
import { equipItem, unequipItem, detectGear } from './equipment';
import { createCombat, findTemplate, isBlocked } from './encounters';
import { cellName, colName, parseCell } from './grid';
import { findCatalog, itemFromCatalog } from './catalog';
import { findArena } from './arenas';

export const CHANGE_FORMAT = 'eldoria-changes';

const target = z.string().min(1).max(80);
const name = z.string().min(1).max(120);
const text = z.string().max(4000);
const itemCategories = ['waffe', 'ruestung', 'trank', 'nahrung', 'quest', 'magisch', 'sonstiges'] as const;
const rarities = ['gewoehnlich', 'ungewoehnlich', 'selten', 'sehr_selten', 'legendaer'] as const;
const markerTypes = ['kingdom', 'city', 'village', 'forest', 'mountain', 'river', 'lake', 'ruin', 'dungeon', 'special'] as const;
const questStatuses = ['unbekannt', 'aktiv', 'abgeschlossen', 'fehlgeschlagen'] as const;
const relations = ['verbuendet', 'freundlich', 'neutral', 'misstrauisch', 'feindlich', 'unbekannt'] as const;
const npcStatuses = ['lebendig', 'verschollen', 'tot', 'unbekannt'] as const;

export const changeSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('hp'), character: target, delta: z.number().int().min(-500).max(500) }),
  z.object({ op: z.literal('tempHp'), character: target, set: z.number().int().min(0).max(200) }),
  z.object({ op: z.literal('maxHp'), character: target, set: z.number().int().min(1).max(999) }),
  z.object({ op: z.literal('xp'), character: target, delta: z.number().int().min(-10000).max(100000) }),
  z.object({ op: z.literal('level'), character: target, set: z.number().int().min(1).max(20) }),
  z.object({ op: z.literal('gold'), target, delta: z.number().int().min(-100000).max(100000) }),
  z.object({ op: z.literal('addItem'), target, item: z.object({ name, category: z.enum(itemCategories).optional(), quantity: z.number().int().min(1).max(999).optional(), description: text.optional(), value: z.number().min(0).max(1000000).optional(), rarity: z.enum(rarities).optional(), weight: z.number().min(0).max(1000).optional(), magicBonus: z.number().int().min(0).max(3).optional() }), equip: z.boolean().optional() }),
  z.object({ op: z.literal('removeItem'), target, item: name, quantity: z.number().int().min(1).max(999).optional() }),
  z.object({ op: z.literal('condition'), character: target, add: z.string().max(60).optional(), remove: z.string().max(60).optional() }),
  z.object({ op: z.literal('spellSlot'), character: target, level: z.number().int().min(1).max(9), delta: z.number().int().min(-9).max(9) }),
  z.object({ op: z.literal('resource'), name, delta: z.number().int().min(-1000).max(1000) }),
  z.object({ op: z.literal('discoverLocation'), location: name }),
  z.object({ op: z.literal('moveParty'), location: name }),
  z.object({ op: z.literal('addLocation'), name, type: z.enum(markerTypes), x: z.number(), y: z.number(), description: text.optional(), discovered: z.boolean().optional() }),
  z.object({ op: z.literal('addQuest'), quest: z.object({ title: name, description: text.optional(), giver: z.string().max(120).optional(), reward: z.string().max(300).optional(), location: z.string().max(120).optional(), hints: text.optional(), status: z.enum(questStatuses).optional(), isMain: z.boolean().optional() }) }),
  z.object({ op: z.literal('questStatus'), quest: name, status: z.enum(questStatuses) }),
  z.object({ op: z.literal('addJournal'), title: name, text, ingameDate: z.string().max(80).optional(), important: z.boolean().optional() }),
  z.object({ op: z.literal('addNpc'), npc: z.object({ name, description: text.optional(), personality: text.optional(), location: z.string().max(120).optional(), relation: z.enum(relations).optional(), knownInfo: text.optional(), secrets: text.optional(), status: z.enum(npcStatuses).optional() }) }),
  z.object({ op: z.literal('updateNpc'), npc: name, relation: z.enum(relations).optional(), status: z.enum(npcStatuses).optional(), location: z.string().max(120).optional(), addKnownInfo: text.optional() }),
  z.object({ op: z.literal('setChapter'), chapter: name }),
  z.object({ op: z.literal('setIngameDate'), date: z.string().min(1).max(80) }),
  z.object({ op: z.literal('addTask'), text: z.string().min(1).max(300) }),
  z.object({ op: z.literal('completeTask'), text: z.string().min(1).max(300) }),
  z.object({ op: z.literal('startCombat'), name: z.string().max(80).optional(), arena: z.string().max(80).optional(), enemies: z.array(z.object({ name, count: z.number().int().min(1).max(12) })).min(1).max(8), positions: z.record(z.string().max(80), z.string().max(4)).optional() }),
  z.object({ op: z.literal('moveUnit'), unit: name, to: z.string().max(4) }),
  z.object({ op: z.literal('unitHp'), unit: name, delta: z.number().int().min(-999).max(999) }),
  z.object({ op: z.literal('endCombat') }),
  z.object({ op: z.literal('equip'), character: target, item: name, equipped: z.boolean().optional() }),
  z.object({ op: z.literal('itemCondition'), target, item: name, condition: z.enum(['intakt', 'beschaedigt', 'zerstoert']) }),
]);

export type Change = z.infer<typeof changeSchema>;

export interface EvaluatedChange {
  index: number;
  raw: unknown;
  change?: Change;
  ok: boolean;
  summary: string;
  reason?: string;
}

export interface ParsedChangeFile {
  ok: boolean;
  error?: string;
  note?: string;
  items: { raw: unknown; parsed?: Change; error?: string }[];
}

export function parseChangeFile(textIn: string): ParsedChangeFile {
  let raw: any;
  const cleaned = textIn.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    raw = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Kein gültiges JSON. Tipp: Nur den JSON-Block von Claude einfügen.', items: [] };
  }
  let list: unknown[];
  let note: string | undefined;
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === 'object') {
    if (raw.format && raw.format !== CHANGE_FORMAT) {
      if (raw.format === 'eldoria-campaign') return { ok: false, error: 'Das ist ein vollständiger Spielstand. Bitte unter „Spielstand“ → „Importieren“ laden.', items: [] };
      return { ok: false, error: `Unbekanntes Format „${raw.format}“.`, items: [] };
    }
    if (!Array.isArray(raw.changes)) return { ok: false, error: 'Das Feld „changes“ (Liste der Änderungen) fehlt.', items: [] };
    list = raw.changes;
    note = typeof raw.note === 'string' ? raw.note : undefined;
  } else return { ok: false, error: 'Unerwarteter Inhalt.', items: [] };
  if (list.length === 0) return { ok: false, error: 'Die Liste der Änderungen ist leer.', items: [] };
  if (list.length > 200) return { ok: false, error: 'Zu viele Änderungen auf einmal (max. 200).', items: [] };
  const items = list.map((r) => {
    const res = changeSchema.safeParse(r);
    if (res.success) return { raw: r, parsed: res.data };
    const issue = res.error.issues[0];
    const op = (r as any)?.op;
    return { raw: r, error: op && !changeSchema.options.some((o) => (o.shape.op as any).value === op) ? `Unbekannte Operation „${op}“` : `Ungültig: ${issue.path.join('.') || 'Eintrag'} – ${issue.message}` };
  });
  return { ok: true, note, items };
}

// ---------- Auflösen von Namen ----------
const norm = (s: string) => s.trim().toLocaleLowerCase('de-DE');

export function findCharacter(c: Campaign, ref: string): Character | undefined {
  const n = norm(ref);
  return c.characters.find((ch) => ch.id === ref || norm(ch.name) === n) ?? c.characters.find((ch) => norm(ch.name).split(' ')[0] === n);
}

function isParty(ref: string) {
  return ['gruppe', 'party', 'gruppeninventar', 'gemeinsam'].includes(norm(ref));
}

function findInventory(c: Campaign, ref: string): { label: string; items: Item[]; gold: number; set: (items: Item[], gold: number) => void } | undefined {
  if (isParty(ref)) return { label: 'Gruppe', items: c.partyInventory, gold: c.partyGold, set: (items, gold) => { c.partyInventory = items; c.partyGold = gold; } };
  const ch = findCharacter(c, ref);
  if (!ch) return undefined;
  return { label: ch.name, items: ch.inventory, gold: ch.gold, set: (items, gold) => { ch.inventory = items; ch.gold = gold; } };
}

function allMarkers(c: Campaign) {
  return c.maps.flatMap((mp) => mp.markers.map((mk) => ({ map: mp, marker: mk })));
}

function findLocation(c: Campaign, ref: string) {
  const n = norm(ref);
  const list = allMarkers(c);
  return list.find((x) => x.marker.id === ref || norm(x.marker.name) === n) ?? list.find((x) => norm(x.marker.name).includes(n));
}

// ---------- Prüfen und Anwenden (eine Funktion, damit Vorschau und Ausführung identisch rechnen) ----------
function step(c: Campaign, ch: Change): { summary: string } {
  const fail = (msg: string): never => {
    throw new Error(msg);
  };
  const needChar = (ref: string) => findCharacter(c, ref) ?? fail(`Charakter „${ref}“ nicht gefunden`);
  switch (ch.op) {
    case 'hp': {
      const p = needChar(ch.character);
      const before = p.hp;
      applyHpChange(p, ch.delta);
      if (ch.delta < 0 && -ch.delta > p.maxHp * 3) fail(`Unplausibel: ${-ch.delta} Schaden bei nur ${p.maxHp} max. TP`);
      return { summary: `${p.name}: Lebenspunkte ${before} → ${p.hp} (${ch.delta > 0 ? '+' : ''}${ch.delta})` };
    }
    case 'tempHp': {
      const p = needChar(ch.character);
      const b = p.tempHp;
      p.tempHp = ch.set;
      return { summary: `${p.name}: Temporäre TP ${b} → ${ch.set}` };
    }
    case 'maxHp': {
      const p = needChar(ch.character);
      const b = p.maxHp;
      if (ch.set > b + 30) fail(`Unplausibel: Max. TP würden von ${b} auf ${ch.set} steigen`);
      p.maxHp = ch.set;
      p.hp = Math.min(p.hp, ch.set);
      return { summary: `${p.name}: Max. Lebenspunkte ${b} → ${ch.set}` };
    }
    case 'xp': {
      const p = needChar(ch.character);
      const b = p.xp;
      const nx = b + ch.delta;
      if (nx < 0) fail('Erfahrungspunkte können nicht negativ werden');
      p.xp = nx;
      const lvl = levelForXp(nx);
      return { summary: `${p.name}: EP ${b} → ${nx}${lvl > p.level ? ` – Stufenaufstieg auf ${lvl} möglich!` : ''}` };
    }
    case 'level': {
      const p = needChar(ch.character);
      const b = p.level;
      if (Math.abs(ch.set - b) > 1) fail(`Unplausibel: Stufensprung von ${b} auf ${ch.set}`);
      p.level = ch.set;
      return { summary: `${p.name}: Stufe ${b} → ${ch.set}` };
    }
    case 'gold': {
      const inv = findInventory(c, ch.target) ?? fail(`Ziel „${ch.target}“ nicht gefunden (Charaktername oder „Gruppe“)`);
      const ng = inv.gold + ch.delta;
      if (ng < 0) fail(`${inv.label} hat nur ${inv.gold} Gold – ${-ch.delta} können nicht abgezogen werden`);
      inv.set(inv.items, ng);
      return { summary: `${inv.label}: Gold ${inv.gold} → ${ng}` };
    }
    case 'addItem': {
      const inv = findInventory(c, ch.target) ?? fail(`Ziel „${ch.target}“ nicht gefunden`);
      const qty = ch.item.quantity ?? 1;
      const finalName = ch.item.magicBonus && !/\+\d\s*$/.test(ch.item.name) ? `${ch.item.name.trim()} +${ch.item.magicBonus}` : ch.item.name;
      const existing = inv.items.find((i) => norm(i.name) === norm(finalName));
      let items: Item[];
      if (existing) items = inv.items.map((i) => (i === existing ? { ...i, quantity: i.quantity + qty } : i));
      else {
        // Bekannte Katalognamen bekommen Werte, Ausrüstungstyp und Aussehen automatisch
        const cat = findCatalog(ch.item.name);
        const created = cat
          ? { ...itemFromCatalog(cat, { quantity: qty, magicBonus: ch.item.magicBonus, name: finalName }), ...(ch.item.description ? { description: ch.item.description } : {}), ...(ch.item.rarity ? { rarity: ch.item.rarity } : {}), ...(ch.item.value !== undefined ? { value: ch.item.value } : {}) }
          : { ...makeItem(finalName, (ch.item.category ?? 'sonstiges') as ItemCategory, { quantity: qty, description: ch.item.description ?? '', value: ch.item.value ?? 0, rarity: ch.item.rarity ?? 'gewoehnlich', weight: ch.item.weight }), ...(ch.item.magicBonus ? { magicBonus: ch.item.magicBonus } : {}) };
        items = [...inv.items, created];
      }
      inv.set(items, inv.gold);
      let extra = '';
      if (ch.equip && !isParty(ch.target)) {
        const p = findCharacter(c, ch.target)!;
        const it = p.inventory.find((i) => norm(i.name) === norm(finalName));
        if (it && it.gearId) { equipItem(p, it.id); extra = ' (angelegt)'; }
      }
      return { summary: `${inv.label}: +${qty}× ${finalName}${extra}` };
    }
    case 'removeItem': {
      const inv = findInventory(c, ch.target) ?? fail(`Ziel „${ch.target}“ nicht gefunden`);
      const qty = ch.quantity ?? 1;
      const existing = inv.items.find((i) => norm(i.name) === norm(ch.item)) ?? fail(`${inv.label} besitzt keinen Gegenstand „${ch.item}“`);
      if (existing.quantity < qty) fail(`${inv.label} hat nur ${existing.quantity}× ${existing.name}`);
      const items = existing.quantity === qty ? inv.items.filter((i) => i !== existing) : inv.items.map((i) => (i === existing ? { ...i, quantity: i.quantity - qty } : i));
      inv.set(items, inv.gold);
      return { summary: `${inv.label}: −${qty}× ${existing.name}` };
    }
    case 'condition': {
      const p = needChar(ch.character);
      if (!ch.add && !ch.remove) fail('Weder „add“ noch „remove“ angegeben');
      const parts: string[] = [];
      if (ch.add) {
        if (!p.conditions.some((x) => norm(x) === norm(ch.add!))) p.conditions = [...p.conditions, ch.add];
        parts.push(`+ ${ch.add}`);
      }
      if (ch.remove) {
        if (!p.conditions.some((x) => norm(x) === norm(ch.remove!))) fail(`${p.name} hat den Zustand „${ch.remove}“ nicht`);
        p.conditions = p.conditions.filter((x) => norm(x) !== norm(ch.remove!));
        parts.push(`− ${ch.remove}`);
      }
      return { summary: `${p.name}: Zustand ${parts.join(', ')}` };
    }
    case 'spellSlot': {
      const p = needChar(ch.character);
      const slot = p.spellSlots.find((s) => s.level === ch.level) ?? fail(`${p.name} hat keine Zauberplätze des Grades ${ch.level}`);
      const used = slot.used - ch.delta; // delta = verfügbare Plätze (+ zurückgewinnen, − verbrauchen)
      if (used < 0 || used > slot.max) fail(`Zauberplätze Grad ${ch.level}: nur ${slot.max - slot.used} von ${slot.max} verfügbar`);
      p.spellSlots = p.spellSlots.map((s) => (s === slot ? { ...s, used } : s));
      return { summary: `${p.name}: Zauberplätze Grad ${ch.level} verfügbar ${slot.max - slot.used} → ${slot.max - used}` };
    }
    case 'resource': {
      const r = c.partyResources.find((x) => norm(x.name) === norm(ch.name)) ?? fail(`Ressource „${ch.name}“ nicht gefunden`);
      const nv = r.current + ch.delta;
      if (nv < 0) fail(`Nur ${r.current} ${r.name} vorhanden`);
      c.partyResources = c.partyResources.map((x) => (x === r ? { ...x, current: r.max ? Math.min(r.max, nv) : nv } : x));
      return { summary: `${r.name}: ${r.current} → ${r.max ? Math.min(r.max, nv) : nv}` };
    }
    case 'discoverLocation': {
      const loc = findLocation(c, ch.location) ?? fail(`Ort „${ch.location}“ nicht gefunden`);
      if (loc.marker.discovered) return { summary: `${loc.marker.name} ist bereits entdeckt (keine Änderung)` };
      loc.marker.discovered = true;
      return { summary: `Ort entdeckt: ${loc.marker.name}` };
    }
    case 'moveParty': {
      const loc = findLocation(c, ch.location) ?? fail(`Ort „${ch.location}“ nicht gefunden`);
      const from = c.party.locationId ? findLocation(c, c.party.locationId)?.marker.name : 'freie Position';
      loc.marker.discovered = true;
      c.party = { mapId: loc.map.id, x: loc.marker.x, y: loc.marker.y, locationId: loc.marker.id };
      return { summary: `Gruppe reist: ${from ?? '?'} → ${loc.marker.name}` };
    }
    case 'addLocation': {
      const world = c.maps.find((mp) => mp.id === c.activeWorldMapId) ?? c.maps[0];
      if (ch.x < 0 || ch.y < 0 || ch.x > world.width || ch.y > world.height) fail(`Koordinaten außerhalb der Karte (0–${world.width} × 0–${world.height})`);
      if (world.markers.some((mk) => norm(mk.name) === norm(ch.name))) fail(`Ort „${ch.name}“ existiert bereits`);
      world.markers = [...world.markers, { id: uid(), type: ch.type as MarkerType, name: ch.name, x: ch.x, y: ch.y, description: ch.description ?? '', knownInfo: '', dmNotes: '', discovered: ch.discovered ?? true }];
      return { summary: `Neuer Ort auf der Weltkarte: ${ch.name}` };
    }
    case 'addQuest': {
      if (c.quests.some((q) => norm(q.title) === norm(ch.quest.title))) fail(`Quest „${ch.quest.title}“ existiert bereits`);
      const loc = ch.quest.location ? findLocation(c, ch.quest.location) : undefined;
      c.quests = [...c.quests, { id: uid(), title: ch.quest.title, description: ch.quest.description ?? '', giver: ch.quest.giver ?? '', reward: ch.quest.reward ?? '', locationName: ch.quest.location ?? '', locationId: loc?.marker.id, hints: ch.quest.hints ?? '', status: (ch.quest.status ?? 'aktiv') as QuestStatus, receivedAt: new Date().toISOString(), isMain: ch.quest.isMain ?? false, dmNotes: '' }];
      return { summary: `Neue Quest: ${ch.quest.title}` };
    }
    case 'questStatus': {
      const q = c.quests.find((x) => norm(x.title) === norm(ch.quest)) ?? c.quests.find((x) => norm(x.title).includes(norm(ch.quest))) ?? fail(`Quest „${ch.quest}“ nicht gefunden`);
      const b = q.status;
      q.status = ch.status;
      return { summary: `Quest „${q.title}“: ${b} → ${ch.status}` };
    }
    case 'addJournal': {
      c.journal = [...c.journal, { id: uid(), date: new Date().toISOString(), ingameDate: ch.ingameDate ?? c.ingameDate, title: ch.title, text: ch.text, important: ch.important ?? false, tags: ['Claude'] }];
      return { summary: `Tagebucheintrag: ${ch.title}` };
    }
    case 'addNpc': {
      if (c.npcs.some((n) => norm(n.name) === norm(ch.npc.name))) fail(`NPC „${ch.npc.name}“ existiert bereits`);
      c.npcs = [...c.npcs, { id: uid(), name: ch.npc.name, description: ch.npc.description ?? '', personality: ch.npc.personality ?? '', location: ch.npc.location ?? '', relation: (ch.npc.relation ?? 'neutral') as NpcRelation, knownInfo: ch.npc.knownInfo ?? '', secrets: ch.npc.secrets ?? '', status: (ch.npc.status ?? 'lebendig') as NpcStatus, known: true, important: false }];
      return { summary: `Neuer NPC: ${ch.npc.name}${ch.npc.secrets ? ' (mit Geheimnis)' : ''}` };
    }
    case 'updateNpc': {
      const n = c.npcs.find((x) => norm(x.name) === norm(ch.npc)) ?? fail(`NPC „${ch.npc}“ nicht gefunden`);
      const parts: string[] = [];
      if (ch.relation) { n.relation = ch.relation; parts.push(`Beziehung: ${ch.relation}`); }
      if (ch.status) { n.status = ch.status; parts.push(`Status: ${ch.status}`); }
      if (ch.location) { n.location = ch.location; parts.push(`Ort: ${ch.location}`); }
      if (ch.addKnownInfo) { n.knownInfo = [n.knownInfo, ch.addKnownInfo].filter(Boolean).join('\n'); parts.push('neue Information'); }
      n.known = true;
      if (!parts.length) fail('Keine Änderung angegeben');
      return { summary: `${n.name}: ${parts.join(', ')}` };
    }
    case 'setChapter': {
      const b = c.chapter;
      c.chapter = ch.chapter;
      return { summary: `Kapitel: „${b}“ → „${ch.chapter}“` };
    }
    case 'setIngameDate': {
      c.ingameDate = ch.date;
      return { summary: `Spieldatum: ${ch.date}` };
    }
    case 'addTask': {
      c.tasks = [...c.tasks, { id: uid(), text: ch.text, done: false }];
      return { summary: `Neue Aufgabe: ${ch.text}` };
    }
    case 'equip': {
      const p = needChar(ch.character);
      const it = p.inventory.find((i) => norm(i.name) === norm(ch.item)) ?? fail(`${p.name} besitzt keinen Gegenstand „${ch.item}“`);
      if (ch.equipped === false) {
        if (!it.equipped) return { summary: `${p.name}: ${it.name} war nicht angelegt (keine Änderung)` };
        unequipItem(p, it.id);
        return { summary: `${p.name} legt ${it.name} ab` };
      }
      if (!it.gearId && !detectGear(it.name, it.category)) fail(`„${it.name}“ ist kein Ausrüstungsgegenstand`);
      if (it.condition === 'zerstoert') fail(`${it.name} ist zerstört`);
      const notes = equipItem(p, it.id);
      return { summary: `${p.name} legt ${it.name} an${notes.length ? ` (${notes.join(' ')})` : ''}` };
    }
    case 'itemCondition': {
      const inv = findInventory(c, ch.target) ?? fail(`Ziel „${ch.target}“ nicht gefunden`);
      const it = inv.items.find((i) => norm(i.name) === norm(ch.item)) ?? fail(`${inv.label} besitzt keinen Gegenstand „${ch.item}“`);
      const labels = { intakt: 'intakt', beschaedigt: 'beschädigt', zerstoert: 'zerstört' };
      const before = it.condition ?? 'intakt';
      it.condition = ch.condition;
      if (ch.condition === 'zerstoert') { it.equipped = false; it.slotUsed = undefined; }
      return { summary: `${inv.label}: ${it.name} ${labels[before]} → ${labels[ch.condition]}` };
    }
    case 'completeTask': {
      const t = c.tasks.find((x) => norm(x.text) === norm(ch.text)) ?? c.tasks.find((x) => norm(x.text).includes(norm(ch.text))) ?? fail(`Aufgabe „${ch.text}“ nicht gefunden`);
      t.done = true;
      return { summary: `Aufgabe erledigt: ${t.text}` };
    }
    case 'startCombat': {
      if (!c.characters.length) fail('Es gibt noch keine Helden');
      const arena = ch.arena ? findArena(ch.arena) ?? fail(`Arena „${ch.arena}“ nicht gefunden`) : undefined;
      ch.enemies.forEach((e) => findTemplate(c, e.name) ?? fail(`Gegner „${e.name}“ unbekannt`));
      const old = c.combat;
      const cb = createCombat(c, { name: ch.name, arena: arena?.id, enemies: ch.enemies });
      const placed: string[] = [];
      Object.entries(ch.positions ?? {}).forEach(([unitName, field]) => {
        const u = cb.units.find((x) => norm(x.name) === norm(unitName)) ?? fail(`Einheit „${unitName}“ gibt es in diesem Kampf nicht`);
        const p = parseCell(field);
        if (!p || p.x >= cb.cols || p.y >= cb.rows || p.x < 0 || p.y < 0) fail(`Feld „${field}“ liegt nicht in der Arena (Spalten A–${colName(cb.cols - 1)}, Zeilen 1–${cb.rows})`);
        if (isBlocked(cb, p!.x, p!.y)) fail(`Feld ${field.toUpperCase()} ist durch Gelände blockiert`);
        if (placed.includes(cellName(p!.x, p!.y))) fail(`Feld ${field.toUpperCase()} ist doppelt vergeben`);
        const other = cb.units.find((x) => x !== u && x.x === p!.x && x.y === p!.y);
        if (other) { other.x = u.x; other.y = u.y; } // Plätze tauschen
        u.x = p!.x; u.y = p!.y;
        placed.push(cellName(p!.x, p!.y));
      });
      c.combat = cb;
      const where = cb.units.map((u) => `${u.name} ${cellName(u.x, u.y)}`).join(', ');
      return { summary: `${old ? `Ersetzt den offenen Kampf „${old.name}“${old.started ? ` (Runde ${old.round})` : ''}. ` : ''}Kampf vorbereitet: ${arena?.name ?? 'Leeres Feld'} – ${ch.enemies.map((e) => `${e.count}× ${e.name}`).join(', ')}. Aufstellung: ${where}` };
    }
    case 'moveUnit': {
      const cb = c.combat ?? fail('Es läuft kein Kampf');
      const u = cb.units.find((x) => norm(x.name) === norm(ch.unit)) ?? fail(`Einheit „${ch.unit}“ gibt es im Kampf nicht`);
      const p = parseCell(ch.to);
      if (!p || p.x >= cb.cols || p.y >= cb.rows || p.x < 0 || p.y < 0) fail(`Feld „${ch.to}“ liegt nicht in der Arena (Spalten A–${colName(cb.cols - 1)}, Zeilen 1–${cb.rows})`);
      if (isBlocked(cb, p!.x, p!.y)) fail(`Feld ${ch.to.toUpperCase()} ist durch Gelände blockiert`);
      const other = cb.units.find((x) => x !== u && x.x === p!.x && x.y === p!.y && (x.characterId ? (c.characters.find((h) => h.id === x.characterId)?.hp ?? 0) > 0 : x.hp > 0));
      if (other) fail(`Auf ${ch.to.toUpperCase()} steht bereits ${other.name}`);
      const from = cellName(u.x, u.y);
      const dist = u.x !== null && u.y !== null ? gridDistanceMeters(u.x, u.y, p!.x, p!.y) : 0;
      u.x = p!.x; u.y = p!.y;
      return { summary: `${u.name}: ${from} → ${cellName(p!.x, p!.y)}${dist ? ` (${dist.toLocaleString('de-DE')} m)` : ''}` };
    }
    case 'unitHp': {
      const cb = c.combat ?? fail('Es läuft kein Kampf');
      const u = cb.units.find((x) => norm(x.name) === norm(ch.unit)) ?? fail(`Einheit „${ch.unit}“ gibt es im Kampf nicht`);
      if (u.characterId) {
        const hero = c.characters.find((h) => h.id === u.characterId)!;
        applyHpChange(hero, ch.delta);
        return { summary: `${u.name}: ${ch.delta > 0 ? '+' : ''}${ch.delta} TP → ${hero.hp}/${hero.maxHp}` };
      }
      u.hp = Math.max(0, Math.min(u.maxHp, u.hp + ch.delta));
      return { summary: `${u.name}: ${ch.delta > 0 ? '+' : ''}${ch.delta} TP → ${u.hp}/${u.maxHp}${u.hp === 0 ? ' (besiegt)' : ''}` };
    }
    case 'endCombat': {
      if (!c.combat) fail('Es läuft kein Kampf');
      c.combat = null;
      return { summary: 'Kampf beendet' };
    }
  }
}

/** Simuliert alle Änderungen nacheinander auf einer Kopie und liefert die Vorschau. */
export function evaluateChanges(campaign: Campaign, parsed: ParsedChangeFile): EvaluatedChange[] {
  const work: Campaign = structuredClone(campaign);
  return parsed.items.map((it, index) => {
    if (!it.parsed) return { index, raw: it.raw, ok: false, summary: describeRaw(it.raw), reason: it.error };
    const trial = structuredClone(work);
    try {
      const { summary } = step(trial, it.parsed);
      Object.assign(work, trial); // nur bei Erfolg übernehmen
      return { index, raw: it.raw, change: it.parsed, ok: true, summary };
    } catch (e) {
      return { index, raw: it.raw, change: it.parsed, ok: false, summary: describeRaw(it.raw), reason: (e as Error).message };
    }
  });
}

/** Wendet die ausgewählten (gültigen) Änderungen an und gibt eine neue Kampagne zurück. */
export function applyChanges(campaign: Campaign, changes: Change[]): { campaign: Campaign; applied: string[]; failed: string[] } {
  const work: Campaign = structuredClone(campaign);
  const applied: string[] = [];
  const failed: string[] = [];
  for (const ch of changes) {
    const trial = structuredClone(work);
    try {
      applied.push(step(trial, ch).summary);
      Object.assign(work, trial);
    } catch (e) {
      failed.push((e as Error).message);
    }
  }
  return { campaign: work, applied, failed };
}

function describeRaw(raw: unknown): string {
  try {
    return JSON.stringify(raw).slice(0, 140);
  } catch {
    return String(raw);
  }
}

export { CHANGE_FORMAT_HELP } from './changeFormat';
