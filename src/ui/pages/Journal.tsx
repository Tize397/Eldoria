import { useState } from 'react';
import { Plus, Pencil, Trash2, Star, Search } from 'lucide-react';
import type { JournalEntry } from '../../core/types';
import { useCampaign, useUpdate } from '../../state/store';
import { uid } from '../../core/id';
import { ConfirmButton, EmptyState, Field, Modal, PageHeader, cn, formatDate } from '../components';

export function JournalPage() {
  const c = useCampaign();
  const update = useUpdate();
  const [edit, setEdit] = useState<JournalEntry | 'new' | null>(null);
  const [q, setQ] = useState('');
  const [onlyImportant, setOnlyImportant] = useState(false);
  const [newest, setNewest] = useState(true);
  const entries = [...c.journal]
    .filter((j) => (!onlyImportant || j.important) && (!q || `${j.title} ${j.text} ${j.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (newest ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  return (
    <div>
      <PageHeader title="Abenteuertagebuch" subtitle="Wichtige Ereignisse und Entscheidungen – chronologisch." actions={<button className="btn-primary" onClick={() => setEdit('new')} data-testid="new-journal"><Plus size={18} /> Eintrag</button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[180px] flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-200/40" /><input className="input !pl-9" placeholder="Tagebuch durchsuchen…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tagebuch durchsuchen" /></div>
        <button className={cn('btn-secondary', onlyImportant && '!border-gold-400 text-gold-300')} onClick={() => setOnlyImportant(!onlyImportant)}><Star size={15} /> Wichtig</button>
        <button className="btn-secondary" onClick={() => setNewest(!newest)}>{newest ? 'Neueste zuerst' : 'Älteste zuerst'}</button>
      </div>
      {entries.length === 0 ? <EmptyState title="Keine Einträge" /> : (
        <ol className="relative space-y-4 border-l-2 border-gold-700/30 pl-5 md:pl-7">
          {entries.map((j) => (
            <li key={j.id} className="relative" data-testid="journal-entry">
              <span className={cn('absolute -left-[29px] top-5 h-3.5 w-3.5 rounded-full border-2 md:-left-[37px]', j.important ? 'border-gold-300 bg-gold-500' : 'border-gold-600 bg-ink-900')} />
              <article className="parchment p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-parchment-700">{j.ingameDate && <b>{j.ingameDate} · </b>}{formatDate(j.date, true)}</div>
                    <h3 className="font-display text-lg text-parchment-900">{j.important && <Star size={15} className="mr-1 inline text-blood-600" />}{j.title}</h3>
                  </div>
                  <button className="btn !min-h-[36px] !px-2 text-parchment-900" onClick={() => setEdit(j)} aria-label={`${j.title} bearbeiten`}><Pencil size={15} /></button>
                </div>
                <p className="mt-2 whitespace-pre-line font-serif text-[16px] leading-relaxed text-parchment-900/90">{j.text}</p>
                {j.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{j.tags.map((t) => <span key={t} className="rounded-full bg-parchment-900/10 px-2 py-0.5 text-xs text-parchment-900">{t}</span>)}</div>}
              </article>
            </li>
          ))}
        </ol>
      )}
      {edit && <JournalEditor entry={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} onDelete={edit !== 'new' ? () => update((d) => { d.journal = d.journal.filter((x) => x.id !== edit.id); }) : undefined} />}
    </div>
  );
}

function JournalEditor({ entry, onClose, onDelete }: { entry?: JournalEntry; onClose: () => void; onDelete?: () => void }) {
  const c = useCampaign();
  const update = useUpdate();
  const [j, setJ] = useState<JournalEntry>(() => entry ?? { id: uid(), date: new Date().toISOString(), ingameDate: c.ingameDate, title: '', text: '', important: false, tags: [] });
  const [tags, setTags] = useState(j.tags.join(', '));
  const save = () => {
    if (!j.title.trim()) return;
    const final = { ...j, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) };
    update((d) => {
      const i = d.journal.findIndex((x) => x.id === final.id);
      if (i >= 0) d.journal[i] = final;
      else d.journal.push(final);
    });
    onClose();
  };
  const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  return (
    <Modal open onClose={onClose} title={entry ? 'Eintrag bearbeiten' : 'Neuer Tagebucheintrag'} wide footer={<>{onDelete && <ConfirmButton className="btn-danger mr-auto" confirmText="Wirklich löschen?" onConfirm={() => { onDelete(); onClose(); }}><Trash2 size={15} /> Löschen</ConfirmButton>}<button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!j.title.trim()} onClick={save} data-testid="journal-save">Speichern</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Titel" className="sm:col-span-2"><input className="input" autoFocus value={j.title} onChange={(e) => setJ({ ...j, title: e.target.value })} data-testid="journal-title" /></Field>
        <Field label="Datum im Spiel"><input className="input" value={j.ingameDate} onChange={(e) => setJ({ ...j, ingameDate: e.target.value })} /></Field>
        <Field label="Reales Datum (für Sortierung)"><input className="input" type="datetime-local" value={local(j.date)} onChange={(e) => e.target.value && setJ({ ...j, date: new Date(e.target.value).toISOString() })} /></Field>
        <Field label="Was ist passiert?" className="sm:col-span-2"><textarea className="input font-serif text-[16px]" rows={7} value={j.text} onChange={(e) => setJ({ ...j, text: e.target.value })} data-testid="journal-text" /></Field>
        <Field label="Schlagwörter (mit Komma getrennt)"><input className="input" value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={j.important} onChange={(e) => setJ({ ...j, important: e.target.checked })} /> Wichtiges Ereignis</label>
      </div>
    </Modal>
  );
}
