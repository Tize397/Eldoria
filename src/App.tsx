import { lazy, Suspense, useEffect } from 'react';
import { useStore } from './state/store';
import { useRoute } from './ui/router';
import { Layout } from './ui/Layout';
import { Dashboard } from './ui/pages/Dashboard';
// Seiten werden erst geladen, wenn man sie öffnet – der Start bleibt schlank.
const CharactersPage = lazy(() => import('./ui/pages/Characters').then((m) => ({ default: m.CharactersPage })));
const CharacterPage = lazy(() => import('./ui/pages/Characters').then((m) => ({ default: m.CharacterPage })));
const InventoryPage = lazy(() => import('./ui/pages/Inventory').then((m) => ({ default: m.InventoryPage })));
const DicePage = lazy(() => import('./ui/pages/Dice').then((m) => ({ default: m.DicePage })));
const QuestsPage = lazy(() => import('./ui/pages/Quests').then((m) => ({ default: m.QuestsPage })));
const JournalPage = lazy(() => import('./ui/pages/Journal').then((m) => ({ default: m.JournalPage })));
const MapsPage = lazy(() => import('./ui/pages/Maps').then((m) => ({ default: m.MapsPage })));
const MapPage = lazy(() => import('./ui/pages/Maps').then((m) => ({ default: m.MapPage })));
const CombatPage = lazy(() => import('./ui/pages/Combat').then((m) => ({ default: m.CombatPage })));
const NpcsPage = lazy(() => import('./ui/pages/Npcs').then((m) => ({ default: m.NpcsPage })));
const HandoutsPage = lazy(() => import('./ui/pages/Handouts').then((m) => ({ default: m.HandoutsPage })));
const DmPage = lazy(() => import('./ui/pages/DmPanel').then((m) => ({ default: m.DmPage })));
const SavePage = lazy(() => import('./ui/pages/SaveSync').then((m) => ({ default: m.SavePage })));
import { EmptyState } from './ui/components';

export function App() {
  const ready = useStore((s) => s.ready);
  const loadError = useStore((s) => s.loadError);
  const dm = useStore((s) => s.dmMode);
  const init = useStore((s) => s.init);
  const route = useRoute();

  useEffect(() => {
    init();
  }, [init]);

  if (!ready)
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="font-display text-3xl tracking-[0.3em] text-gold-400">ELDORIA</div>
          <div className="mt-2 text-sm text-parchment-200/50">Lade Spielstand…</div>
        </div>
      </div>
    );

  if (loadError)
    return (
      <div className="mx-auto max-w-lg p-8">
        <EmptyState title="Spielstand konnte nicht geladen werden" text={`${loadError}. Eure Daten sind nicht gelöscht. Prüft, ob der Browser Speicher erlaubt (kein privater Modus).`} />
      </div>
    );

  const [r0, r1] = route;
  let page;
  switch (r0 ?? '') {
    case '': page = <Dashboard />; break;
    case 'helden': page = <CharactersPage />; break;
    case 'held': page = <CharacterPage id={r1} />; break;
    case 'inventar': page = <InventoryPage />; break;
    case 'wuerfel': page = <DicePage />; break;
    case 'quests': page = <QuestsPage />; break;
    case 'tagebuch': page = <JournalPage />; break;
    case 'karte': page = <MapsPage />; break;
    case 'karten': page = <MapPage id={r1} />; break;
    case 'kampf': page = <CombatPage />; break;
    case 'npcs': page = <NpcsPage />; break;
    case 'fundstuecke': page = <HandoutsPage />; break;
    case 'spielleiter': page = dm ? <DmPage /> : <EmptyState title="Nur in der Spielleiteransicht" text="Schalte oben auf „Spielleiteransicht“, um die Kampagnenverwaltung zu öffnen." />; break;
    case 'spielstand': page = <SavePage />; break;
    default: page = <EmptyState title="Seite nicht gefunden" action={<a className="btn-secondary" href="#/">Zur Übersicht</a>} />;
  }
  return <Layout route={r0 ?? ''}><Suspense fallback={<div className="p-8 text-center text-sm text-parchment-200/50">Lade …</div>}>{page}</Suspense></Layout>;
}
