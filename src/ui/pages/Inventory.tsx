import { useState } from 'react';
import { Plus, Trash2, Users } from 'lucide-react';
import { useCampaign, useUpdate } from '../../state/store';
import { uid } from '../../core/id';
import { Card, ConfirmButton, NumberInput, PageHeader, Tabs, TextInput } from '../components';
import { HeroPortrait } from '../figure';
import { InventoryPanel } from '../items';

export function InventoryPage() {
  const c = useCampaign();
  const update = useUpdate();
  const [tab, setTab] = useState<string>('party');
  const [res, setRes] = useState('');
  const tabs = [{ id: 'party', label: <span className="flex items-center gap-1.5"><Users size={15} /> Gruppe</span> }, ...c.characters.map((ch) => ({ id: ch.id, label: <span className="flex items-center gap-1.5"><HeroPortrait ch={ch} size={22} className="!rounded-md !ring-1" /> {ch.name}</span> })), { id: 'all', label: 'Alle nebeneinander' }];
  return (
    <div>
      <PageHeader title="Inventar" subtitle="Gegenstände per „Übergeben“-Knopf verschieben – am Desktop in der Ansicht „Alle nebeneinander“ auch per Drag & Drop." />
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'all' ? (
        <div className="grid gap-4 xl:grid-cols-3 lg:grid-cols-2">
          <Card title="Gruppeninventar"><InventoryPanel owner="party" /></Card>
          {c.characters.map((ch) => <Card key={ch.id} title={ch.name}><InventoryPanel owner={ch.id} /></Card>)}
        </div>
      ) : (
        <InventoryPanel key={tab} owner={tab} />
      )}
      {tab === 'party' && (
        <Card title="Gruppenressourcen" className="mt-6">
          <div className="space-y-2">
            {c.partyResources.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2">
                <TextInput className="!w-auto min-w-[140px] flex-1" value={r.name} onChange={(v) => update((d) => { const x = d.partyResources.find((y) => y.id === r.id); if (x) x.name = v; })} ariaLabel="Name der Ressource" />
                <NumberInput value={r.current} min={0} max={r.max ?? 99999} onChange={(v) => update((d) => { const x = d.partyResources.find((y) => y.id === r.id); if (x) x.current = v; })} ariaLabel={`${r.name} aktuell`} compact />
                <span className="text-xs text-parchment-200/50">max.</span>
                <input className="input !w-20 text-center" inputMode="numeric" placeholder="–" value={r.max ?? ''} onChange={(e) => { const v = parseInt(e.target.value, 10); update((d) => { const x = d.partyResources.find((y) => y.id === r.id); if (x) { x.max = Number.isFinite(v) && v > 0 ? v : undefined; if (x.max) x.current = Math.min(x.current, x.max); } }); }} aria-label={`${r.name} Maximum`} />
                <ConfirmButton className="btn-icon !w-auto px-3 text-xs" confirmText="Löschen?" title="Ressource löschen" onConfirm={() => update((d) => { d.partyResources = d.partyResources.filter((y) => y.id !== r.id); })}><Trash2 size={15} /></ConfirmButton>
              </div>
            ))}
          </div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (res.trim()) { update((d) => { d.partyResources.push({ id: uid(), name: res.trim(), current: 0 }); }); setRes(''); } }}>
            <input className="input" placeholder="Neue Ressource (z. B. Pfeile, Lampenöl)" value={res} onChange={(e) => setRes(e.target.value)} aria-label="Neue Ressource" />
            <button className="btn-secondary !px-3" aria-label="Ressource hinzufügen"><Plus size={16} /></button>
          </form>
        </Card>
      )}
    </div>
  );
}
