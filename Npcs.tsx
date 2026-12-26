import { useState } from 'react';
import { Plus, Search, MapPin, Camera, Trash2, Pencil, EyeOff, Star } from 'lucide-react';
import type { Npc, NpcRelation, NpcStatus } from '../../core/types';
import { NPC_RELATION_LABELS, NPC_STATUS_LABELS } from '../../core/rules';
import { useCampaign, useDm, useUpdate } from '../../state/store';
import { uid } from '../../core/id';
import { Badge, ConfirmButton, DmOnly, EmptyState, Field, ImagePicker, Modal, PageHeader, cn } from '../components';
import { AppearanceEditor, NpcPortrait } from '../figure';
import { guessLook } from '../../core/avatar/npc';

const REL_TONE: Record<NpcRelation, 'green' | 'gold' | 'gray' | 'red' | 'blue'> = { verbuendet: 'green', freundlich: 'green', neutral: 'gray', misstrauisch: 'gold', feindlich: 'red', unbekannt: 'gray' };

export function NpcsPage() {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Npc | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // Spieler sehen nur NPCs, die der Gruppe bekannt sind
  const list = c.npcs.filter((n) => (dm || n.known) && (!q || `${n.name} ${n.location} ${n.description}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => Number(b.important) - Number(a.important) || a.name.localeCompare(b.name));
  return (
    <div>
      <PageHeader title="Personen" subtitle={dm ? 'Spielleiteransicht: alle NPCs inklusive Geheimnissen.' : 'Personen, denen ihr begegnet seid.'} actions={<button className="btn-primary" onClick={() => setEdit('new')} data-testid="new-npc"><Plus size={18} /> Neue Person</button>} />
      <div className="relative mb-4"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-200/40" /><input className="input !pl-9" placeholder="Name, Ort oder Beschreibung…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Personen durchsuchen" /></div>
      {list.length === 0 ? <EmptyState title="Keine Personen" /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((n) => (
            <article key={n.id} className={cn('card p-4', !n.known && 'border-dashed border-arcane-500/40')} data-testid="npc-card" data-name={n.name}>
              <div className="flex gap-3">
                <NpcPortrait n={n} size={84} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg leading-tight text-gold-300">{n.important && <Star size={13} className="mr-1 inline text-gold-500" />}{n.name}</h3>
                    <button className="btn-ghost !min-h-[34px] !px-2" onClick={() => setEdit(n)} aria-label={`${n.name} bearbeiten`}><Pencil size={15} /></button>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={REL_TONE[n.relation]}>{NPC_RELATION_LABELS[n.relation]}</Badge>
                    {n.status !== 'lebendig' && <Badge tone={n.status === 'tot' ? 'red' : 'gray'}>{NPC_STATUS_LABELS[n.status]}</Badge>}
                    {!n.known && <Badge tone="blue"><EyeOff size={11} /> der Gruppe unbekannt</Badge>}
                  </div>
                  <TrustBar v={n.trust ?? 0} />
                  {n.location && <div className="mt-1 flex items-center gap-1 text-xs text-parchment-200/60"><MapPin size={12} /> {n.location}</div>}
                </div>
              </div>
              <p className="mt-3 font-serif text-[16px] leading-snug text-parchment-100/90">{n.description}</p>
              <button className="mt-2 text-xs text-gold-400" onClick={() => setOpen(open === n.id ? null : n.id)}>{open === n.id ? 'Weniger' : 'Mehr anzeigen'}</button>
              {open === n.id && (
                <div className="mt-2 space-y-2 text-sm">
                  {n.personality && <div><span className="label">Persönlichkeit</span><p className="text-parchment-200/85">{n.personality}</p></div>}
                  {n.knownInfo && <div><span className="label">Bekannte Informationen</span><p className="whitespace-pre-line text-parchment-200/85">{n.knownInfo}</p></div>}
                  {!!n.memories?.length && <div><span className="label">Erinnert sich an euch</span><ul className="list-disc pl-5 text-parchment-200/85">{n.memories.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
                  <DmOnly label="Geheimnisse – nur Spielleiter"><p className="whitespace-pre-line" data-testid="npc-secret">{n.secrets || '—'}</p></DmOnly>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {edit && <NpcEditor npc={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} onDelete={edit !== 'new' ? () => update((d) => { d.npcs = d.npcs.filter((x) => x.id !== edit.id); }) : undefined} />}
    </div>
  );
}

const TRUST = ['Todfeind', 'Hass', 'Argwohn', 'offen', 'wohlgesinnt', 'vertraut', 'treu ergeben'];
/** Vertrauen von −3 bis +3 als kleine Leiste. */
function TrustBar({ v }: { v: number }) {
  return (
    <div className="mt-1.5 flex items-center gap-1" title={`Vertrauen ${v > 0 ? '+' : ''}${v}`} data-testid="npc-trust" data-trust={v}>
      {[-3, -2, -1, 1, 2, 3].map((i) => <span key={i} className={cn('h-1.5 w-4 rounded-full', v < 0 && i < 0 && i >= v ? 'bg-blood-500' : v > 0 && i > 0 && i <= v ? 'bg-moss-500' : 'bg-ink-600')} />)}
      <span className="ml-1 text-[11px] text-parchment-200/55">{TRUST[v + 3]}</span>
    </div>
  );
}

function NpcEditor({ npc, onClose, onDelete }: { npc?: Npc; onClose: () => void; onDelete?: () => void }) {
  const dm = useDm();
  const update = useUpdate();
  const [n, setN] = useState<Npc>(() => npc ?? { id: uid(), name: '', description: '', personality: '', location: '', relation: 'neutral', knownInfo: '', secrets: '', status: 'lebendig', known: !dm, important: false, trust: 0, memories: [] });
  const [face, setFace] = useState(false);
  const set = <K extends keyof Npc>(k: K, v: Npc[K]) => setN((p) => ({ ...p, [k]: v }));
  const save = () => {
    if (!n.name.trim()) return;
    const done = { ...n, name: n.name.trim(), memories: (n.memories ?? []).map((m) => m.trim()).filter(Boolean) };
    update((d) => { const i = d.npcs.findIndex((x) => x.id === n.id); if (i >= 0) d.npcs[i] = done; else d.npcs.push(done); });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={npc ? 'Person bearbeiten' : 'Neue Person'} wide footer={<>{onDelete && <ConfirmButton className="btn-danger mr-auto" confirmText="Wirklich löschen?" onConfirm={() => { onDelete(); onClose(); }}><Trash2 size={15} /> Löschen</ConfirmButton>}<button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!n.name.trim()} onClick={save} data-testid="npc-save">Speichern</button></>}>
      <div className="mb-4 flex items-center gap-3">
        <NpcPortrait n={n} size={84} />
        {!n.image && <button className="btn-secondary" onClick={() => { if (!n.look) set('look', guessLook(n)); setFace(!face); }}>Aussehen</button>}
        <ImagePicker className="btn-secondary" onPick={(img) => set('image', img)}><Camera size={16} /> Bild</ImagePicker>
        {n.image && <button className="btn-ghost text-xs" onClick={() => set('image', undefined)}>Bild entfernen</button>}
      </div>
      {face && n.look && <div className="mb-4 rounded-xl border border-gold-700/25 p-3"><AppearanceEditor value={n.look} onChange={(l) => set('look', l)} /></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className="input" autoFocus value={n.name} onChange={(e) => set('name', e.target.value)} data-testid="npc-name" /></Field>
        <Field label="Aufenthaltsort"><input className="input" value={n.location} onChange={(e) => set('location', e.target.value)} /></Field>
        <Field label="Beziehung zur Gruppe"><select className="input" value={n.relation} onChange={(e) => set('relation', e.target.value as NpcRelation)}>{(Object.keys(NPC_RELATION_LABELS) as NpcRelation[]).map((r) => <option key={r} value={r}>{NPC_RELATION_LABELS[r]}</option>)}</select></Field>
        <Field label="Status"><select className="input" value={n.status} onChange={(e) => set('status', e.target.value as NpcStatus)}>{(Object.keys(NPC_STATUS_LABELS) as NpcStatus[]).map((r) => <option key={r} value={r}>{NPC_STATUS_LABELS[r]}</option>)}</select></Field>
        <Field label={`Vertrauen: ${TRUST[(n.trust ?? 0) + 3]}`}><input type="range" min={-3} max={3} value={n.trust ?? 0} onChange={(e) => set('trust', parseInt(e.target.value))} className="w-full accent-gold-500" aria-label="Vertrauen" /></Field>
        <Field label="Erinnerungen an euch" hint="Eine pro Zeile"><textarea className="input" rows={2} value={(n.memories ?? []).join('\n')} onChange={(e) => set('memories', e.target.value.split('\n'))} /></Field>
        <Field label="Beschreibung" className="sm:col-span-2"><textarea className="input" rows={3} value={n.description} onChange={(e) => set('description', e.target.value)} data-testid="npc-description" /></Field>
        <Field label="Persönlichkeit" className="sm:col-span-2"><textarea className="input" rows={2} value={n.personality} onChange={(e) => set('personality', e.target.value)} /></Field>
        <Field label="Bekannte Informationen" className="sm:col-span-2"><textarea className="input" rows={2} value={n.knownInfo} onChange={(e) => set('knownInfo', e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={n.important} onChange={(e) => set('important', e.target.checked)} /> Wichtige Person</label>
        <div className="sm:col-span-2"><DmOnly label="Geheimnisse – nur Spielleiter">
          <label className="mb-2 flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={n.known} onChange={(e) => set('known', e.target.checked)} data-testid="npc-known" /> Der Gruppe bekannt (in Spieleransicht sichtbar)</label>
          <textarea className="input" rows={3} placeholder="Was die Spieler (noch) nicht wissen…" value={n.secrets} onChange={(e) => set('secrets', e.target.value)} data-testid="npc-secrets" />
        </DmOnly></div>
      </div>
    </Modal>
  );
}
