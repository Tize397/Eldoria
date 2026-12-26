import { useState } from 'react';
import { Plus, Flag, MapPin, User, Gift, Trash2, CheckCircle2, XCircle, CircleDot, HelpCircle, Pencil } from 'lucide-react';
import type { Quest, QuestStatus } from '../../core/types';
import { QUEST_STATUS_LABELS } from '../../core/rules';
import { useCampaign, useDm, useUpdate, useToast } from '../../state/store';
import { uid } from '../../core/id';
import { Badge, ConfirmButton, DmOnly, EmptyState, Field, Modal, PageHeader, Tabs, cn, formatDate } from '../components';

const STATUS_ICON = { unbekannt: HelpCircle, aktiv: CircleDot, abgeschlossen: CheckCircle2, fehlgeschlagen: XCircle };

export function QuestsPage() {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const toast = useToast();
  const [tab, setTab] = useState<QuestStatus | 'alle'>('aktiv');
  const [edit, setEdit] = useState<Quest | 'new' | null>(null);
  // „Unbekannte“ Quests sind noch nicht vergeben → nur in der Spielleiteransicht sichtbar
  const visible = c.quests.filter((q) => dm || q.status !== 'unbekannt');
  const shown = visible.filter((q) => tab === 'alle' || q.status === tab).sort((a, b) => Number(b.isMain) - Number(a.isMain) || b.receivedAt.localeCompare(a.receivedAt));
  const count = (s: QuestStatus) => visible.filter((q) => q.status === s).length;
  const setStatus = (id: string, s: QuestStatus) => {
    update((d) => { const q = d.quests.find((x) => x.id === id); if (q) q.status = s; });
    toast(`Quest ${QUEST_STATUS_LABELS[s].toLowerCase()}.`, s === 'abgeschlossen' ? 'success' : 'info');
  };
  return (
    <div>
      <PageHeader title="Questlog" actions={<button className="btn-primary" onClick={() => setEdit('new')} data-testid="new-quest"><Plus size={18} /> Neue Quest</button>} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'aktiv', label: `Aktiv (${count('aktiv')})` }, { id: 'abgeschlossen', label: `Abgeschlossen (${count('abgeschlossen')})` }, { id: 'fehlgeschlagen', label: `Fehlgeschlagen (${count('fehlgeschlagen')})` },
        ...(dm ? [{ id: 'unbekannt' as const, label: `Unbekannt (${count('unbekannt')})` }] : []), { id: 'alle', label: 'Alle' },
      ]} />
      {shown.length === 0 ? <EmptyState title="Keine Quests" text={tab === 'aktiv' ? 'Gerade gibt es keine aktive Quest.' : undefined} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((q) => {
            const I = STATUS_ICON[q.status];
            return (
              <article key={q.id} className={cn('parchment p-5', q.status !== 'aktiv' && 'opacity-80')} data-testid="quest-card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {q.isMain && <div className="mb-1 flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-blood-600"><Flag size={12} /> Hauptquest</div>}
                    <h3 className="font-display text-lg leading-tight text-parchment-900">{q.title}</h3>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-parchment-900/10 px-2 py-0.5 text-xs font-semibold text-parchment-900"><I size={13} /> {QUEST_STATUS_LABELS[q.status]}</span>
                </div>
                <p className="mt-2 whitespace-pre-line font-serif text-[16px] leading-snug text-parchment-900/90">{q.description}</p>
                <dl className="mt-3 space-y-1 text-sm text-parchment-900/80">
                  {q.giver && <div className="flex gap-1.5"><User size={15} className="mt-0.5 shrink-0" /> <span>Auftraggeber: {q.giver}</span></div>}
                  {q.locationName && <div className="flex gap-1.5"><MapPin size={15} className="mt-0.5 shrink-0" /> <span>{q.locationName}</span></div>}
                  {q.reward && <div className="flex gap-1.5"><Gift size={15} className="mt-0.5 shrink-0" /> <span>Belohnung: {q.reward}</span></div>}
                </dl>
                {q.hints && <p className="mt-2 rounded-lg bg-parchment-900/10 px-3 py-2 font-serif text-[15px] italic text-parchment-900/90">Hinweise: {q.hints}</p>}
                {dm && q.dmNotes && <p className="mt-2 rounded-lg bg-arcane-500/20 px-3 py-2 text-sm text-ink-900"><b>SL:</b> {q.dmNotes}</p>}
                <div className="mt-2 text-xs text-parchment-700">Erhalten am {formatDate(q.receivedAt)}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {q.status !== 'abgeschlossen' && <button className="btn !min-h-[38px] border border-moss-500/60 bg-moss-500/20 text-parchment-900" onClick={() => setStatus(q.id, 'abgeschlossen')} data-testid="quest-complete"><CheckCircle2 size={15} /> Abschließen</button>}
                  {q.status !== 'aktiv' && <button className="btn !min-h-[38px] border border-parchment-700/40 text-parchment-900" onClick={() => setStatus(q.id, 'aktiv')}><CircleDot size={15} /> {q.status === 'unbekannt' ? 'Vergeben' : 'Wieder aktiv'}</button>}
                  {q.status === 'aktiv' && <button className="btn !min-h-[38px] border border-blood-500/50 text-blood-600" onClick={() => setStatus(q.id, 'fehlgeschlagen')}><XCircle size={15} /> Gescheitert</button>}
                  <button className="btn !min-h-[38px] ml-auto text-parchment-900" onClick={() => setEdit(q)} aria-label={`${q.title} bearbeiten`}><Pencil size={15} /></button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {edit && <QuestEditor quest={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} onDelete={edit !== 'new' ? () => update((d) => { d.quests = d.quests.filter((x) => x.id !== edit.id); }) : undefined} />}
    </div>
  );
}

function QuestEditor({ quest, onClose, onDelete }: { quest?: Quest; onClose: () => void; onDelete?: () => void }) {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const [q, setQ] = useState<Quest>(() => quest ?? { id: uid(), title: '', description: '', giver: '', status: 'aktiv', reward: '', locationName: '', hints: '', receivedAt: new Date().toISOString(), isMain: false, dmNotes: '' });
  const set = <K extends keyof Quest>(k: K, v: Quest[K]) => setQ((p) => ({ ...p, [k]: v }));
  const locations = c.maps.flatMap((m) => m.markers.filter((mk) => dm || mk.discovered || mk.id === q.locationId).map((mk) => ({ id: mk.id, name: mk.name, map: m.name })));
  const save = () => {
    if (!q.title.trim()) return;
    update((d) => {
      if (q.isMain) d.quests.forEach((x) => { if (x.id !== q.id) x.isMain = false; });
      const i = d.quests.findIndex((x) => x.id === q.id);
      if (i >= 0) d.quests[i] = q;
      else d.quests.push(q);
    });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={quest ? 'Quest bearbeiten' : 'Neue Quest'} wide footer={<>{onDelete && <ConfirmButton className="btn-danger mr-auto" confirmText="Wirklich löschen?" onConfirm={() => { onDelete(); onClose(); }}><Trash2 size={15} /> Löschen</ConfirmButton>}<button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!q.title.trim()} onClick={save} data-testid="quest-save">Speichern</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Titel" className="sm:col-span-2"><input className="input" autoFocus value={q.title} onChange={(e) => set('title', e.target.value)} data-testid="quest-title" /></Field>
        <Field label="Beschreibung" className="sm:col-span-2"><textarea className="input" rows={4} value={q.description} onChange={(e) => set('description', e.target.value)} data-testid="quest-description" /></Field>
        <Field label="Questgeber"><input className="input" value={q.giver} onChange={(e) => set('giver', e.target.value)} list="npc-names" /></Field>
        <datalist id="npc-names">{c.npcs.map((n) => <option key={n.id} value={n.name} />)}</datalist>
        <Field label="Status">
          <select className="input" value={q.status} onChange={(e) => set('status', e.target.value as QuestStatus)}>
            {(Object.keys(QUEST_STATUS_LABELS) as QuestStatus[]).map((s) => <option key={s} value={s}>{QUEST_STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
        <Field label="Belohnung"><input className="input" value={q.reward} onChange={(e) => set('reward', e.target.value)} /></Field>
        <Field label="Zugehöriger Ort">
          <select className="input" value={q.locationId ?? ''} onChange={(e) => { const l = locations.find((x) => x.id === e.target.value); setQ((p) => ({ ...p, locationId: l?.id, locationName: l?.name ?? '' })); }}>
            <option value="">– kein Ort –</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.map})</option>)}
          </select>
        </Field>
        <Field label="Datum des Erhalts"><input className="input" type="date" value={q.receivedAt.slice(0, 10)} onChange={(e) => e.target.value && set('receivedAt', new Date(e.target.value).toISOString())} /></Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={q.isMain} onChange={(e) => set('isMain', e.target.checked)} /> Hauptquest</label>
        <Field label="Hinweise" className="sm:col-span-2"><textarea className="input" rows={2} value={q.hints} onChange={(e) => set('hints', e.target.value)} /></Field>
        <div className="sm:col-span-2"><DmOnly><textarea className="input" rows={2} placeholder="Geheime Notizen zur Quest" value={q.dmNotes} onChange={(e) => set('dmNotes', e.target.value)} /></DmOnly></div>
      </div>
      {!quest && <p className="mt-3 text-xs text-parchment-200/50"><Badge tone="gray">Tipp</Badge> Status „Unbekannt“ = Quest ist vorbereitet, aber noch nicht vergeben (nur in der Spielleiteransicht sichtbar).</p>}
    </Modal>
  );
}
