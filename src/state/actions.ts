// Wiederverwendbare Spielaktionen. Alle Änderungen laufen über store.update → automatische Speicherung.
import { useStore } from './store';
import type { Campaign, Character, Item, ItemCondition, RollMode } from '../core/types';
import { equipItem, unequipItem } from '../core/equipment';
import { applyDamage, applyHealing } from '../core/rules';
import { roll } from '../core/dice';
import { uid } from '../core/id';

const update = (fn: (c: Campaign) => void) => useStore.getState().update(fn);

export function getChar(c: Campaign, id: string) {
  return c.characters.find((x) => x.id === id);
}

export function updateChar(id: string, fn: (ch: Character) => void) {
  update((c) => {
    const ch = getChar(c, id);
    if (ch) fn(ch);
  });
}

/** delta < 0 = Schaden (zuerst temporäre TP), delta > 0 = Heilung (max. bis Maximum) */
export function changeHp(id: string, delta: number) {
  updateChar(id, (ch) => {
    if (delta < 0) {
      const r = applyDamage(ch.hp, ch.tempHp, -delta);
      ch.hp = r.hp;
      ch.tempHp = r.tempHp;
    } else {
      if (ch.hp === 0 && delta > 0) ch.deathSaves = { successes: 0, failures: 0 };
      ch.hp = applyHealing(ch.hp, ch.maxHp, delta);
    }
  });
}

export type InvRef = 'party' | string; // 'party' oder Charakter-ID

export function getInventory(c: Campaign, ref: InvRef): Item[] | undefined {
  return ref === 'party' ? c.partyInventory : getChar(c, ref)?.inventory;
}

export function invLabel(c: Campaign, ref: InvRef) {
  return ref === 'party' ? 'Gruppeninventar' : getChar(c, ref)?.name ?? '?';
}

export function upsertItem(ref: InvRef, item: Item) {
  update((c) => {
    const inv = getInventory(c, ref);
    if (!inv) return;
    const i = inv.findIndex((x) => x.id === item.id);
    if (i >= 0) inv[i] = item;
    else inv.push(item);
  });
}

export function removeItem(ref: InvRef, itemId: string) {
  update((c) => {
    const inv = getInventory(c, ref);
    if (!inv) return;
    const i = inv.findIndex((x) => x.id === itemId);
    if (i >= 0) inv.splice(i, 1);
  });
}

export function changeQuantity(ref: InvRef, itemId: string, delta: number) {
  update((c) => {
    const inv = getInventory(c, ref);
    const it = inv?.find((x) => x.id === itemId);
    if (!inv || !it) return;
    it.quantity = Math.max(0, it.quantity + delta);
    if (it.quantity === 0) inv.splice(inv.indexOf(it), 1);
  });
}

/** Verschiebt `qty` Stück eines Gegenstands. Gleichnamige Stapel im Ziel werden zusammengeführt. */
export function moveItem(from: InvRef, to: InvRef, itemId: string, qty: number) {
  if (from === to) return;
  update((c) => {
    const src = getInventory(c, from);
    const dst = getInventory(c, to);
    const it = src?.find((x) => x.id === itemId);
    if (!src || !dst || !it) return;
    const n = Math.max(1, Math.min(it.quantity, Math.floor(qty)));
    const stack = dst.find((x) => x.name.toLowerCase() === it.name.toLowerCase() && x.category === it.category && x.rarity === it.rarity);
    if (stack) stack.quantity += n;
    else dst.push({ ...it, id: n === it.quantity ? it.id : uid(), quantity: n, equipped: false, slotUsed: undefined });
    it.quantity -= n;
    if (it.quantity <= 0) src.splice(src.indexOf(it), 1);
  });
}

export function getGold(c: Campaign, ref: InvRef) {
  return ref === 'party' ? c.partyGold : getChar(c, ref)?.gold ?? 0;
}

export function changeGold(ref: InvRef, delta: number): boolean {
  const c = useStore.getState().campaign;
  if (getGold(c, ref) + delta < 0) return false;
  update((d) => {
    if (ref === 'party') d.partyGold += delta;
    else {
      const ch = getChar(d, ref);
      if (ch) ch.gold += delta;
    }
  });
  return true;
}

export function transferGold(from: InvRef, to: InvRef, amount: number): boolean {
  const c = useStore.getState().campaign;
  if (amount <= 0 || getGold(c, from) < amount || from === to) return false;
  update((d) => {
    const add = (ref: InvRef, v: number) => {
      if (ref === 'party') d.partyGold += v;
      else {
        const ch = getChar(d, ref);
        if (ch) ch.gold += v;
      }
    };
    add(from, -amount);
    add(to, amount);
  });
  return true;
}

export function rollAndLog(expression: string, opts: { label?: string; roller?: string; mode?: RollMode; dc?: number } = {}) {
  const r = roll(expression, opts);
  update((c) => {
    c.diceLog.unshift(r);
    if (c.diceLog.length > 500) c.diceLog.length = 500;
  });
  return r;
}

/** Gegenstand anlegen – Konflikte (z. B. zweite Rüstung) werden automatisch gelöst. */
export function equip(charId: string, itemId: string): string[] {
  let notes: string[] = [];
  updateChar(charId, (ch) => { notes = equipItem(ch, itemId); });
  return notes;
}

export function unequip(charId: string, itemId: string) {
  updateChar(charId, (ch) => unequipItem(ch, itemId));
}

/** Zustand setzen. Zerstörte Gegenstände werden automatisch abgelegt. */
export function setCondition(ref: InvRef, itemId: string, condition: ItemCondition) {
  update((c) => {
    const it = getInventory(c, ref)?.find((x) => x.id === itemId);
    if (!it) return;
    it.condition = condition;
    if (condition === 'zerstoert') { it.equipped = false; it.slotUsed = undefined; }
  });
}

/** Held löschen – auch aus einem laufenden Kampf entfernen. */
export function deleteCharacter(id: string) {
  update((c) => {
    c.characters = c.characters.filter((x) => x.id !== id);
    if (c.combat) c.combat.units = c.combat.units.filter((u) => u.characterId !== id);
  });
}
