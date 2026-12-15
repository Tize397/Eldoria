import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, Upload, Save, RotateCcw, Trash2, FileJson, CheckCircle2, XCircle, ShieldCheck, ShieldAlert, ClipboardPaste, FileText, AlertTriangle } from 'lucide-react';
import { useCampaign, useStore, useToast, storage } from '../../state/store';
import { buildDmSummary } from '../../core/summary';
import { applyChanges, evaluateChanges, parseChangeFile, type EvaluatedChange, type ParsedChangeFile } from '../../core/changes';
import { buildSaveFile, parseSaveFile } from '../../core/saveFile';
import { createSeedCampaign } from '../../core/seed';
import { APP_VERSION, SCHEMA_VERSION, type Campaign } from '../../core/types';
import type { SnapshotMeta } from '../../data/storage';
import { Badge, Card, ConfirmButton, Modal, PageHeader, copyText, downloadText, formatDate, cn } from '../components';

function fileSafe(s: string) {
  return s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'kampagne';
}

function readFile(accept: string): Promise<string | null> {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return resolve(null);
      f.text().then(resolve, () => resolve(null));
    };
    inp.click();
  });
}

export function SavePage() {
  return (
    <div>
      <PageHeader title="Spielstand & Claude" subtitle="Abgleich mit dem Dungeon Master, Speicherpunkte, Export und Import." />
      <div className="grid gap-5 xl:grid-cols-2">
        <DmSummaryCard />
        <DmChangesCard />
        <SnapshotsCard />
        <ExportImportCard />
      </div>
    </div>
  );
}

function DmSummaryCard() {
  const c = useCampaign();
  const dm = useStore((s) => s.dmMode);
  const toast = useToast();
  const [secrets, setSecrets] = useState(false);
  const [help, setHelp] = useState(true);
  const [count, setCount] = useState(5);
  const [show, setShow] = useState(false);
  const text = useMemo(() => buildDmSummary(c, { includeDmSecrets: secrets && dm, includeProtocolHelp: help, journalCount: count }), [c, secrets, help, count, dm]);
  return (
    <Card title={<span className="flex items-center gap-2"><Copy size={15} /> Spielstand für Dungeon Master kopieren</span>} className="xl:col-span-1">
      <p className="text-sm text-parchment-200/75">Erzeugt eine kompakte Zusammenfassung aller Spielwerte. Kopieren und zu Beginn der Sitzung (oder bei Bedarf) in die Claude-App einfügen.</p>
      <div className="mt-3 space-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={help} onChange={(e) => setHelp(e.target.checked)} /> Anleitung für das Änderungsprotokoll anhängen</label>
        <label className="flex items-center gap-2"><span>Letzte Tagebucheinträge:</span><select className="input !min-h-[36px] !w-20" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[3, 5, 10, 20].map((n) => <option key={n}>{n}</option>)}</select></label>
        {dm ? (
          <label className="flex items-start gap-2 rounded-xl border border-arcane-500/40 bg-arcane-500/10 p-2.5 text-arcane-400"><input type="checkbox" className="mt-0.5 h-5 w-5" checked={secrets} onChange={(e) => setSecrets(e.target.checked)} data-testid="summary-secrets" /> <span><b>Spielleiter-Briefing</b> einschließen: Plot, unentdeckte Orte, NPC-Geheimnisse. Ideal für die erste Sitzung, damit Claude die Welt kennt – Text dann nicht selbst lesen.</span></label>
        ) : <p className="text-xs text-parchment-200/50">Das Spielleiter-Briefing (mit Geheimnissen) ist nur in der Spielleiteransicht verfügbar.</p>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" data-testid="copy-summary" onClick={async () => { const ok = await copyText(text); toast(ok ? 'Kopiert – jetzt in Claude einfügen.' : 'Kopieren fehlgeschlagen – bitte manuell markieren.', ok ? 'success' : 'error'); if (!ok) setShow(true); }}><Copy size={16} /> Kopieren</button>
        <button className="btn-secondary" onClick={() => setShow(!show)}><FileText size={16} /> {show ? 'Vorschau ausblenden' : 'Vorschau'}</button>
        <button className="btn-ghost" onClick={() => downloadText(`eldoria-zusammenfassung-${new Date().toISOString().slice(0, 10)}.txt`, text, 'text/plain')}><Download size={16} /> Als Textdatei</button>
      </div>
      {show && <textarea readOnly className="input mt-3 font-mono text-xs" rows={16} value={text} data-testid="summary-text" onFocus={(e) => e.target.select()} />}
    </Card>
  );
}

function DmChangesCard() {
  const c = useCampaign();
  const replace = useStore((s) => s.replaceCampaign);
  const toast = useToast();
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState<ParsedChangeFile | null>(null);
  const [evals, setEvals] = useState<EvaluatedChange[]>([]);
  const [chosen, setChosen] = useState<Set<number>>(new Set());

  const check = (text: string) => {
    const p = parseChangeFile(text);
    setParsed(p);
    if (!p.ok) { setEvals([]); return; }
    const ev = evaluateChanges(c, p);
    setEvals(ev);
    setChosen(new Set(ev.filter((e) => e.ok).map((e) => e.index)));
  };
  const apply = async () => {
    const list = evals.filter((e) => e.ok && chosen.has(e.index)).map((e) => e.change!);
    if (!list.length) return;
    const res = applyChanges(c, list);
    await replace(res.campaign, 'Änderungen vom Dungeon Master');
    toast(`${res.applied.length} Änderung(en) übernommen${res.failed.length ? `, ${res.failed.length} abgelehnt` : ''}.`, res.failed.length ? 'warn' : 'success');
    setRaw(''); setParsed(null); setEvals([]);
  };
  const okCount = evals.filter((e) => e.ok).length;
  return (
    <Card title={<span className="flex items-center gap-2"><ClipboardPaste size={15} /> Änderungen vom Dungeon Master übernehmen</span>}>
      <p className="text-sm text-parchment-200/75">Bittet Claude am Ende einer Szene: <i>„Fasse die Änderungen im Eldoria-Format zusammen.“</i> Den JSON-Block hier einfügen. Vor dem Übernehmen seht ihr jede Änderung – unplausible werden abgelehnt.</p>
      <textarea className="input mt-3 font-mono text-xs" rows={6} placeholder='{"format": "eldoria-changes", "version": 1, "changes": [ … ]}' value={raw} onChange={(e) => { setRaw(e.target.value); setParsed(null); setEvals([]); }} aria-label="Änderungsprotokoll" data-testid="changes-input" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={!raw.trim()} onClick={() => check(raw)} data-testid="changes-check">Prüfen</button>
        <button className="btn-secondary" onClick={async () => { try { const t = await navigator.clipboard.readText(); setRaw(t); check(t); } catch { toast('Zugriff auf die Zwischenablage nicht erlaubt – bitte manuell einfügen.', 'warn'); } }}><ClipboardPaste size={16} /> Aus Zwischenablage</button>
        <button className="btn-ghost" onClick={async () => { const t = await readFile('.json,application/json,text/plain'); if (t) { setRaw(t); check(t); } }}><Upload size={16} /> Datei</button>
      </div>
      {parsed && !parsed.ok && <p className="mt-3 flex items-start gap-2 rounded-xl border border-blood-500/50 bg-blood-600/15 p-3 text-sm text-blood-400" data-testid="changes-error"><XCircle size={16} className="mt-0.5 shrink-0" /> {parsed.error}</p>}
      {evals.length > 0 && (
        <div className="mt-4" data-testid="changes-preview">
          {parsed?.note && <p className="mb-2 font-serif italic text-parchment-200/80">„{parsed.note}“</p>}
          <div className="mb-2 flex gap-2 text-xs"><Badge tone="green">{okCount} gültig</Badge>{evals.length - okCount > 0 && <Badge tone="red">{evals.length - okCount} abgelehnt</Badge>}</div>
          <ul className="max-h-80 space-y-1.5 overflow-y-auto">
            {evals.map((e) => (
              <li key={e.index} className={cn('flex items-start gap-2 rounded-xl border px-3 py-2 text-sm', e.ok ? 'border-moss-500/30 bg-moss-500/5' : 'border-blood-500/40 bg-blood-600/10')} data-testid={e.ok ? 'change-ok' : 'change-rejected'}>
                {e.ok ? <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-gold-500" checked={chosen.has(e.index)} onChange={(ev) => { const s = new Set(chosen); if (ev.target.checked) s.add(e.index); else s.delete(e.index); setChosen(s); }} aria-label={`Änderung übernehmen: ${e.summary}`} /> : <XCircle size={18} className="mt-0.5 shrink-0 text-blood-400" />}
                <div className="min-w-0">
                  <div className={e.ok ? 'text-parchment-100' : 'break-all text-parchment-200/60'}>{e.summary}</div>
                  {e.reason && <div className="text-xs text-blood-400">Abgelehnt: {e.reason}</div>}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button className="btn-ghost" onClick={() => { setEvals([]); setParsed(null); }}>Verwerfen</button>
            <button className="btn-primary flex-1" disabled={chosen.size === 0} onClick={apply} data-testid="changes-apply"><CheckCircle2 size={16} /> {chosen.size} Änderung(en) übernehmen</button>
          </div>
          <p className="mt-2 text-xs text-parchment-200/50">Vor dem Übernehmen wird automatisch ein Speicherpunkt angelegt.</p>
        </div>
      )}
    </Card>
  );
}

function SnapshotsCard() {
  const c = useCampaign();
  const createSnapshot = useStore((s) => s.createSnapshot);
  const replace = useStore((s) => s.replaceCampaign);
  const toast = useToast();
  const [list, setList] = useState<SnapshotMeta[]>([]);
  const [name, setName] = useState('');
  const [showAuto, setShowAuto] = useState(false);
  const reload = () => storage.listSnapshots().then(setList);
  useEffect(() => { reload(); }, [c.revision]);
  const shown = list.filter((s) => showAuto || !s.auto);
  return (
    <Card title={<span className="flex items-center gap-2"><Save size={15} /> Speicherpunkte</span>}>
      <p className="text-sm text-parchment-200/75">Jede Änderung wird sofort gespeichert. Zusätzlich legt Eldoria automatisch Sicherungen an (Sitzungsbeginn, alle 10 Minuten bei Änderungen, vor Importen). Manuelle Speicherpunkte bleiben dauerhaft.</p>
      <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await createSnapshot(name.trim() || `Speicherpunkt ${formatDate(new Date().toISOString(), true)}`); setName(''); reload(); toast('Speicherpunkt angelegt.', 'success'); }}>
        <input className="input" placeholder="Name, z. B. „Vor dem Drachenkampf“" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name des Speicherpunkts" data-testid="snapshot-name" />
        <button className="btn-primary whitespace-nowrap" data-testid="snapshot-create"><Save size={16} /> Anlegen</button>
      </form>
      <label className="mt-3 flex items-center gap-2 text-sm text-parchment-200/70"><input type="checkbox" className="h-4 w-4 accent-gold-500" checked={showAuto} onChange={(e) => setShowAuto(e.target.checked)} /> Automatische Sicherungen anzeigen ({list.filter((s) => s.auto).length})</label>
      <ul className="mt-3 max-h-96 space-y-1.5 overflow-y-auto" data-testid="snapshot-list">
        {shown.length === 0 && <li className="text-sm text-parchment-200/50">Noch keine manuellen Speicherpunkte.</li>}
        {shown.map((s) => (
          <li key={s.id} className="flex items-center gap-2 rounded-xl border border-gold-700/20 bg-ink-950/40 px-3 py-2" data-testid="snapshot-row">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{s.name} {s.auto && <Badge tone="gray">auto</Badge>}</div>
              <div className="text-xs text-parchment-200/50">{formatDate(s.createdAt, true)} · Revision {s.revision} · Schema v{s.schemaVersion}</div>
            </div>
            <ConfirmButton className="btn-secondary !min-h-[36px] !px-2.5 text-xs" confirmText="Wiederherstellen?" title="Diesen Stand wiederherstellen" onConfirm={async () => { const snap = await storage.getSnapshot(s.id); if (snap) { await replace(snap.data as Campaign, `Wiederherstellung „${s.name}“`); toast(`„${s.name}“ wiederhergestellt.`, 'success'); reload(); } }}><RotateCcw size={14} /></ConfirmButton>
            <button className="btn-ghost !min-h-[36px] !px-2" title="Als Datei exportieren" aria-label={`${s.name} exportieren`} onClick={async () => { const snap = await storage.getSnapshot(s.id); if (snap) downloadText(`eldoria-${fileSafe(s.name)}-rev${s.revision}.json`, JSON.stringify(buildSaveFile(snap.data), null, 2)); }}><Download size={14} /></button>
            <ConfirmButton className="btn-ghost !min-h-[36px] !px-2 text-xs text-parchment-200/50" confirmText="Löschen?" title="Speicherpunkt löschen" onConfirm={async () => { await storage.deleteSnapshot(s.id); reload(); }}><Trash2 size={14} /></ConfirmButton>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ExportImportCard() {
  const c = useCampaign();
  const replace = useStore((s) => s.replaceCampaign);
  const persistent = useStore((s) => s.persistent);
  const lastSavedAt = useStore((s) => s.lastSavedAt);
  const toast = useToast();
  const [pending, setPending] = useState<{ campaign: Campaign; meta: { schemaVersion: number; appVersion: string; exportedAt?: string; revision: number } } | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const exportNow = () => {
    const json = JSON.stringify(buildSaveFile(c), null, 2);
    downloadText(`eldoria-${fileSafe(c.name)}-rev${c.revision}-${new Date().toISOString().slice(0, 10)}.json`, json);
    toast('Spielstand exportiert.', 'success');
  };
  const onFile = async (f: File) => {
    setError('');
    const res = parseSaveFile(await f.text());
    if (!res.ok) setError(res.error);
    else setPending({ campaign: res.campaign, meta: res.meta });
  };
  return (
    <Card title={<span className="flex items-center gap-2"><FileJson size={15} /> Export, Import & Speicher</span>}>
      <div className="space-y-4">
        <div>
          <p className="text-sm text-parchment-200/75">Der Export enthält die komplette Kampagne: Charaktere, Inventar, Karten mit allen Markierungen, Quests, NPCs, Tagebuch, Kampf und Würfelhistorie. Regelmäßig als Backup sichern!</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={exportNow} data-testid="export"><Download size={16} /> Spielstand exportieren</button>
            <button className="btn-secondary" onClick={() => fileRef.current?.click()} data-testid="import"><Upload size={16} /> Spielstand importieren</button>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" data-testid="import-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
          </div>
          {error && <p className="mt-3 flex items-start gap-2 rounded-xl border border-blood-500/50 bg-blood-600/15 p-3 text-sm text-blood-400" data-testid="import-error"><XCircle size={16} className="mt-0.5 shrink-0" /> {error}</p>}
        </div>
        <div className="rounded-xl border border-gold-700/20 bg-ink-950/40 p-3 text-sm">
          <div className="flex items-center gap-2">{persistent ? <ShieldCheck size={16} className="text-moss-400" /> : <ShieldAlert size={16} className="text-gold-400" />} {persistent ? 'Dauerhafter Speicher aktiv – der Browser löscht die Daten nicht automatisch.' : 'Der Browser hat dauerhaften Speicher (noch) nicht bestätigt. Installiert Eldoria als App und exportiert regelmäßig.'}</div>
          <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-parchment-200/60">
            <span>Revision: <b className="text-parchment-100">{c.revision}</b></span>
            <span>Zuletzt gespeichert: {lastSavedAt ? formatDate(lastSavedAt, true) : '–'}</span>
            <span>App-Version: {APP_VERSION}</span>
            <span>Datenschema: v{SCHEMA_VERSION}</span>
          </div>
        </div>
        <div className="border-t border-gold-700/20 pt-4">
          <div className="label flex items-center gap-1 text-blood-400"><AlertTriangle size={12} /> Neubeginn</div>
          <ConfirmButton className="btn-danger" confirmText="Wirklich? (vorher wird gesichert)" onConfirm={async () => { await replace({ ...createSeedCampaign(), revision: c.revision }, 'Neue Kampagne'); toast('Neue Kampagne mit Startwelt angelegt. Der alte Stand liegt unter Speicherpunkte → automatische Sicherungen.', 'success'); }}>Neue Kampagne beginnen</ConfirmButton>
        </div>
      </div>
      {pending && (
        <Modal open onClose={() => setPending(null)} title="Spielstand importieren?" footer={<><button className="btn-ghost" onClick={() => setPending(null)}>Abbrechen</button><button className="btn-primary" data-testid="import-confirm" onClick={async () => { await replace(pending.campaign, 'Import'); setPending(null); toast('Spielstand importiert.', 'success'); }}>Importieren</button></>}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-parchment-200/60">Kampagne</dt><dd>{pending.campaign.name}</dd>
            <dt className="text-parchment-200/60">Kapitel</dt><dd>{pending.campaign.chapter || '–'}</dd>
            <dt className="text-parchment-200/60">Helden</dt><dd>{pending.campaign.characters.map((x) => x.name).join(', ') || '–'}</dd>
            <dt className="text-parchment-200/60">Revision</dt><dd>{pending.meta.revision}</dd>
            <dt className="text-parchment-200/60">Exportiert</dt><dd>{pending.meta.exportedAt ? formatDate(pending.meta.exportedAt, true) : '–'} (App {pending.meta.appVersion})</dd>
          </dl>
          <p className="mt-4 rounded-xl border border-gold-500/40 bg-gold-500/10 p-3 text-sm text-gold-300">Der aktuelle Stand wird ersetzt. Vorher wird automatisch ein Speicherpunkt angelegt, sodass ihr jederzeit zurück könnt.</p>
        </Modal>
      )}
    </Card>
  );
}
