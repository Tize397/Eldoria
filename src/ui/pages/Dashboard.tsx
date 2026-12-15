import { useState } from 'react';
import { MapPin, BookOpen, ScrollText, Coins, Plus, Minus, Trash2, Copy, UserPlus, Flag, Package } from 'lucide-react';
import { useCampaign, useUpdate, useToast } from '../../state/store';
import { Card, EmptyState, ConfirmButton, cn, copyText, formatDate } from '../components';
import { CharacterSummaryCard } from '../shared';
import { buildDmSummary } from '../../core/summary';
import { uid } from '../../core/id';
import { changeGold } from '../../state/actions';

export function Dashboard() {
  const c = useCampaign();
  const update = useUpdate();
  const toast = useToast();
  const [taskText, setTaskText] = useState('');
  const world = c.maps.find((m) => m.id === c.activeWorldMapId) ?? c.maps[0];
  const allMarkers = c.maps.flatMap((m) => m.markers);
  const location = c.party.locationId ? allMarkers.find((m) => m.id === c.party.locationId) : undefined;
  const mainQuest = c.quests.find((q) => q.isMain && q.status === 'aktiv') ?? c.quests.find((q) => q.status === 'aktiv');
  const recent = [...c.journal].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const totalGold = c.partyGold + c.characters.reduce((s, ch) => s + ch.gold, 0);

  const copySummary = async () => {
    const ok = await copyText(buildDmSummary(c, { includeDmSecrets: false, includeProtocolHelp: true, journalCount: 5 }));
    toast(ok ? 'Spielstand kopiert – jetzt in Claude einfügen.' : 'Kopieren nicht möglich.', ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-5">
      {/* Kopfbereich */}
      <div className="parchment relative overflow-hidden px-5 py-5 md:px-7 md:py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-serif text-sm italic text-parchment-700">{c.chapter || 'Kein Kapitel'}{c.ingameDate && ` · ${c.ingameDate}`}</div>
            <h1 className="font-display text-2xl text-parchment-900 md:text-3xl" data-testid="campaign-name">{c.name}</h1>
            <a href={`#/karten/${world.id}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-parchment-900 underline decoration-parchment-700/40 underline-offset-4" data-testid="current-location">
              <MapPin size={16} /> {location ? location.name : 'Unterwegs'}
            </a>
          </div>
          <button className="btn !min-h-[40px] border border-parchment-700/40 bg-parchment-900/10 text-parchment-900 hover:bg-parchment-900/20" onClick={copySummary}>
            <Copy size={16} /> Spielstand für Dungeon Master kopieren
          </button>
        </div>
        {mainQuest && (
          <a href="#/quests" className="mt-4 block rounded-xl border border-parchment-700/30 bg-parchment-50/40 px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-parchment-700"><Flag size={13} /> {mainQuest.isMain ? 'Hauptquest' : 'Aktive Quest'}</div>
            <div className="font-display text-parchment-900">{mainQuest.title}</div>
            <div className="line-clamp-2 font-serif text-[15px] text-parchment-900/80">{mainQuest.description}</div>
          </a>
        )}
      </div>

      {/* Helden */}
      {c.characters.length === 0 ? (
        <EmptyState icon={<UserPlus size={32} />} title="Noch keine Helden" text="Legt zuerst eure beiden Spielercharaktere an. Der Assistent führt euch Schritt für Schritt durch." action={<a className="btn-primary" href="#/helden">Helden erstellen</a>} />
      ) : (
        <div className={cn('grid gap-4', c.characters.length > 1 && 'md:grid-cols-2')}>
          {c.characters.map((ch) => <CharacterSummaryCard key={ch.id} ch={ch} />)}
          {c.characters.length === 1 && <EmptyState title="Zweiter Held fehlt" action={<a className="btn-secondary" href="#/helden">Weiteren Helden erstellen</a>} />}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Gold & Ressourcen */}
        <Card title={<span className="flex items-center gap-2"><Coins size={15} /> Gold & Vorräte</span>}>
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-sm text-parchment-200/70">Gruppenkasse</span>
            <span className="font-display text-2xl text-gold-300 tabular-nums" data-testid="party-gold">{c.partyGold} <span className="text-sm">Gold</span></span>
          </div>
          <div className="mb-4 flex gap-2">
            {[-10, -1, 1, 10].map((d) => (
              <button key={d} className="btn-secondary flex-1 !px-0" onClick={() => !changeGold('party', d) && toast('Nicht genug Gold in der Gruppenkasse.', 'warn')}>
                {d > 0 ? `+${d}` : d}
              </button>
            ))}
          </div>
          {c.characters.length > 0 && (
            <div className="mb-4 space-y-1 text-sm text-parchment-200/70">
              {c.characters.map((ch) => <div key={ch.id} className="flex justify-between"><span>{ch.name}</span><span className="tabular-nums">{ch.gold} Gold</span></div>)}
              <div className="flex justify-between border-t border-gold-700/20 pt-1 text-parchment-100"><span>Gesamt</span><span className="tabular-nums">{totalGold} Gold</span></div>
            </div>
          )}
          <div className="space-y-2">
            {c.partyResources.map((r) => (
              <div key={r.id} className="flex items-center gap-2">
                <Package size={15} className="shrink-0 text-gold-600" />
                <span className="flex-1 truncate text-sm">{r.name}</span>
                <button className="btn-icon !h-9 !w-9" aria-label={`${r.name} verringern`} onClick={() => update((d) => { const x = d.partyResources.find((y) => y.id === r.id); if (x && x.current > 0) x.current--; })}><Minus size={14} /></button>
                <span className="w-12 text-center tabular-nums">{r.current}{r.max ? <span className="text-parchment-200/40">/{r.max}</span> : null}</span>
                <button className="btn-icon !h-9 !w-9" aria-label={`${r.name} erhöhen`} onClick={() => update((d) => { const x = d.partyResources.find((y) => y.id === r.id); if (x && (!x.max || x.current < x.max)) x.current++; })}><Plus size={14} /></button>
              </div>
            ))}
            <a href="#/inventar" className="block pt-1 text-xs text-gold-400 hover:underline">Inventar & Vorräte verwalten →</a>
          </div>
        </Card>

        {/* Letzte Ereignisse */}
        <Card title={<span className="flex items-center gap-2"><BookOpen size={15} /> Letzte Ereignisse</span>} actions={<a href="#/tagebuch" className="text-xs text-gold-400">Tagebuch</a>}>
          {recent.length === 0 ? <p className="text-sm text-parchment-200/50">Noch keine Einträge.</p> : (
            <ol className="space-y-3">
              {recent.map((j) => (
                <li key={j.id} className="border-l-2 border-gold-600/40 pl-3">
                  <div className="text-xs text-parchment-200/50">{j.ingameDate || formatDate(j.date)}</div>
                  <div className="font-medium text-parchment-100">{j.title}</div>
                  <div className="line-clamp-2 font-serif text-[15px] text-parchment-200/75">{j.text}</div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        {/* Offene Aufgaben */}
        <Card title={<span className="flex items-center gap-2"><ScrollText size={15} /> Offene Aufgaben</span>}>
          <ul className="space-y-1">
            {c.tasks.filter((t) => !t.done).map((t) => (
              <li key={t.id} className="flex items-center gap-2">
                <input type="checkbox" className="h-5 w-5 accent-gold-500" aria-label={`Aufgabe erledigt: ${t.text}`} onChange={() => update((d) => { const x = d.tasks.find((y) => y.id === t.id); if (x) x.done = true; })} />
                <span className="flex-1 py-2 text-sm">{t.text}</span>
                <ConfirmButton className="btn-ghost !min-h-[36px] !px-2 text-parchment-200/40" confirmText="Löschen" title="Aufgabe löschen" onConfirm={() => update((d) => { d.tasks = d.tasks.filter((y) => y.id !== t.id); })}>
                  <Trash2 size={14} />
                </ConfirmButton>
              </li>
            ))}
          </ul>
          {c.tasks.every((t) => t.done) && <p className="text-sm text-parchment-200/50">Alles erledigt.</p>}
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!taskText.trim()) return; update((d) => { d.tasks.push({ id: uid(), text: taskText.trim(), done: false }); }); setTaskText(''); }}>
            <input className="input" placeholder="Neue Aufgabe…" value={taskText} onChange={(e) => setTaskText(e.target.value)} aria-label="Neue Aufgabe" />
            <button className="btn-secondary !px-3" aria-label="Aufgabe hinzufügen"><Plus size={18} /></button>
          </form>
          {c.tasks.some((t) => t.done) && (
            <details className="mt-3 text-sm text-parchment-200/50">
              <summary className="cursor-pointer">Erledigt ({c.tasks.filter((t) => t.done).length})</summary>
              <ul className="mt-1 space-y-1">
                {c.tasks.filter((t) => t.done).map((t) => (
                  <li key={t.id} className="flex items-center gap-2">
                    <input type="checkbox" checked className="h-4 w-4 accent-gold-500" aria-label={`Aufgabe wieder öffnen: ${t.text}`} onChange={() => update((d) => { const x = d.tasks.find((y) => y.id === t.id); if (x) x.done = false; })} />
                    <span className="line-through">{t.text}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      </div>
    </div>
  );
}
