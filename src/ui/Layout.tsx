import { useState, type ReactNode } from 'react';
import { Home, Users, Map, Dices, MoreHorizontal, Backpack, ScrollText, BookOpen, Swords, UserRound, Crown, Save, Eye, EyeOff, Check, Loader2, AlertCircle, X, Mail } from 'lucide-react';
import { useStore } from '../state/store';
import { cn } from './components';
import { navigate } from './router';
import { RollOverlay } from './RollOverlay';
import { SoundButton } from './world';

export const NAV = [
  { path: '', label: 'Übersicht', icon: Home, main: true },
  { path: 'helden', label: 'Helden', icon: Users, main: true },
  { path: 'karte', label: 'Karten', icon: Map, main: true },
  { path: 'wuerfel', label: 'Würfel', icon: Dices, main: true },
  { path: 'inventar', label: 'Inventar', icon: Backpack },
  { path: 'quests', label: 'Quests', icon: ScrollText },
  { path: 'tagebuch', label: 'Tagebuch', icon: BookOpen },
  { path: 'kampf', label: 'Kampf', icon: Swords },
  { path: 'npcs', label: 'Personen', icon: UserRound },
  { path: 'fundstuecke', label: 'Fundstücke', icon: Mail },
  { path: 'spielleiter', label: 'Spielleiter', icon: Crown, dmOnly: true },
  { path: 'spielstand', label: 'Spielstand & Claude', icon: Save },
];

function SaveIndicator() {
  const status = useStore((s) => s.saveStatus);
  const map = {
    idle: { icon: Check, text: 'Gespeichert', cls: 'text-moss-400/80' },
    saved: { icon: Check, text: 'Gespeichert', cls: 'text-moss-400/80' },
    pending: { icon: Loader2, text: 'Speichert…', cls: 'text-gold-400/80 animate-spin' },
    saving: { icon: Loader2, text: 'Speichert…', cls: 'text-gold-400/80 animate-spin' },
    error: { icon: AlertCircle, text: 'Fehler beim Speichern', cls: 'text-blood-400' },
  }[status];
  const I = map.icon;
  return (
    <span className="flex items-center gap-1.5 text-xs text-parchment-200/60" data-testid="save-status" data-status={status}>
      <I size={13} className={map.cls} />
      <span className="hidden sm:inline">{map.text}</span>
    </span>
  );
}

function DmToggle({ compact }: { compact?: boolean }) {
  const dm = useStore((s) => s.dmMode);
  const setDm = useStore((s) => s.setDmMode);
  return (
    <button
      onClick={() => setDm(!dm)}
      className={cn('flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold uppercase tracking-wider transition', dm ? 'border-arcane-500/60 bg-arcane-500/15 text-arcane-400' : 'border-gold-700/30 text-parchment-200/70 hover:border-gold-500/50')}
      aria-pressed={dm}
      data-testid="dm-toggle"
      title="Zwischen Spieler- und Spielleiteransicht wechseln"
    >
      {dm ? <Eye size={15} /> : <EyeOff size={15} />}
      {compact ? (dm ? 'SL' : 'Spieler') : dm ? 'Spielleiteransicht' : 'Spieleransicht'}
    </button>
  );
}

export function Layout({ route, children }: { route: string; children: ReactNode }) {
  const dm = useStore((s) => s.dmMode);
  const name = useStore((s) => s.campaign.name);
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  const [moreOpen, setMoreOpen] = useState(false);
  const items = NAV.filter((n) => !n.dmOnly || dm);
  const isActive = (p: string) => (p === '' ? route === '' : route === p || (p === 'karte' && route === 'karten') || (p === 'helden' && route === 'held'));
  const mainItems = items.filter((n) => n.main);
  const moreActive = !mainItems.some((n) => isActive(n.path));

  return (
    <div className="min-h-full md:pl-64">
      {/* Seitenmenü (Desktop/Tablet) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-gold-700/20 bg-ink-950/80 backdrop-blur md:flex">
        <div className="px-5 pb-4 pt-6">
          <a href="#/" className="block">
            <div className="font-display text-2xl tracking-[0.2em] text-gold-400">ELDORIA</div>
            <div className="mt-0.5 truncate text-xs text-parchment-200/50">{name}</div>
          </a>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Hauptnavigation">
          {items.map((n) => {
            const I = n.icon;
            const active = isActive(n.path);
            return (
              <a
                key={n.path}
                href={`#/${n.path}`}
                className={cn('flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm transition', active ? 'bg-gold-500/15 text-gold-300 ring-1 ring-gold-500/30' : 'text-parchment-200/75 hover:bg-ink-800 hover:text-parchment-100', n.dmOnly && !active && 'text-arcane-400')}
              >
                <I size={18} /> {n.label}
              </a>
            );
          })}
        </nav>
        <div className="space-y-3 border-t border-gold-700/20 p-4">
          <DmToggle />
          <SoundButton />
          <SaveIndicator />
        </div>
      </aside>

      {/* Kopfzeile (Smartphone) */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-gold-700/20 bg-ink-950/90 px-4 py-2 backdrop-blur md:hidden">
        <a href="#/" className="font-display text-lg tracking-[0.2em] text-gold-400">ELDORIA</a>
        <div className="flex items-center gap-2">
          <SaveIndicator />
          <SoundButton compact />
          <DmToggle compact />
        </div>
      </header>

      {dm && <div className="sticky top-[57px] z-20 bg-arcane-500/20 py-1 text-center text-[11px] font-semibold uppercase tracking-widest text-arcane-400 md:top-0">Spielleiteransicht – geheime Informationen sichtbar</div>}

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 md:px-8 md:pb-12 md:pt-8">{children}</main>

      {/* Untere Navigationsleiste (Smartphone) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-gold-700/25 bg-ink-950/95 backdrop-blur safe-bottom md:hidden" aria-label="Hauptnavigation">
        <div className="grid grid-cols-5">
          {mainItems.map((n) => {
            const I = n.icon;
            const active = isActive(n.path);
            return (
              <a key={n.path} href={`#/${n.path}`} className={cn('flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px]', active ? 'text-gold-300' : 'text-parchment-200/60')}>
                <I size={22} strokeWidth={active ? 2.3 : 1.8} />
                {n.label}
              </a>
            );
          })}
          <button onClick={() => setMoreOpen(true)} className={cn('flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px]', moreActive ? 'text-gold-300' : 'text-parchment-200/60')}>
            <MoreHorizontal size={22} /> Mehr
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-gold-700/30 bg-ink-850 p-4 pb-8 animate-fadein safe-bottom" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-parchment-200/20" />
            <div className="grid grid-cols-3 gap-2">
              {items.filter((n) => !n.main).map((n) => {
                const I = n.icon;
                return (
                  <button
                    key={n.path}
                    onClick={() => {
                      setMoreOpen(false);
                      navigate(n.path);
                    }}
                    className={cn('flex min-h-[80px] flex-col items-center justify-center gap-2 rounded-2xl border text-xs', isActive(n.path) ? 'border-gold-500/50 bg-gold-500/10 text-gold-300' : 'border-gold-700/20 bg-ink-800 text-parchment-200/80', n.dmOnly && 'text-arcane-400')}
                  >
                    <I size={24} /> {n.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <RollOverlay />

      {/* Meldungen */}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cn('pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-xl animate-fadein', t.kind === 'error' ? 'border-blood-500/50 bg-blood-600/90 text-parchment-50' : t.kind === 'success' ? 'border-moss-500/50 bg-ink-800 text-moss-400' : t.kind === 'warn' ? 'border-gold-500/50 bg-ink-800 text-gold-300' : 'border-gold-700/40 bg-ink-800 text-parchment-100')}>
            <span className="flex-1">{t.text}</span>
            <button onClick={() => dismiss(t.id)} aria-label="Meldung schließen"><X size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
