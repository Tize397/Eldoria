// Fundstücke: Briefe, Aushänge, Inschriften und Chroniken, die man wirklich ansehen kann.
import { useState } from 'react';
import { Copy, EyeOff, Plus, ScrollText, Trash2 } from 'lucide-react';
import type { Handout, HandoutKind, SealKind } from '../../core/types';
import { useCampaign, useDm, useToast, useUpdate } from '../../state/store';
import { breakSeal, giveHandout } from '../../state/world';
import { formatDate } from '../../core/time';
import { uid } from '../../core/id';
import { Badge, ConfirmButton, EmptyState, Field, Modal, PageHeader, cn, copyText } from '../components';
import { sfx } from '../sound';

const KINDS: Record<HandoutKind, string> = { brief: 'Brief', aushang: 'Aushang', chronik: 'Chronik', inschrift: 'Inschrift', karte: 'Karte', notiz: 'Notiz' };
const SEAL_COL: Record<SealKind, string> = { schlange: '#3f5a34', flamme: '#a8321f', krone: '#7d5a24' };

/** Wachssiegel mit Wappen. */
export function Seal({ kind, size = 84, broken }: { kind: SealKind; size?: number; broken?: boolean }) {
  const col = SEAL_COL[kind];
  const mark = {
    schlange: <path d="M42 66c14 0 18-8 10-14s-22-6-20-16 16-10 22-4M54 32l6-1-3 5z" fill="none" stroke="#00000066" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />,
    flamme: <path d="M46 26c10 12 16 18 12 30-3 9-20 9-24 0-3-8 2-13 6-18 1 5 3 7 5 8 3-6 3-12 1-20z" fill="#00000050" />,
    krone: <path d="M28 58h36l4-24-12 10-10-14-10 14-12-10z" fill="#00000050" />,
  }[kind];
  return (
    <svg width={size} height={size} viewBox="0 0 92 92" role="img" aria-label={`Siegel: ${kind}`}>
      <defs><radialGradient id={`wax-${kind}`} cx=".35" cy=".3"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset=".45" stopColor={col} /><stop offset="1" stopColor="#1a0d08" stopOpacity=".65" /></radialGradient></defs>
      <g style={{ filter: 'drop-shadow(0 3px 3px rgba(0,0,0,.45))' }}>
        <path d="M46 6c9-3 15 4 22 6s15 5 15 14 5 13 3 21-6 12-8 19-9 13-17 14-13 7-21 4-14-1-20-8-14-10-15-19 1-14 0-22 3-16 12-20S36 9 46 6z" fill={col} /><path d="M46 6c9-3 15 4 22 6s15 5 15 14 5 13 3 21-6 12-8 19-9 13-17 14-13 7-21 4-14-1-20-8-14-10-15-19 1-14 0-22 3-16 12-20S36 9 46 6z" fill={`url(#wax-${kind})`} opacity=".8" />
        <circle cx={46} cy={46} r={27} fill="none" stroke="#00000040" strokeWidth={3} /><circle cx={46} cy={45} r={27} fill="none" stroke="#ffffff30" strokeWidth={1} />
        {mark}
        {broken && <path d="M50 4l-6 18 8 12-10 14 7 12-6 28" fill="none" stroke="#1a0d08" strokeWidth={4} strokeLinejoin="round" />}
      </g>
    </svg>
  );
}

export function HandoutSheet({ h }: { h: Handout }) {
  if (h.kind === 'inschrift') return (
    <div className="rounded-2xl border border-black/50 px-6 py-8 text-center" style={{ background: 'linear-gradient(160deg,#8d887d,#5f5b53 55%,#46433d)', boxShadow: 'inset 0 0 50px rgba(0,0,0,.55)' }} data-testid="handout-text">
      <p className="whitespace-pre-line font-display text-[17px] leading-loose tracking-wider" style={{ color: '#2a2722', textShadow: '0 1px 0 rgba(255,255,255,.35)' }}>{h.text}</p>
    </div>
  );
  const hand = h.kind === 'brief' || h.kind === 'notiz';
  return (
    <div className="parchment relative px-6 py-7 sm:px-9" style={{ clipPath: 'polygon(0 1%,3% 0,18% .8%,41% 0,63% .9%,88% 0,100% 1.2%,99.2% 22%,100% 48%,99% 76%,100% 99%,82% 100%,57% 99.2%,31% 100%,9% 99.1%,0 100%,.9% 71%,0 44%,.8% 19%)' }} data-testid="handout-text">
      {h.kind === 'aushang' ? <p className="whitespace-pre-line text-center font-serif text-[19px] leading-relaxed first-line:font-display first-line:text-2xl first-line:font-bold">{h.text}</p>
        : h.kind === 'chronik' ? <p className="whitespace-pre-line font-serif text-[18px] leading-relaxed first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-5xl first-letter:leading-[.85] first-letter:text-blood-600">{h.text}</p>
        : <p className={cn('whitespace-pre-line leading-snug', hand ? 'text-[25px]' : 'font-serif text-lg')} style={hand ? { fontFamily: 'Caveat, cursive' } : undefined}>{h.text}</p>}
      {h.seal && <div className="mt-4 flex justify-end"><Seal kind={h.seal} broken size={68} /></div>}
    </div>
  );
}

export function HandoutsPage() {
  const c = useCampaign();
  const dm = useDm();
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const list = c.handouts.filter((h) => dm || h.found);
  const cur = c.handouts.find((h) => h.id === open);
  return (
    <div>
      <PageHeader title="Fundstücke" subtitle="Briefe, Aushänge und Inschriften, die ihr unterwegs findet." actions={<button className="btn-primary" onClick={() => setEdit(true)}><Plus size={17} /> Neues Fundstück</button>} />
      {list.length === 0 ? <EmptyState icon={<ScrollText size={32} />} title="Noch nichts gefunden" text="Der Dungeon Master gibt euch Fundstücke über das Änderungsprotokoll." /> : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {list.map((h) => (
            <button key={h.id} className={cn('parchment relative flex min-h-[168px] flex-col items-center justify-between p-3 text-center transition hover:-translate-y-0.5', !h.found && 'opacity-60')} onClick={() => { setOpen(h.id); sfx('papier'); }} data-testid="handout-card" data-title={h.title}>
              <span className="text-[10px] font-semibold uppercase tracking-widest text-parchment-700">{KINDS[h.kind]}</span>
              {h.sealed && h.seal ? <Seal kind={h.seal} size={58} /> : <ScrollText size={34} className="text-parchment-700" />}
              <span className="font-display text-sm leading-tight text-parchment-900">{h.title}</span>
              {!h.found && <span className="mt-1"><Badge tone="blue"><EyeOff size={11} /> nicht gefunden</Badge></span>}
            </button>
          ))}
        </div>
      )}
      {cur && <Viewer h={cur} onClose={() => setOpen(null)} />}
      {edit && <Editor onClose={() => setEdit(false)} />}
    </div>
  );
}

function Viewer({ h, onClose }: { h: Handout; onClose: () => void }) {
  const dm = useDm();
  const toast = useToast();
  const update = useUpdate();
  const [ask, setAsk] = useState(false);
  const locked = !!h.sealed && !dm;
  return (
    <Modal open onClose={onClose} title={h.title} wide footer={<>
      {dm && <ConfirmButton className="btn-danger mr-auto" confirmText="Löschen?" onConfirm={() => { update((d) => { d.handouts = d.handouts.filter((x) => x.id !== h.id); }); onClose(); }}><Trash2 size={15} /></ConfirmButton>}
      {dm && <button className="btn-secondary" onClick={() => giveHandout(h.id, !h.found)} data-testid="handout-give">{h.found ? 'Wieder verbergen' : 'Den Spielern geben'}</button>}
      {!locked && <button className="btn-ghost" onClick={async () => toast((await copyText(h.text)) ? 'Text kopiert.' : 'Kopieren nicht möglich.', 'info')}><Copy size={15} /> Text</button>}
      <button className="btn-primary" onClick={onClose}>Schließen</button></>}>
      <p className="mb-3 text-xs text-parchment-200/55">{KINDS[h.kind]}{h.from ? ` von ${h.from}` : ''}{h.foundOn ? ` · erhalten am ${h.foundOn}` : ''}</p>
      {locked ? (
        <div className="parchment flex flex-col items-center gap-4 px-6 py-10 text-center" data-testid="handout-sealed">
          <Seal kind={h.seal ?? 'krone'} size={120} />
          <p className="font-serif text-lg text-parchment-900">Das Siegel ist unversehrt. Wer es bricht, kann es nicht wieder heil machen.</p>
          {ask ? <div className="flex gap-2"><button className="btn border border-parchment-700/40 bg-transparent px-3 text-sm text-parchment-900" onClick={() => setAsk(false)}>Lieber nicht</button><button className="btn bg-blood-600 px-3 text-sm text-parchment-50" onClick={() => { breakSeal(h.id); sfx('siegel'); }} data-testid="handout-break">Siegel brechen</button></div>
            : <button className="btn border border-parchment-700/40 bg-parchment-900/10 px-3 text-sm text-parchment-900" onClick={() => setAsk(true)} data-testid="handout-open">Öffnen …</button>}
        </div>
      ) : <HandoutSheet h={h} />}
      {dm && h.dmNotes && <div className="dm-box mt-3">{h.dmNotes}</div>}
    </Modal>
  );
}

function Editor({ onClose }: { onClose: () => void }) {
  const c = useCampaign();
  const update = useUpdate();
  const [t, setT] = useState({ title: '', from: '', text: '', kind: 'notiz' as HandoutKind, seal: '' as SealKind | '' });
  const save = () => { update((d) => { d.handouts.push({ id: uid(), title: t.title.trim(), from: t.from, text: t.text, kind: t.kind, seal: t.seal || undefined, sealed: !!t.seal, found: true, foundOn: formatDate(c.time), dmNotes: '' }); }); onClose(); };
  return (
    <Modal open onClose={onClose} title="Neues Fundstück" wide footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!t.title.trim() || !t.text.trim()} onClick={save}>Speichern</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Titel"><input className="input" autoFocus value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} /></Field>
        <Field label="Von"><input className="input" value={t.from} onChange={(e) => setT({ ...t, from: e.target.value })} /></Field>
        <Field label="Art"><select className="input" value={t.kind} onChange={(e) => setT({ ...t, kind: e.target.value as HandoutKind })}>{(Object.keys(KINDS) as HandoutKind[]).map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}</select></Field>
        <Field label="Siegel"><select className="input" value={t.seal} onChange={(e) => setT({ ...t, seal: e.target.value as SealKind | '' })}><option value="">kein Siegel</option><option value="schlange">Schlange</option><option value="flamme">Flamme</option><option value="krone">Krone</option></select></Field>
        <Field label="Text" className="sm:col-span-2"><textarea className="input" rows={8} value={t.text} onChange={(e) => setT({ ...t, text: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
