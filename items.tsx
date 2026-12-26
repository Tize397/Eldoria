import { useMemo, useState, type DragEvent } from 'react';
import { Sword, Shield, FlaskConical, Apple, Scroll, Sparkles, Package, Gem, Key, Coins, Plus, Minus, Pencil, Trash2, ArrowRightLeft, BookOpen, Wand2, Crown, Search, Shirt } from 'lucide-react';
import { GEAR, GEAR_BY_ID, SLOT_LABELS, detectGear, isEquippable, checkProficiency, type GearDef } from '../core/equipment';
import type { Character } from '../core/types';
import type { Item, ItemCategory, Rarity } from '../core/types';
import { CATEGORY_LABELS, RARITY_LABELS } from '../core/rules';
import { useCampaign, useToast } from '../state/store';
import type { ItemCondition } from '../core/types';
import { type InvRef, changeQuantity, getInventory, invLabel, moveItem, removeItem, upsertItem, changeGold, getGold, transferGold, equip, unequip } from '../state/actions';
import { Modal, Field, NumberInput, ConfirmButton, EmptyState, Badge, cn } from './components';
import { item as makeItem } from '../core/seed';
import { CATALOG, CATALOG_GROUPS, itemFromCatalog, type CatalogEntry, type CatalogGroup } from '../core/catalog';

export const ITEM_ICONS: Record<string, typeof Sword> = { sword: Sword, shield: Shield, flask: FlaskConical, food: Apple, scroll: Scroll, sparkles: Sparkles, package: Package, gem: Gem, key: Key, coins: Coins, book: BookOpen, wand: Wand2, crown: Crown };

export const RARITY_COLORS: Record<Rarity, string> = {
  gewoehnlich: 'text-parchment-200 border-parchment-200/20',
  ungewoehnlich: 'text-moss-400 border-moss-500/40',
  selten: 'text-arcane-400 border-arcane-500/40',
  sehr_selten: 'text-[#c58af0] border-[#a35fd6]/40',
  legendaer: 'text-gold-300 border-gold-500/60',
};

export function ItemIcon({ icon, rarity, size = 20 }: { icon: string; rarity: Rarity; size?: number }) {
  const I = ITEM_ICONS[icon] ?? Package;
  return (
    <div className={cn('flex shrink-0 items-center justify-center rounded-xl border bg-ink-950/60', RARITY_COLORS[rarity])} style={{ width: size + 20, height: size + 20 }}>
      <I size={size} />
    </div>
  );
}

export function ItemEditor({ open, onClose, initial, onSave, title, onDelete }: { open: boolean; onClose: () => void; initial?: Item; onSave: (i: Item) => void; title: string; onDelete?: () => void }) {
  const [it, setIt] = useState<Item>(() => initial ?? makeItem('', 'sonstiges'));
  const [err, setErr] = useState('');
  const set = <K extends keyof Item>(k: K, v: Item[K]) => setIt((p) => ({ ...p, [k]: v }));
  const save = () => {
    if (!it.name.trim()) return setErr('Bitte einen Namen eingeben.');
    if (it.quantity < 1) return setErr('Menge muss mindestens 1 sein.');
    onSave({ ...it, name: it.name.trim(), ...(it.condition === 'zerstoert' ? { equipped: false, slotUsed: undefined } : {}) });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={title} footer={<>{onDelete && <ConfirmButton className="btn-danger mr-auto" confirmText="Wirklich entfernen?" onConfirm={() => { onDelete(); onClose(); }}><Trash2 size={15} /> Entfernen</ConfirmButton>}<button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" onClick={save} data-testid="item-save">Speichern</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><input className="input" autoFocus value={it.name} onChange={(e) => set('name', e.target.value)} data-testid="item-name" /></Field>
        <Field label="Kategorie">
          <select className="input" value={it.category} onChange={(e) => { const cat = e.target.value as ItemCategory; setIt((p) => ({ ...p, category: cat, icon: makeItem('', cat).icon })); }} data-testid="item-category">
            {(Object.keys(CATEGORY_LABELS) as ItemCategory[]).map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
          </select>
        </Field>
        <Field label="Seltenheit">
          <select className="input" value={it.rarity} onChange={(e) => set('rarity', e.target.value as Rarity)}>
            {(Object.keys(RARITY_LABELS) as Rarity[]).map((k) => <option key={k} value={k}>{RARITY_LABELS[k]}</option>)}
          </select>
        </Field>
        <Field label="Menge"><NumberInput value={it.quantity} min={1} max={9999} onChange={(v) => set('quantity', Math.round(v))} ariaLabel="Menge" /></Field>
        <Field label="Wert (Gold pro Stück)"><NumberInput value={it.value} min={0} onChange={(v) => set('value', v)} ariaLabel="Wert" /></Field>
        <Field label="Gewicht in kg (optional)">
          <input className="input" inputMode="decimal" value={it.weight ?? ''} onChange={(e) => { const v = parseFloat(e.target.value.replace(',', '.')); set('weight', Number.isFinite(v) ? v : undefined); }} />
        </Field>
        <Field group label="Symbol">
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(ITEM_ICONS).map((k) => {
              const I = ITEM_ICONS[k];
              return <button type="button" key={k} onClick={() => set('icon', k)} className={cn('btn-icon !h-9 !w-9', it.icon === k && '!border-gold-400 !text-gold-300')} aria-label={`Symbol ${k}`}><I size={16} /></button>;
            })}
          </div>
        </Field>
        <Field label="Beschreibung" className="sm:col-span-2"><textarea className="input" rows={3} value={it.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <EquipFields it={it} setIt={setIt} />
      </div>
      {err && <p className="mt-3 text-sm text-blood-400">{err}</p>}
    </Modal>
  );
}

function MoveDialog({ from, item, onClose }: { from: InvRef; item: Item; onClose: () => void }) {
  const c = useCampaign();
  const toast = useToast();
  const targets: InvRef[] = ['party', ...c.characters.map((ch) => ch.id)].filter((t) => t !== from);
  const [to, setTo] = useState<InvRef>(targets[0] ?? 'party');
  const [qty, setQty] = useState(item.quantity);
  return (
    <Modal open onClose={onClose} title={`„${item.name}“ übergeben`} footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!targets.length} data-testid="move-confirm" onClick={() => { moveItem(from, to, item.id, qty); toast(`${qty}× ${item.name} → ${invLabel(c, to)}`, 'success'); onClose(); }}>Übergeben</button></>}>
      {targets.length === 0 ? <p className="text-sm">Kein anderes Inventar vorhanden.</p> : (
        <div className="space-y-3">
          <Field group label="An">
            <div className="grid gap-2">
              {targets.map((t) => (
                <button key={t} type="button" onClick={() => setTo(t)} className={cn('btn-secondary justify-start', to === t && '!border-gold-400 !bg-gold-500/10 text-gold-300')}>{invLabel(c, t)}</button>
              ))}
            </div>
          </Field>
          {item.quantity > 1 && <Field label={`Menge (von ${item.quantity})`}><NumberInput value={qty} min={1} max={item.quantity} onChange={setQty} ariaLabel="Menge zum Übergeben" /></Field>}
        </div>
      )}
    </Modal>
  );
}

export function GoldControl({ owner }: { owner: InvRef }) {
  const c = useCampaign();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [target, setTarget] = useState<InvRef>('');
  const gold = getGold(c, owner);
  const n = parseInt(amount, 10);
  const valid = Number.isFinite(n) && n > 0;
  const others: InvRef[] = ['party', ...c.characters.map((ch) => ch.id)].filter((t) => t !== owner);
  return (
    <div className="rounded-xl border border-gold-700/25 bg-ink-950/40 p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm text-parchment-200/70"><Coins size={16} className="text-gold-400" /> Gold</span>
        <span className="font-display text-xl text-gold-300 tabular-nums" data-testid={`gold-${owner}`}>{gold}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <input className="input !w-24 text-center" inputMode="numeric" placeholder="Betrag" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} aria-label="Goldbetrag" data-testid={`gold-amount-${owner}`} />
        <button className="btn-secondary !px-3" disabled={!valid} onClick={() => { changeGold(owner, n); setAmount(''); }} data-testid={`gold-add-${owner}`}>+ Einnahme</button>
        <button className="btn-secondary !px-3" disabled={!valid} onClick={() => { if (changeGold(owner, -n)) setAmount(''); else toast(`Nicht genug Gold (vorhanden: ${gold}).`, 'warn'); }} data-testid={`gold-sub-${owner}`}>− Ausgabe</button>
        {others.length > 0 && (
          <div className="flex gap-2">
            <select className="input !w-auto" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Gold übergeben an">
              <option value="">Übergeben an…</option>
              {others.map((o) => <option key={o} value={o}>{invLabel(c, o)}</option>)}
            </select>
            <button className="btn-secondary !px-3" disabled={!valid || !target} onClick={() => { if (transferGold(owner, target, n)) { toast(`${n} Gold → ${invLabel(c, target)}`, 'success'); setAmount(''); } else toast('Nicht genug Gold.', 'warn'); }}><ArrowRightLeft size={16} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

export function InventoryPanel({ owner, showGold = true }: { owner: InvRef; showGold?: boolean }) {
  const c = useCampaign();
  const items = getInventory(c, owner) ?? [];
  const ownerChar = owner === 'party' ? undefined : c.characters.find((x) => x.id === owner);
  const [editing, setEditing] = useState<Item | null | 'new'>(null);
  const [moving, setMoving] = useState<Item | null>(null);
  const [catalog, setCatalog] = useState(false);
  const [filter, setFilter] = useState<ItemCategory | 'alle'>('alle');
  const [q, setQ] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const shown = useMemo(() => items.filter((i) => (filter === 'alle' || i.category === filter) && (!q || i.name.toLowerCase().includes(q.toLowerCase()))), [items, filter, q]);
  const totalWeight = items.reduce((s, i) => s + (i.weight ?? 0) * i.quantity, 0);
  const totalValue = items.reduce((s, i) => s + i.value * i.quantity, 0);

  // Drag-and-drop (Desktop) – auf Touchgeräten wird stattdessen der „Übergeben“-Knopf genutzt
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    try {
      const { from, itemId } = JSON.parse(e.dataTransfer.getData('application/x-eldoria-item'));
      const src = getInventory(c, from)?.find((i) => i.id === itemId);
      if (src && from !== owner) moveItem(from, owner, itemId, src.quantity);
    } catch {
      /* kein Eldoria-Gegenstand */
    }
  };

  return (
    <div
      onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-eldoria-item')) { e.preventDefault(); setDragOver(true); } }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      className={cn('rounded-2xl transition', dragOver && 'ring-2 ring-gold-400 ring-offset-4 ring-offset-ink-900')}
      data-testid={`inventory-${owner}`}
    >
      {showGold && <div className="mb-3"><GoldControl owner={owner} /></div>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[140px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-200/40" />
          <input className="input !pl-9" placeholder="Suchen…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Gegenstände durchsuchen" />
        </div>
        <select className="input !w-auto" value={filter} onChange={(e) => setFilter(e.target.value as never)} aria-label="Kategorie filtern">
          <option value="alle">Alle Kategorien</option>
          {(Object.keys(CATEGORY_LABELS) as ItemCategory[]).map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
        </select>
        <button className="btn-primary" onClick={() => setCatalog(true)} data-testid={`catalog-${owner}`}><BookOpen size={16} /> Aus Katalog</button>
        <button className="btn-secondary" onClick={() => setEditing('new')} data-testid={`add-item-${owner}`}><Plus size={16} /> Gegenstand</button>
      </div>

      {items.length === 0 ? <EmptyState title="Leer" text="Noch keine Gegenstände. Am Desktop kannst du Gegenstände auch hierher ziehen." /> : (
        <ul className="divide-y divide-gold-700/15 rounded-xl border border-gold-700/20 bg-ink-950/30">
          {shown.map((it) => (
            <li key={it.id} draggable onDragStart={(e) => { e.dataTransfer.setData('application/x-eldoria-item', JSON.stringify({ from: owner, itemId: it.id })); e.dataTransfer.effectAllowed = 'move'; }} className="flex items-center gap-3 px-3 py-2.5" data-testid="item-row">
              <ItemIcon icon={it.icon} rarity={it.rarity} />
              <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(it)}>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5"><span className={cn('truncate font-medium', RARITY_COLORS[it.rarity].split(' ')[0], it.condition === 'zerstoert' && 'line-through opacity-60')}>{it.name}</span><ItemBadges item={it} ch={ownerChar} /></div>
                <div className="truncate text-xs text-parchment-200/50">{CATEGORY_LABELS[it.category]} · {RARITY_LABELS[it.rarity]}{it.value ? ` · ${it.value} G` : ''}{it.weight ? ` · ${it.weight.toLocaleString('de-DE')} kg` : ''}{it.description ? ` · ${it.description}` : ''}</div>
              </button>
              <div className="flex items-center">
                <button className="btn-icon !h-9 !w-9 rounded-r-none" aria-label={`${it.name}: Menge verringern`} onClick={() => changeQuantity(owner, it.id, -1)}><Minus size={14} /></button>
                <span className="flex h-9 min-w-[2.5rem] items-center justify-center border-y border-gold-700/30 bg-ink-950/60 px-1 text-sm tabular-nums" data-testid="item-qty">{it.quantity}</span>
                <button className="btn-icon !h-9 !w-9 rounded-l-none" aria-label={`${it.name}: Menge erhöhen`} onClick={() => changeQuantity(owner, it.id, 1)}><Plus size={14} /></button>
              </div>
              <EquipButton owner={owner} item={it} />
              <button className="btn-icon !h-9 !w-9" title="Übergeben" aria-label={`${it.name} übergeben`} onClick={() => setMoving(it)} data-testid="item-move"><ArrowRightLeft size={15} /></button>
              <div className="hidden sm:flex">
                <button className="btn-icon !h-9 !w-9 mr-1" aria-label={`${it.name} bearbeiten`} onClick={() => setEditing(it)}><Pencil size={14} /></button>
                <ConfirmButton className="btn-icon !h-9 !w-auto min-w-[2.25rem] px-2 text-xs" confirmText="Löschen?" title={`${it.name} entfernen`} onConfirm={() => removeItem(owner, it.id)}><Trash2 size={14} /></ConfirmButton>
              </div>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-parchment-200/50">Keine Treffer.</li>}
        </ul>
      )}
      {items.length > 0 && <div className="mt-2 flex justify-end gap-4 text-xs text-parchment-200/50"><span>Gesamtwert: {totalValue.toLocaleString('de-DE')} G</span>{totalWeight > 0 && <span>Gewicht: {totalWeight.toLocaleString('de-DE', { maximumFractionDigits: 2 })} kg</span>}</div>}

      {editing && (
        <ItemEditor
          open
          title={editing === 'new' ? 'Neuer Gegenstand' : 'Gegenstand bearbeiten'}
          initial={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={(i) => upsertItem(owner, i)}
          onDelete={editing === 'new' ? undefined : () => removeItem(owner, editing.id)}
        />
      )}
      {moving && <MoveDialog from={owner} item={moving} onClose={() => setMoving(null)} />}
      {catalog && <CatalogPicker owner={owner} onClose={() => setCatalog(false)} />}
    </div>
  );
}

export function gearSummary(g: GearDef): string {
  if (g.armor) return g.armor.type === 'kleidung' ? 'Keine Rüstung (RK 10 + GES)' : `RK ${g.armor.base}${g.armor.type === 'schwer' ? '' : g.armor.dexMax !== undefined ? ` + GES (max. ${g.armor.dexMax})` : ' + GES'}${g.armor.strReq ? ` · Stärke ${g.armor.strReq}` : ''}${g.armor.stealthDisadv ? ' · Nachteil Heimlichkeit' : ''}`;
  if (g.shield) return `+${g.shield} RK`;
  if (g.weapon?.focus) return 'Zauberfokus';
  if (g.weapon) return `${g.weapon.damage} ${g.weapon.type}${g.weapon.versatile ? ` (beidhändig ${g.weapon.versatile})` : ''}${g.weapon.finesse ? ' · Finesse' : ''}${g.weapon.light ? ' · leicht' : ''}${g.weapon.twoHanded ? ' · zweihändig' : ''}${g.weapon.range ? ` · ${g.weapon.range}` : ''}`;
  const bonus = [g.acBonus ? `+${g.acBonus} RK` : '', g.saveBonus ? `+${g.saveBonus} Rettungswürfe` : ''].filter(Boolean).join(', ');
  return bonus || SLOT_LABELS[g.slot];
}

const CONDITION_LABELS: Record<ItemCondition, string> = { intakt: 'Intakt', beschaedigt: 'Beschädigt (−1)', zerstoert: 'Zerstört (wirkungslos)' };
const ITEM_COLORS = ['#6b2a22', '#2f4a6b', '#3f5527', '#39403a', '#3d4770', '#5b3e28', '#7d2b1f', '#2b2a2e', '#a89474', '#6e5a7a'];

function EquipFields({ it, setIt }: { it: Item; setIt: (fn: (p: Item) => Item) => void }) {
  const detected = detectGear(it.name, it.category);
  const g = it.gearId && it.gearId !== '-' ? GEAR_BY_ID[it.gearId] : detected;
  const groups: [string, GearDef[]][] = [['Rüstung', GEAR.filter((x) => x.slot === 'armor')], ['Schilde', GEAR.filter((x) => x.shield)], ['Waffen', GEAR.filter((x) => x.category === 'waffe')], ['Nebenhand', GEAR.filter((x) => x.slot === 'offHand' && !x.shield)], ['Kopf', GEAR.filter((x) => x.slot === 'head')], ['Umhänge, Taschen & Accessoires', GEAR.filter((x) => ['cloak', 'back', 'hands', 'neck', 'ring', 'belt', 'shoulders', 'waist'].includes(x.slot))]];
  return (
    <div className="space-y-3 rounded-xl border border-gold-700/25 bg-ink-950/30 p-3 sm:col-span-2">
      <div className="label !mb-0 flex items-center gap-1.5"><Shirt size={13} /> Ausrüstung & Darstellung</div>
      <Field label="Ausrüstungstyp" hint={g ? `${SLOT_LABELS[g.slot]} · ${gearSummary(g)}` : 'Nicht anlegbar – ändert weder Werte noch Figur.'}>
        <select className="input" value={it.gearId ?? ''} onChange={(e) => setIt((p) => ({ ...p, gearId: e.target.value || undefined }))} data-testid="item-gear">
          <option value="">{detected ? `Automatisch erkannt: ${detected.name}` : 'Automatisch (nichts erkannt)'}</option>
          <option value="-">Kein Ausrüstungsgegenstand</option>
          {groups.map(([label, list]) => <optgroup key={label} label={label}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
        </select>
      </Field>
      {g && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Magischer Bonus">
            <select className="input" value={it.magicBonus ?? 0} onChange={(e) => setIt((p) => ({ ...p, magicBonus: Number(e.target.value) || undefined }))}>
              {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n ? `+${n}` : 'Keiner'}</option>)}
            </select>
          </Field>
          <Field label="Zustand">
            <select className="input" value={it.condition ?? 'intakt'} onChange={(e) => setIt((p) => ({ ...p, condition: e.target.value as ItemCondition }))} data-testid="item-condition">
              {(Object.keys(CONDITION_LABELS) as ItemCondition[]).map((k) => <option key={k} value={k}>{CONDITION_LABELS[k]}</option>)}
            </select>
          </Field>
          {g.colorable && (
            <Field group label="Farbe in der Darstellung" className="sm:col-span-2">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setIt((p) => ({ ...p, color: undefined }))} className={cn('chip min-h-[32px]', !it.color ? 'border-gold-400 text-gold-300' : 'border-gold-700/30 text-parchment-200/60')}>Standard</button>
                {ITEM_COLORS.map((c) => <button key={c} type="button" aria-label={`Farbe ${c}`} onClick={() => setIt((p) => ({ ...p, color: c }))} className={cn('h-8 w-8 rounded-full border-2', it.color === c ? 'border-gold-300' : 'border-ink-600')} style={{ background: c }} />)}
              </div>
            </Field>
          )}
        </div>
      )}
    </div>
  );
}

export function EquipButton({ owner, item }: { owner: string; item: Item }) {
  const toast = useToast();
  if (owner === 'party' || !isEquippable(item)) return null;
  const destroyed = item.condition === 'zerstoert';
  return (
    <button
      className={cn('btn-icon !h-9 !w-auto min-w-[2.25rem] gap-1 px-2 text-xs', item.equipped && '!border-gold-400 !bg-gold-500/15 text-gold-300')}
      disabled={destroyed}
      title={destroyed ? 'Zerstört – kann nicht angelegt werden' : item.equipped ? 'Ablegen' : 'Anlegen'}
      aria-label={`${item.name} ${item.equipped ? 'ablegen' : 'anlegen'}`}
      aria-pressed={!!item.equipped}
      data-testid="item-equip"
      onClick={() => {
        if (item.equipped) unequip(owner, item.id);
        else equip(owner, item.id).forEach((n) => toast(n, 'info'));
      }}
    >
      <Shirt size={14} /> <span className="hidden sm:inline">{item.equipped ? 'Angelegt' : 'Anlegen'}</span>
    </button>
  );
}

export function ItemBadges({ item, ch }: { item: Item; ch?: Character }) {
  const g = item.gearId && item.gearId !== '-' ? GEAR_BY_ID[item.gearId] : undefined;
  const prof = ch && g ? checkProficiency(ch, g) : undefined;
  return (
    <>
      {item.equipped && <Badge tone="gold">{g ? SLOT_LABELS[item.slotUsed ?? g.slot] : 'angelegt'}</Badge>}
      {!!item.magicBonus && <Badge tone="blue">+{item.magicBonus}</Badge>}
      {item.condition === 'beschaedigt' && <Badge tone="red">beschädigt</Badge>}
      {item.condition === 'zerstoert' && <Badge tone="gray">zerstört</Badge>}
      {prof && !prof.ok && <span title={`${prof.reason} – ${prof.effect}`} data-testid="badge-not-proficient"><Badge tone="red">nicht geübt</Badge></span>}
    </>
  );
}

/** Gegenstand aus dem Katalog wählen: Suche, Gruppen, Menge, magischer Bonus, direkt anlegen. */
export function CatalogPicker({ owner, onClose }: { owner: InvRef; onClose: () => void }) {
  const c = useCampaign();
  const toast = useToast();
  const ch = owner === 'party' ? undefined : c.characters.find((x) => x.id === owner);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<CatalogGroup | 'alle'>('alle');
  const [pick, setPick] = useState<CatalogEntry | null>(null);
  const [qty, setQty] = useState(1);
  const [magic, setMagic] = useState(0);
  const [wear, setWear] = useState(true);
  const shown = CATALOG.filter((e) => (group === 'alle' || e.group === group) && (!q || e.name.toLowerCase().includes(q.toLowerCase()) || e.description.toLowerCase().includes(q.toLowerCase())));
  const gear = pick?.gearId ? GEAR_BY_ID[pick.gearId] : undefined;
  const prof = ch && gear ? checkProficiency(ch, gear) : null;
  const add = () => {
    if (!pick) return;
    const it = itemFromCatalog(pick, { quantity: qty, magicBonus: gear ? magic : 0 });
    upsertItem(owner, it);
    let notes: string[] = [];
    if (ch && gear && wear) notes = equip(ch.id, it.id);
    toast(`${it.name}${qty > 1 ? ` ×${qty}` : ''} hinzugefügt${ch && gear && wear ? ' und angelegt' : ''}.${notes.length ? ' ' + notes.join(' ') : ''}`, notes.some((n) => n.startsWith('⚠')) ? 'warn' : 'success');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={`Aus Katalog – ${invLabel(c, owner)}`} wide footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!pick} onClick={add} data-testid="catalog-add"><Plus size={16} /> {pick ? `${pick.name} hinzufügen` : 'Erst auswählen'}</button></>}>
      <div className="space-y-3">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-200/40" />
          <input className="input !pl-9" placeholder="z. B. Heiltrank, Langschwert, Seil …" value={q} onChange={(e) => setQ(e.target.value)} autoFocus aria-label="Katalog durchsuchen" data-testid="catalog-search" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['alle', ...CATALOG_GROUPS] as const).map((g) => <button key={g} className={cn('chip', group === g ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/25 text-parchment-200/65')} onClick={() => setGroup(g)}>{g === 'alle' ? 'Alle' : g}</button>)}
        </div>
        <ul className="max-h-[42vh] divide-y divide-gold-700/15 overflow-y-auto rounded-xl border border-gold-700/20" data-testid="catalog-list">
          {shown.map((e) => {
            const g = e.gearId ? GEAR_BY_ID[e.gearId] : undefined;
            const p = ch && g ? checkProficiency(ch, g) : null;
            return (
              <li key={e.id}>
                <button className={cn('flex w-full items-center gap-3 px-3 py-2 text-left transition', pick?.id === e.id ? 'bg-gold-500/12' : 'hover:bg-ink-800/60')} onClick={() => { setPick(e); setQty(e.quantity ?? 1); setMagic(0); }} data-testid="catalog-entry" data-name={e.name}>
                  <ItemIcon icon={e.icon} rarity={e.rarity} size={18} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5 font-medium">{e.name}{p && <Badge tone="gold">nicht geübt</Badge>}</span>
                    <span className="block truncate text-xs text-parchment-200/55">{g ? gearSummary(g) : e.heal ? `Heilt ${e.heal} TP` : e.description}</span>
                  </span>
                  <span className="shrink-0 text-xs text-parchment-200/50">{e.value ? `${e.value} G` : ''}</span>
                </button>
              </li>
            );
          })}
          {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-parchment-200/50">Nichts gefunden – über „Gegenstand“ kannst du alles frei anlegen.</li>}
        </ul>
        {pick && (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gold-600/30 bg-ink-950/40 p-3">
            <Field label="Menge"><NumberInput value={qty} min={1} max={999} compact onChange={setQty} ariaLabel="Menge" /></Field>
            {gear && <Field label="Magischer Bonus"><NumberInput value={magic} min={0} max={3} compact onChange={setMagic} ariaLabel="Magischer Bonus" /></Field>}
            {ch && gear && <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={wear} onChange={(e) => setWear(e.target.checked)} data-testid="catalog-equip" /> direkt anlegen</label>}
            {prof && <p className="w-full text-xs text-gold-400">⚠ {prof.reason} – {prof.effect}</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
