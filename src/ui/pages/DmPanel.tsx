import { useState } from 'react';
import { Plus, Trash2, Skull, Eye, Crown, MapPin, ScrollText, UserRound, Map as MapIcon, Swords, Save } from 'lucide-react';
import type { EnemyTemplate } from '../../core/types';
import { useCampaign, useUpdate, useStore, useToast } from '../../state/store';
import { uid } from '../../core/id';
import { formatMeters } from '../../core/rules';
import { Card, ConfirmButton, Field, Modal, NumberInput, PageHeader, TextInput } from '../components';

export function DmPage() {
  const c = useCampaign();
  const update = useUpdate();
  const toast = useToast();
  const createSnapshot = useStore((s) => s.createSnapshot);
  const [enemy, setEnemy] = useState<EnemyTemplate | 'new' | null>(null);
  const world = c.maps.find((m) => m.id === c.activeWorldMapId)!;
  const hiddenPlaces = world.markers.filter((m) => !m.discovered);
  const hiddenNpcs = c.npcs.filter((n) => !n.known);
  const hiddenQuests = c.quests.filter((q) => q.status === 'unbekannt');
  return (
    <div>
      <PageHeader title="Spielleiter" subtitle="Kampagnenverwaltung – diese Seite ist nur in der Spielleiteransicht erreichbar." />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { href: '#/helden', icon: Crown, label: 'Charaktere' },
          { href: '#/npcs', icon: UserRound, label: 'NPCs' },
          { href: `#/karten/${world.id}`, icon: MapPin, label: 'Orte' },
          { href: '#/karte', icon: MapIcon, label: 'Karten' },
          { href: '#/quests', icon: ScrollText, label: 'Quests' },
          { href: '#/kampf', icon: Swords, label: 'Kampf' },
        ].map(({ href, icon: I, label }) => <a key={label} href={href} className="card flex flex-col items-center gap-2 p-4 text-sm hover:border-arcane-500/50"><I size={22} className="text-arcane-400" />{label}</a>)}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Kampagne">
          <div className="space-y-3">
            <Field label="Kampagnenname"><TextInput value={c.name} onChange={(v) => update((d) => { d.name = v; })} /></Field>
            <Field label="Aktuelles Kapitel"><TextInput value={c.chapter} onChange={(v) => update((d) => { d.chapter = v; })} /></Field>
            <Field label="Datum im Spiel"><TextInput value={c.ingameDate} onChange={(v) => update((d) => { d.ingameDate = v; })} /></Field>
            <Field label="Spielleiter-Briefing (Hintergrund, Plot, Geheimnisse)" hint="Wird nur in die Zusammenfassung für Claude übernommen, wenn „Spielleiter-Briefing“ gewählt ist."><TextInput multiline rows={7} value={c.dmBriefing} onChange={(v) => update((d) => { d.dmBriefing = v; })} /></Field>
            <button className="btn-secondary" onClick={async () => { await createSnapshot('Spielleiter-Sicherung'); toast('Speicherpunkt erstellt.', 'success'); }}><Save size={16} /> Speicherpunkt anlegen</button>
          </div>
        </Card>

        <Card title="Gegnervorlagen" actions={<button className="btn-secondary !min-h-[36px]" onClick={() => setEnemy('new')} data-testid="new-enemy"><Plus size={15} /> Gegner</button>}>
          <ul className="divide-y divide-gold-700/15">
            {c.enemies.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2">
                <Skull size={18} className="shrink-0 text-blood-400" />
                <button className="min-w-0 flex-1 text-left" onClick={() => setEnemy(e)}>
                  <div className="font-medium">{e.name}</div>
                  <div className="truncate text-xs text-parchment-200/55">TP {e.maxHp} · RK {e.ac} · {formatMeters(e.speed)} · {e.attacks}</div>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={<span className="flex items-center gap-2"><Eye size={15} /> Noch verborgen</span>}>
          <div className="space-y-4 text-sm">
            <div><div className="label">Unentdeckte Orte ({hiddenPlaces.length})</div>
              <div className="flex flex-wrap gap-1.5">{hiddenPlaces.map((m) => <button key={m.id} className="chip min-h-[34px] border-arcane-500/40 text-arcane-400" title="Für Spieler freischalten" onClick={() => { update((d) => { const x = d.maps.find((y) => y.id === world.id)?.markers.find((y) => y.id === m.id); if (x) x.discovered = true; }); toast(`${m.name} freigeschaltet.`, 'success'); }}>{m.name} <Eye size={12} /></button>)}</div>
            </div>
            <div><div className="label">Unbekannte NPCs ({hiddenNpcs.length})</div>
              <div className="flex flex-wrap gap-1.5">{hiddenNpcs.map((n) => <button key={n.id} className="chip min-h-[34px] border-arcane-500/40 text-arcane-400" onClick={() => { update((d) => { const x = d.npcs.find((y) => y.id === n.id); if (x) x.known = true; }); toast(`${n.name} ist der Gruppe jetzt bekannt.`, 'success'); }}>{n.name} <Eye size={12} /></button>)}</div>
            </div>
            <div><div className="label">Nicht vergebene Quests ({hiddenQuests.length})</div>
              <div className="flex flex-wrap gap-1.5">{hiddenQuests.map((q) => <button key={q.id} className="chip min-h-[34px] border-arcane-500/40 text-arcane-400" onClick={() => { update((d) => { const x = d.quests.find((y) => y.id === q.id); if (x) { x.status = 'aktiv'; x.receivedAt = new Date().toISOString(); } }); toast(`Quest „${q.title}“ vergeben.`, 'success'); }}>{q.title} <Eye size={12} /></button>)}</div>
            </div>
            <p className="text-xs text-parchment-200/50">Antippen schaltet den Eintrag für die Spieler frei.</p>
          </div>
        </Card>
      </div>
      {enemy && <EnemyEditor e={enemy === 'new' ? undefined : enemy} onClose={() => setEnemy(null)} />}
    </div>
  );
}

function EnemyEditor({ e, onClose }: { e?: EnemyTemplate; onClose: () => void }) {
  const update = useUpdate();
  const [t, setT] = useState<EnemyTemplate>(() => e ?? { id: uid(), name: '', maxHp: 10, ac: 12, speed: 9, initiativeBonus: 0, attacks: '', notes: '' });
  const set = <K extends keyof EnemyTemplate>(k: K, v: EnemyTemplate[K]) => setT((p) => ({ ...p, [k]: v }));
  return (
    <Modal open onClose={onClose} title={e ? 'Gegner bearbeiten' : 'Neuer Gegner'} footer={<>{e && <ConfirmButton className="btn-danger mr-auto" confirmText="Löschen?" onConfirm={() => { update((d) => { d.enemies = d.enemies.filter((x) => x.id !== e.id); }); onClose(); }}><Trash2 size={15} /></ConfirmButton>}<button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!t.name.trim()} onClick={() => { update((d) => { const i = d.enemies.findIndex((x) => x.id === t.id); if (i >= 0) d.enemies[i] = t; else d.enemies.push(t); }); onClose(); }} data-testid="enemy-save">Speichern</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" className="col-span-2"><input className="input" autoFocus value={t.name} onChange={(ev) => set('name', ev.target.value)} data-testid="enemy-name" /></Field>
        <Field label="Max. TP"><NumberInput value={t.maxHp} min={1} max={999} compact onChange={(v) => set('maxHp', v)} ariaLabel="Maximale TP" /></Field>
        <Field label="RK"><NumberInput value={t.ac} min={1} max={30} compact onChange={(v) => set('ac', v)} ariaLabel="RK" /></Field>
        <Field label="Bewegung (m)"><NumberInput value={t.speed} min={0} max={36} step={1.5} compact onChange={(v) => set('speed', v)} ariaLabel="Bewegung" /></Field>
        <Field label="Initiativebonus"><NumberInput value={t.initiativeBonus} min={-5} max={10} compact onChange={(v) => set('initiativeBonus', v)} ariaLabel="Initiativebonus" /></Field>
        <Field label="Angriffe" className="col-span-2"><textarea className="input" rows={2} value={t.attacks} onChange={(ev) => set('attacks', ev.target.value)} placeholder="z. B. Krummsäbel +4 (1W6+2)" /></Field>
        <Field label="Notizen" className="col-span-2"><textarea className="input" rows={2} value={t.notes} onChange={(ev) => set('notes', ev.target.value)} /></Field>
      </div>
    </Modal>
  );
}
