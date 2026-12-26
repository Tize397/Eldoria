import { useMemo, useRef, useState } from 'react';
import { Plus, MapPin, Flag, Hand, MousePointer2, Square, Pencil, Trash2, Eye, EyeOff, ArrowLeft, Map as MapIcon, ScrollText, Users, ExternalLink, Crosshair, Footprints, ImagePlus, X } from 'lucide-react';
import type { GameMap, MapArea, MapMarker, MarkerType, MapKind, MapBackground } from '../../core/types';
import { MARKER_LABELS, WORLD_MARKER_TYPES, LOCAL_MARKER_TYPES, QUEST_STATUS_LABELS } from '../../core/rules';
import { useCampaign, useDm, useUpdate, useToast } from '../../state/store';
import { walkTo } from '../../state/world';
import { TravelDialog } from '../world';
import { uid } from '../../core/id';
import { Badge, ConfirmButton, DmOnly, EmptyState, Field, ImagePicker, Modal, NumberInput, PageHeader, cn } from '../components';
import { PanZoom, RasterLayer, type PanZoomHandle } from '../maps/PanZoom';
import { WorldArt, WorldLabels, ParchmentArt, GridArt } from '../maps/WorldArt';
import { MarkerGlyph, PartyGlyph, MARKER_ICONS } from '../maps/Glyphs';
import { navigate } from '../router';

const KIND_LABELS: Record<MapKind, string> = { world: 'Weltkarte', region: 'Regionalkarte', local: 'Ortskarte', dungeon: 'Dungeon' };

function isMapVisible(c: ReturnType<typeof useCampaign>, m: GameMap, dm: boolean) {
  if (dm || !m.parentLocationId) return true;
  const parent = c.maps.flatMap((x) => x.markers).find((mk) => mk.id === m.parentLocationId);
  return !parent || parent.discovered;
}

export function MapsPage() {
  const c = useCampaign();
  const dm = useDm();
  const [creating, setCreating] = useState(false);
  const maps = c.maps.filter((m) => isMapVisible(c, m, dm));
  const world = maps.find((m) => m.id === c.activeWorldMapId);
  const others = maps.filter((m) => m.id !== c.activeWorldMapId);
  return (
    <div>
      <PageHeader title="Karten" subtitle="Weltkarte, Ortskarten und Dungeons." actions={<button className="btn-primary" onClick={() => setCreating(true)} data-testid="new-map"><Plus size={18} /> Neue Karte</button>} />
      {world && (
        <a href={`#/karten/${world.id}`} className="card group mb-6 block overflow-hidden" data-testid="open-world-map">
          <div className="relative aspect-[16/9] max-h-[420px] w-full overflow-hidden bg-parchment-200">
            <svg viewBox={`0 0 ${world.width} ${world.height}`} className="h-full w-full transition duration-500 group-hover:scale-[1.02]" preserveAspectRatio="xMidYMid slice">
              <RasterLayer id={`world-${world.width}`} width={world.width} height={world.height}><WorldArt width={world.width} height={world.height} /></RasterLayer>
              <WorldLabels />
            </svg>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/90 to-transparent p-4">
              <div className="font-display text-2xl text-gold-300">{world.name}</div>
              <div className="text-sm text-parchment-200/70">{world.markers.filter((m) => m.discovered).length} entdeckte Orte{dm && ` · ${world.markers.filter((m) => !m.discovered).length} unentdeckt`}</div>
            </div>
          </div>
        </a>
      )}
      <h2 className="card-title mb-3">Orts- und Dungeonkarten</h2>
      {others.length === 0 ? <EmptyState title="Keine weiteren Karten" text="Lege Karten für Tavernen, Dörfer, Höhlen oder Dungeons an." /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((m) => {
            const parent = c.maps.flatMap((x) => x.markers).find((mk) => mk.id === m.parentLocationId);
            return (
              <a key={m.id} href={`#/karten/${m.id}`} className="card flex items-center gap-3 p-4 hover:border-gold-500/50">
                <div className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-xl', m.background === 'grid' ? 'bg-ink-950 text-gold-500' : 'parchment text-parchment-900')}><MapIcon size={24} /></div>
                <div className="min-w-0">
                  <div className="truncate font-medium text-parchment-50">{m.name}</div>
                  <div className="text-xs text-parchment-200/60">{KIND_LABELS[m.kind]}{parent && ` · ${parent.name}`}</div>
                  <div className="text-xs text-parchment-200/45">{m.areas.filter((a) => a.discovered).length}/{m.areas.length} Bereiche entdeckt</div>
                </div>
              </a>
            );
          })}
        </div>
      )}
      {creating && <NewMapDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewMapDialog({ onClose, parentLocationId, defaultName }: { onClose: () => void; parentLocationId?: string; defaultName?: string }) {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const [name, setName] = useState(defaultName ?? '');
  const [kind, setKind] = useState<MapKind>('local');
  const [bg, setBg] = useState<MapBackground>('parchment');
  const [img, setImg] = useState<string | undefined>();
  const [size, setSize] = useState<[number, number]>([1200, 800]);
  const [parent, setParent] = useState(parentLocationId ?? '');
  const world = c.maps.find((m) => m.id === c.activeWorldMapId);
  const create = () => {
    const id = uid();
    let [w, h] = size;
    if (bg === 'image' && img) {
      const im = new Image();
      im.src = img;
      if (im.width && im.height) { w = 1200; h = Math.round((1200 * im.height) / im.width); }
    }
    update((d) => {
      d.maps.push({ id, name: name.trim(), kind, background: bg === 'image' && !img ? 'parchment' : bg, imageData: bg === 'image' ? img : undefined, width: w, height: h, description: '', parentLocationId: parent || undefined, markers: [], areas: [], createdAt: new Date().toISOString() });
      if (parent) {
        const mk = d.maps.flatMap((m) => m.markers).find((x) => x.id === parent);
        if (mk && !mk.linkedMapId) mk.linkedMapId = id;
      }
    });
    onClose();
    navigate(`karten/${id}`);
  };
  return (
    <Modal open onClose={onClose} title="Neue Karte" footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!name.trim()} onClick={create} data-testid="map-create">Karte anlegen</button></>}>
      <div className="space-y-3">
        <Field label="Name"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Burg Falkenstein" data-testid="map-name" /></Field>
        <Field group label="Art">
          <div className="grid grid-cols-3 gap-2">
            {(['local', 'dungeon', 'region'] as MapKind[]).map((k) => <button key={k} type="button" className={cn('btn-secondary !px-2', kind === k && '!border-gold-400 text-gold-300')} onClick={() => { setKind(k); setBg(k === 'dungeon' ? 'grid' : 'parchment'); }}>{KIND_LABELS[k]}</button>)}
          </div>
        </Field>
        <Field group label="Hintergrund">
          <div className="grid grid-cols-3 gap-2">
            {([['parchment', 'Pergament'], ['grid', 'Raster'], ['image', 'Eigenes Bild']] as [MapBackground, string][]).map(([k, l]) => <button key={k} type="button" className={cn('btn-secondary !px-2', bg === k && '!border-gold-400 text-gold-300')} onClick={() => setBg(k)}>{l}</button>)}
          </div>
        </Field>
        {bg === 'image' && (
          <div className="flex items-center gap-3">
            <ImagePicker className="btn-secondary" max={2400} onPick={setImg}><ImagePlus size={16} /> Bild wählen</ImagePicker>
            {img && <img src={img} alt="Vorschau" className="h-14 rounded-lg" />}
          </div>
        )}
        {bg !== 'image' && (
          <Field label="Größe">
            <select className="input" value={size.join('x')} onChange={(e) => setSize(e.target.value.split('x').map(Number) as [number, number])}>
              <option value="800x600">Klein (20 × 15 Felder)</option>
              <option value="1200x800">Mittel (30 × 20 Felder)</option>
              <option value="1600x1200">Groß (40 × 30 Felder)</option>
            </select>
          </Field>
        )}
        <Field label="Gehört zu Ort (optional)">
          <select className="input" value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">– keinem Ort –</option>
            {world?.markers.filter((m) => m.type !== 'kingdom' && (dm || m.discovered)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

type Mode = 'view' | 'addMarker' | 'moveParty' | 'addArea' | 'edit';
type Sel = { kind: 'marker' | 'area'; id: string } | null;

export function MapPage({ id }: { id?: string }) {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const toast = useToast();
  const map = c.maps.find((m) => m.id === id);
  const pz = useRef<PanZoomHandle>(null);
  const [mode, setMode] = useState<Mode>('view');
  const [sel, setSel] = useState<Sel>(null);
  const [trip, setTrip] = useState<MapMarker | null>(null);
  const [newAt, setNewAt] = useState<{ x: number; y: number } | null>(null);
  const [editMarker, setEditMarker] = useState<MapMarker | null>(null);
  const [editArea, setEditArea] = useState<MapArea | null>(null);
  const [drag, setDrag] = useState<{ id: string; kind: 'marker' | 'area' | 'resize'; x: number; y: number; w?: number; h?: number } | null>(null);
  const [newMapFor, setNewMapFor] = useState<MapMarker | null>(null);
  const dragRef = useRef<typeof drag>(null);
  const setDragBoth = (v: typeof drag) => { dragRef.current = v; setDrag(v); };

  const isWorld = map?.kind === 'world' || map?.kind === 'region';
  const markers = useMemo(() => (map?.markers ?? []).filter((m) => dm || m.discovered), [map, dm]);
  const areas = useMemo(() => (map?.areas ?? []).filter((a) => dm || a.discovered), [map, dm]);

  if (!map || !isMapVisible(c, map, dm)) return <EmptyState title="Karte nicht gefunden" text="Diese Karte existiert nicht oder ist noch nicht entdeckt." action={<a className="btn-secondary" href="#/karte">Zu den Karten</a>} />;

  const updMap = (fn: (m: GameMap) => void) => update((d) => { const m = d.maps.find((x) => x.id === map.id); if (m) fn(m); });
  const selMarker = sel?.kind === 'marker' ? map.markers.find((m) => m.id === sel.id) : undefined;
  const selArea = sel?.kind === 'area' ? map.areas.find((a) => a.id === sel.id) : undefined;
  // Position der Gruppe auf dieser Karte – ist sie auf einer Detailkarte, wird sie am übergeordneten Ort angezeigt
  let partyPos: { x: number; y: number; onMarker: boolean } | null = null;
  if (c.party.mapId === map.id) partyPos = { x: c.party.x, y: c.party.y, onMarker: !!c.party.locationId };
  else {
    let cur = c.maps.find((m) => m.id === c.party.mapId);
    for (let i = 0; cur && i < 5; i++) {
      const pid = cur.parentLocationId;
      const here = map.markers.find((mk) => mk.id === pid);
      if (here) { partyPos = { x: here.x, y: here.y, onMarker: true }; break; }
      cur = c.maps.find((m) => m.markers.some((mk) => mk.id === pid));
    }
  }
  const partyHere = !!partyPos;
  const parent = c.maps.flatMap((m) => m.markers.map((mk) => ({ mk, map: m }))).find((x) => x.mk.id === map.parentLocationId);

  const setParty = (x: number, y: number, locationId?: string) => {
    update((d) => {
      d.party = { mapId: map.id, x, y, locationId };
      if (locationId) { const mk = d.maps.find((m) => m.id === map.id)?.markers.find((m) => m.id === locationId); if (mk) mk.discovered = true; }
    });
    toast(locationId ? `Die Gruppe ist jetzt in ${map.markers.find((m) => m.id === locationId)?.name}.` : 'Neue Position der Gruppe gesetzt.', 'success');
    setMode('view');
  };

  /** Auf einer Detailkarte sind es nur ein paar Minuten zu Fuß. */
  const goLocal = (m: MapMarker) => { walkTo(map.id, m); toast(`Ihr geht zu ${m.name}.`, 'success'); };

  const onTap = (pt: { x: number; y: number }) => {
    if (pt.x < 0 || pt.y < 0 || pt.x > map.width || pt.y > map.height) return;
    if (mode === 'addMarker') { setNewAt(pt); setMode('view'); return; }
    if (mode === 'moveParty') { setParty(pt.x, pt.y); return; }
    if (mode === 'addArea') {
      const a: MapArea = { id: uid(), name: 'Neuer Raum', x: Math.round(pt.x - 80), y: Math.round(pt.y - 60), w: 160, h: 120, kind: 'room', discovered: !dm, description: '', dmNotes: '' };
      updMap((m) => { m.areas.push(a); });
      setSel({ kind: 'area', id: a.id });
      setMode('edit');
      return;
    }
    setSel(null);
  };

  const onMarkerClick = (m: MapMarker) => {
    if (mode === 'moveParty') return setParty(m.x, m.y, m.id);
    setSel({ kind: 'marker', id: m.id });
  };

  // Ziehen von Markierungen/Bereichen im Bearbeitungsmodus
  const startDrag = (e: React.PointerEvent, idd: string, kind: 'marker' | 'area' | 'resize', base: { x: number; y: number; w?: number; h?: number }) => {
    if (mode !== 'edit') return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p0 = pz.current!.toSvg(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => {
      const p = pz.current!.toSvg(ev.clientX, ev.clientY);
      const dx = p.x - p0.x, dy = p.y - p0.y;
      if (kind === 'resize') setDragBoth({ id: idd, kind, x: base.x, y: base.y, w: Math.max(40, (base.w ?? 0) + dx), h: Math.max(40, (base.h ?? 0) + dy) });
      else setDragBoth({ id: idd, kind, x: base.x + dx, y: base.y + dy, w: base.w, h: base.h });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const cur = dragRef.current;
      setDragBoth(null);
      if (!cur) return;
      const clampX = (v: number) => Math.round(Math.max(0, Math.min(map.width, v)));
      const clampY = (v: number) => Math.round(Math.max(0, Math.min(map.height, v)));
      update((d) => {
        const m = d.maps.find((x) => x.id === map.id);
        if (!m) return;
        if (cur.kind === 'marker') {
          const mk = m.markers.find((x) => x.id === cur.id);
          if (mk) { mk.x = clampX(cur.x); mk.y = clampY(cur.y); }
          if (d.party.locationId === cur.id && d.party.mapId === m.id) { d.party.x = clampX(cur.x); d.party.y = clampY(cur.y); }
        } else {
          const a = m.areas.find((x) => x.id === cur.id);
          if (a) { a.x = Math.round(cur.x); a.y = Math.round(cur.y); if (cur.w) a.w = Math.round(cur.w); if (cur.h) a.h = Math.round(cur.h); }
        }
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const bgLayer = map.background === 'eldoria-world' ? (
    <><RasterLayer id={`world-${map.width}`} width={map.width} height={map.height}><WorldArt width={map.width} height={map.height} /></RasterLayer><WorldLabels /></>
  ) : map.background === 'grid' ? <RasterLayer id={`grid-${map.width}x${map.height}`} width={map.width} height={map.height}><GridArt width={map.width} height={map.height} /></RasterLayer>
    : map.background === 'image' && map.imageData ? <image href={map.imageData} width={map.width} height={map.height} preserveAspectRatio="none" />
    : <RasterLayer id={`parch-${map.width}x${map.height}`} width={map.width} height={map.height}><ParchmentArt width={map.width} height={map.height} /></RasterLayer>;

  const dark = map.background === 'grid';
  const hasFog = !isWorld && map.areas.length > 0;
  const modes: { id: Mode; label: string; icon: typeof Hand; show: boolean }[] = [
    { id: 'view', label: 'Ansehen', icon: Hand, show: true },
    { id: 'moveParty', label: 'Gruppe setzen', icon: Flag, show: true },
    { id: 'addMarker', label: 'Markierung', icon: MapPin, show: true },
    { id: 'addArea', label: 'Raum', icon: Square, show: !isWorld },
    { id: 'edit', label: 'Verschieben', icon: MousePointer2, show: true },
  ];
  const hint = { view: 'Ort antippen für Details. Ziehen = verschieben, Mausrad/zwei Finger = zoomen.', moveParty: 'Tippe auf einen Ort oder eine freie Stelle, um die Gruppe dorthin zu setzen.', addMarker: 'Tippe auf die Karte, um dort eine neue Markierung anzulegen.', addArea: 'Tippe auf die Karte, um einen Raum anzulegen. Danach kannst du ihn verschieben und an der Ecke vergrößern.', edit: 'Markierungen und Räume ziehen, um sie zu verschieben. Raumgröße an der goldenen Ecke ändern.' }[mode];

  return (
    <div className="-mx-4 md:mx-0">
      {trip && <TravelDialog to={trip} onClose={() => { setTrip(null); setSel(null); }} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-4 md:px-0">
        <div className="min-w-0">
          <a href={parent ? `#/karten/${parent.map.id}` : '#/karte'} className="inline-flex items-center gap-1 text-sm text-parchment-200/60 hover:text-gold-300"><ArrowLeft size={15} /> {parent ? parent.map.name : 'Alle Karten'}</a>
          <h1 className="truncate font-display text-xl text-gold-300 md:text-2xl">{map.name}</h1>
        </div>
        <div className="flex gap-2">
          {partyHere && <button className="btn-secondary !min-h-[40px]" onClick={() => pz.current?.centerOn(partyPos!.x, partyPos!.y, map.width / 3)}><Crosshair size={16} /> Gruppe</button>}
          <DmMapMenu map={map} />
        </div>
      </div>
      <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto px-4 md:px-0" role="toolbar" aria-label="Kartenwerkzeuge">
        {modes.filter((m) => m.show).map((m) => {
          const I = m.icon;
          return <button key={m.id} onClick={() => setMode(m.id)} className={cn('btn-secondary !min-h-[40px] whitespace-nowrap !px-3', mode === m.id && '!border-gold-400 !bg-gold-500/15 text-gold-300')} data-testid={`map-mode-${m.id}`} aria-pressed={mode === m.id}><I size={16} /> {m.label}</button>;
        })}
      </div>
      <p className="mb-2 px-4 text-xs text-parchment-200/55 md:px-0">{hint}</p>

      <PanZoom
        ref={pz}
        width={map.width}
        height={map.height}
        focus={partyPos ?? undefined}
        onTap={onTap}
        className={cn('h-[calc(100dvh-260px)] min-h-[380px] border-y border-gold-700/30 md:rounded-2xl md:border', dark ? 'bg-ink-950' : 'bg-[#a9bab1]', mode !== 'view' && 'cursor-crosshair')}
        overlay={(selMarker || selArea) && (
          <div className="absolute inset-x-2 bottom-2 max-h-[60%] overflow-y-auto rounded-2xl border border-gold-600/40 bg-ink-850/95 p-4 shadow-2xl backdrop-blur animate-fadein md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:max-h-none md:w-[360px]" data-testid="map-info">
            <button className="absolute right-2 top-2 btn-ghost !min-h-[36px] !px-2" onClick={() => setSel(null)} aria-label="Info schließen"><X size={18} /></button>
            {selMarker && <MarkerInfo m={selMarker} map={map} onEdit={() => setEditMarker(selMarker)} onParty={() => (map.kind === 'world' ? setTrip(selMarker) : goLocal(selMarker))} onCreateMap={() => setNewMapFor(selMarker)} onDelete={() => { updMap((m) => { m.markers = m.markers.filter((x) => x.id !== selMarker.id); }); setSel(null); }} />}
            {selArea && <AreaInfo a={selArea} onEdit={() => setEditArea(selArea)} onToggle={() => updMap((m) => { const a = m.areas.find((x) => x.id === selArea.id); if (a) a.discovered = !a.discovered; })} onDelete={() => { updMap((m) => { m.areas = m.areas.filter((x) => x.id !== selArea.id); }); setSel(null); }} />}
          </div>
        )}
      >
        {(k) => {
          const s = 44 * Math.pow(k, 0.85) * (map.width / 1600);
          const fs = 20 * Math.pow(k, 0.85) * (map.width / 1600);
          return (
            <>
              {bgLayer}
              {/* Räume / Bereiche */}
              {hasFog && (
                <>
                  <defs>
                    <mask id={`fog-${map.id}`}>
                      <rect x={-map.width} y={-map.height} width={map.width * 3} height={map.height * 3} fill="white" />
                      {map.areas.filter((a) => a.discovered).map((a) => { const d = drag?.id === a.id ? drag : null; return <rect key={a.id} x={d?.x ?? a.x} y={d?.y ?? a.y} width={d?.w ?? a.w} height={d?.h ?? a.h} rx={6} fill="black" />; })}
                    </mask>
                  </defs>
                  <rect x={-map.width} y={-map.height} width={map.width * 3} height={map.height * 3} fill="#0e0c0a" opacity={dm ? 0.45 : 0.92} mask={`url(#fog-${map.id})`} pointerEvents="none" />
                </>
              )}
              {areas.map((a) => {
                const d = drag?.id === a.id ? drag : null;
                const x = d?.x ?? a.x, y = d?.y ?? a.y, w = d?.w ?? a.w, h = d?.h ?? a.h;
                const selected = sel?.id === a.id;
                return (
                  <g key={a.id} data-interactive data-drag={mode === 'edit' ? '' : undefined} onClick={() => mode !== 'moveParty' && mode !== 'addMarker' && setSel({ kind: 'area', id: a.id })} onPointerDown={(e) => startDrag(e, a.id, 'area', { x: a.x, y: a.y, w: a.w, h: a.h })} style={{ cursor: mode === 'edit' ? 'move' : 'pointer' }} data-testid="map-area">
                    <rect x={x} y={y} width={w} height={h} rx={6} fill={a.kind === 'secret' ? 'rgba(90,63,140,0.18)' : dark ? 'rgba(201,154,69,0.06)' : 'rgba(91,69,39,0.06)'} stroke={selected ? '#e2bd6a' : a.kind === 'secret' ? '#8ea2f0' : dark ? '#a67a32' : '#5b4527'} strokeWidth={selected ? 4 : 2.5} strokeDasharray={!a.discovered ? '10 7' : a.kind === 'corridor' ? '4 4' : undefined} opacity={a.discovered ? 1 : 0.7} />
                    <text x={x + 10} y={y + 24} fontFamily="Cinzel" fontSize={Math.max(12, fs * 0.9)} fill={dark ? '#e2bd6a' : '#2e2214'} pointerEvents="none">{a.name}{!a.discovered ? ' (unentdeckt)' : ''}</text>
                    {mode === 'edit' && selected && <rect x={x + w - 14} y={y + h - 14} width={22} height={22} rx={4} fill="#e2bd6a" stroke="#2e2214" data-drag onPointerDown={(e) => startDrag(e, a.id, 'resize', { x: a.x, y: a.y, w: a.w, h: a.h })} style={{ cursor: 'nwse-resize' }} />}
                  </g>
                );
              })}
              {/* Markierungen */}
              {markers.map((m) => {
                const d = drag?.id === m.id ? drag : null;
                const x = d?.x ?? m.x, y = d?.y ?? m.y;
                if (m.type === 'kingdom') {
                  return (
                    <g key={m.id} data-interactive data-drag={mode === 'edit' ? '' : undefined} onClick={() => onMarkerClick(m)} onPointerDown={(e) => startDrag(e, m.id, 'marker', { x: m.x, y: m.y })} style={{ cursor: 'pointer' }} opacity={m.discovered ? 1 : 0.5}>
                      <text x={x} y={y} textAnchor="middle" fontFamily="Cinzel" fontWeight={700} fontSize={22} letterSpacing={6} fill="#7d2b1f" opacity={0.7} stroke={sel?.id === m.id ? '#e2bd6a' : 'none'} strokeWidth={1}>{m.name.toUpperCase()}</text>
                    </g>
                  );
                }
                return (
                  <g key={m.id} transform={`translate(${x},${y})`} data-interactive data-drag={mode === 'edit' ? '' : undefined} onClick={() => onMarkerClick(m)} onPointerDown={(e) => startDrag(e, m.id, 'marker', { x: m.x, y: m.y })} style={{ cursor: mode === 'edit' ? 'move' : 'pointer' }} data-testid="map-marker" data-name={m.name}>
                    <circle r={s * 0.9} fill="transparent" />
                    <MarkerGlyph type={m.type} size={s} hidden={!m.discovered} selected={sel?.id === m.id} />
                    <text y={s * 0.5 + fs * 1.1} textAnchor="middle" fontFamily="Cinzel" fontWeight={700} fontSize={fs} fill={dark ? '#f3e7c9' : '#2e2214'} stroke={dark ? '#0e0c0a' : '#f3e7c9'} strokeWidth={fs * 0.28} paintOrder="stroke" pointerEvents="none" opacity={m.discovered ? 1 : 0.7}>{m.name}</text>
                  </g>
                );
              })}
              {partyPos && <g transform={`translate(${partyPos.x},${partyPos.y - (partyPos.onMarker ? s * 0.9 : 0)})`} data-testid="party-marker"><PartyGlyph size={s * 1.1} /></g>}
            </>
          );
        }}
      </PanZoom>

      {(newAt || editMarker) && (
        <MarkerEditor
          isWorld={isWorld}
          initial={editMarker ?? { id: uid(), type: isWorld ? 'village' : 'room', name: '', x: Math.round(newAt!.x), y: Math.round(newAt!.y), description: '', knownInfo: '', dmNotes: '', discovered: !dm }}
          isNew={!editMarker}
          onClose={() => { setNewAt(null); setEditMarker(null); }}
          onSave={(mk) => { updMap((m) => { const i = m.markers.findIndex((x) => x.id === mk.id); if (i >= 0) m.markers[i] = mk; else m.markers.push(mk); }); setSel({ kind: 'marker', id: mk.id }); }}
        />
      )}
      {editArea && <AreaEditor initial={editArea} onClose={() => setEditArea(null)} onSave={(a) => updMap((m) => { const i = m.areas.findIndex((x) => x.id === a.id); if (i >= 0) m.areas[i] = a; })} />}
      {newMapFor && <NewMapDialog onClose={() => setNewMapFor(null)} parentLocationId={newMapFor.id} defaultName={newMapFor.name} />}
    </div>
  );
}

function MarkerInfo({ m, map, onEdit, onParty, onCreateMap, onDelete }: { m: MapMarker; map: GameMap; onEdit: () => void; onParty: () => void; onCreateMap: () => void; onDelete: () => void }) {
  const c = useCampaign();
  const dm = useDm();
  const update = useUpdate();
  const I = MARKER_ICONS[m.type];
  const quests = c.quests.filter((q) => (q.locationId === m.id || (q.locationName && q.locationName === m.name)) && (dm || q.status !== 'unbekannt'));
  const npcs = c.npcs.filter((n) => (dm || n.known) && n.location && n.location.toLowerCase().includes(m.name.toLowerCase()));
  const linked = m.linkedMapId ? c.maps.find((x) => x.id === m.linkedMapId) : undefined;
  const isParty = c.party.locationId === m.id;
  return (
    <div>
      <div className="flex items-center gap-2 pr-8 text-xs uppercase tracking-wider text-parchment-200/60"><I size={14} /> {MARKER_LABELS[m.type]}</div>
      <h3 className="font-display text-xl text-gold-300" data-testid="map-info-name">{m.name}</h3>
      <div className="mt-1 flex flex-wrap gap-1">
        {m.discovered ? <Badge tone="green">Entdeckt</Badge> : <Badge tone="blue">Unentdeckt</Badge>}
        {isParty && <Badge tone="gold">Gruppe ist hier</Badge>}
      </div>
      {m.description && <p className="mt-3 font-serif text-[16px] leading-snug text-parchment-100/90">{m.description}</p>}
      {m.knownInfo && <div className="mt-3"><div className="label">Bekannte Informationen</div><p className="whitespace-pre-line text-sm text-parchment-200/80">{m.knownInfo}</p></div>}
      {quests.length > 0 && (
        <div className="mt-3"><div className="label flex items-center gap-1"><ScrollText size={12} /> Quests</div>
          <ul className="space-y-1 text-sm">{quests.map((q) => <li key={q.id}><a href="#/quests" className="text-gold-300 hover:underline">{q.title}</a> <span className="text-xs text-parchment-200/50">({QUEST_STATUS_LABELS[q.status]})</span></li>)}</ul>
        </div>
      )}
      {npcs.length > 0 && (
        <div className="mt-3"><div className="label flex items-center gap-1"><Users size={12} /> Personen</div>
          <p className="text-sm text-parchment-200/80">{npcs.map((n) => n.name).join(', ')}</p>
        </div>
      )}
      <div className="mt-3"><DmOnly>
        {m.dmNotes ? <p className="whitespace-pre-line">{m.dmNotes}</p> : <p className="text-parchment-200/50">Keine geheimen Notizen.</p>}
        <button className="btn-secondary mt-2 !min-h-[38px] w-full" onClick={() => update((d) => { const mk = d.maps.find((x) => x.id === map.id)?.markers.find((x) => x.id === m.id); if (mk) mk.discovered = !mk.discovered; })} data-testid="toggle-discovered">
          {m.discovered ? <><EyeOff size={15} /> Wieder verbergen</> : <><Eye size={15} /> Für Spieler freischalten</>}
        </button>
      </DmOnly></div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {!isParty && <button className="btn-primary col-span-2" onClick={onParty} data-testid="party-here">{map.kind === 'world' ? <><Footprints size={15} /> Hierher reisen</> : <><Footprints size={15} /> Hingehen</>}</button>}
        {linked ? <button className="btn-secondary col-span-2" onClick={() => navigate(`karten/${linked.id}`)}><ExternalLink size={15} /> {linked.name} öffnen</button> : <button className="btn-secondary col-span-2" onClick={onCreateMap}><Plus size={15} /> Detailkarte anlegen</button>}
        <button className="btn-secondary" onClick={onEdit} data-testid="marker-edit"><Pencil size={15} /> Bearbeiten</button>
        <ConfirmButton className="btn-danger" confirmText="Löschen?" onConfirm={onDelete}><Trash2 size={15} /> Löschen</ConfirmButton>
      </div>
    </div>
  );
}

function AreaInfo({ a, onEdit, onToggle, onDelete }: { a: MapArea; onEdit: () => void; onToggle: () => void; onDelete: () => void }) {
  return (
    <div>
      <div className="pr-8 text-xs uppercase tracking-wider text-parchment-200/60">{a.kind === 'corridor' ? 'Gang' : a.kind === 'secret' ? 'Geheimraum' : a.kind === 'area' ? 'Bereich' : 'Raum'}</div>
      <h3 className="font-display text-xl text-gold-300">{a.name}</h3>
      <div className="mt-1">{a.discovered ? <Badge tone="green">Entdeckt</Badge> : <Badge tone="blue">Unentdeckt</Badge>}</div>
      {a.description && <p className="mt-3 font-serif text-[16px] text-parchment-100/90">{a.description}</p>}
      <div className="mt-3"><DmOnly>
        {a.dmNotes ? <p className="whitespace-pre-line">{a.dmNotes}</p> : <p className="text-parchment-200/50">Keine geheimen Notizen.</p>}
        <button className="btn-secondary mt-2 !min-h-[38px] w-full" onClick={onToggle} data-testid="toggle-area">{a.discovered ? <><EyeOff size={15} /> Wieder verbergen</> : <><Eye size={15} /> Für Spieler aufdecken</>}</button>
      </DmOnly></div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="btn-secondary" onClick={onEdit}><Pencil size={15} /> Bearbeiten</button>
        <ConfirmButton className="btn-danger" confirmText="Löschen?" onConfirm={onDelete}><Trash2 size={15} /> Löschen</ConfirmButton>
      </div>
    </div>
  );
}

function MarkerEditor({ initial, isNew, isWorld, onClose, onSave }: { initial: MapMarker; isNew: boolean; isWorld: boolean; onClose: () => void; onSave: (m: MapMarker) => void }) {
  const c = useCampaign();
  const dm = useDm();
  const [m, setM] = useState<MapMarker>(initial);
  const types: MarkerType[] = isWorld ? WORLD_MARKER_TYPES : [...LOCAL_MARKER_TYPES, ...WORLD_MARKER_TYPES.filter((t) => t !== 'kingdom')];
  const set = <K extends keyof MapMarker>(k: K, v: MapMarker[K]) => setM((p) => ({ ...p, [k]: v }));
  return (
    <Modal open onClose={onClose} title={isNew ? 'Neue Markierung' : 'Markierung bearbeiten'} wide footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" disabled={!m.name.trim()} onClick={() => { onSave({ ...m, name: m.name.trim() }); onClose(); }} data-testid="marker-save">Speichern</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><input className="input" autoFocus value={m.name} onChange={(e) => set('name', e.target.value)} data-testid="marker-name" /></Field>
        <Field group label="Art" className="sm:col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {types.map((t) => { const I = MARKER_ICONS[t]; return <button key={t} type="button" onClick={() => set('type', t)} className={cn('chip min-h-[36px] gap-1.5', m.type === t ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/30 text-parchment-200/70')} data-testid={`marker-type-${t}`}><I size={14} /> {MARKER_LABELS[t]}</button>; })}
          </div>
        </Field>
        <Field label="Beschreibung (für alle sichtbar)" className="sm:col-span-2"><textarea className="input" rows={3} value={m.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <Field label="Bekannte Informationen" className="sm:col-span-2"><textarea className="input" rows={2} value={m.knownInfo} onChange={(e) => set('knownInfo', e.target.value)} /></Field>
        <Field label="Detailkarte">
          <select className="input" value={m.linkedMapId ?? ''} onChange={(e) => set('linkedMapId', e.target.value || undefined)}>
            <option value="">– keine –</option>
            {c.maps.filter((x) => x.kind !== 'world' && (isMapVisible(c, x, dm) || x.id === m.linkedMapId)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="X"><input className="input" inputMode="numeric" value={m.x} onChange={(e) => set('x', Number(e.target.value) || 0)} /></Field>
          <Field label="Y"><input className="input" inputMode="numeric" value={m.y} onChange={(e) => set('y', Number(e.target.value) || 0)} /></Field>
        </div>
        <div className="sm:col-span-2"><DmOnly>
          <label className="mb-2 flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-arcane-500" checked={m.discovered} onChange={(e) => set('discovered', e.target.checked)} data-testid="marker-discovered" /> Für Spieler sichtbar (entdeckt)</label>
          <textarea className="input" rows={3} placeholder="Geheime Notizen (nur Spielleiter)" value={m.dmNotes} onChange={(e) => set('dmNotes', e.target.value)} />
        </DmOnly></div>
      </div>
    </Modal>
  );
}

function AreaEditor({ initial, onClose, onSave }: { initial: MapArea; onClose: () => void; onSave: (a: MapArea) => void }) {
  const [a, setA] = useState<MapArea>(initial);
  const set = <K extends keyof MapArea>(k: K, v: MapArea[K]) => setA((p) => ({ ...p, [k]: v }));
  return (
    <Modal open onClose={onClose} title="Bereich bearbeiten" footer={<><button className="btn-ghost" onClick={onClose}>Abbrechen</button><button className="btn-primary" onClick={() => { onSave(a); onClose(); }}>Speichern</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><input className="input" value={a.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Art" className="sm:col-span-2">
          <select className="input" value={a.kind} onChange={(e) => set('kind', e.target.value as MapArea['kind'])}>
            <option value="room">Raum</option><option value="corridor">Gang</option><option value="secret">Geheimraum</option><option value="area">Bereich</option>
          </select>
        </Field>
        <Field label="Breite"><NumberInput value={a.w} min={20} max={4000} step={20} onChange={(v) => set('w', v)} compact ariaLabel="Breite" /></Field>
        <Field label="Höhe"><NumberInput value={a.h} min={20} max={4000} step={20} onChange={(v) => set('h', v)} compact ariaLabel="Höhe" /></Field>
        <Field label="Beschreibung" className="sm:col-span-2"><textarea className="input" rows={3} value={a.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <div className="sm:col-span-2"><DmOnly>
          <label className="mb-2 flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={a.discovered} onChange={(e) => set('discovered', e.target.checked)} /> Für Spieler aufgedeckt</label>
          <textarea className="input" rows={3} placeholder="Geheime Notizen (Fallen, Gegner, Schätze…)" value={a.dmNotes} onChange={(e) => set('dmNotes', e.target.value)} />
        </DmOnly></div>
      </div>
    </Modal>
  );
}

function DmMapMenu({ map }: { map: GameMap }) {
  const dm = useDm();
  const update = useUpdate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(map.name);
  if (!dm) return null;
  return (
    <>
      <button className="btn-secondary !min-h-[40px] text-arcane-400" onClick={() => setOpen(true)}><Pencil size={15} /> Karte</button>
      {open && (
        <Modal open onClose={() => setOpen(false)} title="Karte verwalten" footer={<button className="btn-primary" onClick={() => { update((d) => { const m = d.maps.find((x) => x.id === map.id); if (m) m.name = name.trim() || m.name; }); setOpen(false); }}>Speichern</button>}>
          <div className="space-y-4">
            <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-secondary" onClick={() => { update((d) => { const m = d.maps.find((x) => x.id === map.id); m?.markers.forEach((x) => (x.discovered = true)); m?.areas.forEach((x) => (x.discovered = true)); }); toast('Alles aufgedeckt.'); }}><Eye size={15} /> Alles aufdecken</button>
              <button className="btn-secondary" onClick={() => { update((d) => { const m = d.maps.find((x) => x.id === map.id); m?.areas.forEach((x) => (x.discovered = false)); m?.markers.forEach((x) => { if (x.type !== 'kingdom') x.discovered = false; }); }); toast('Alles verborgen.'); }}><EyeOff size={15} /> Alles verbergen</button>
            </div>
            {map.kind !== 'world' && (
              <ConfirmButton className="btn-danger w-full" confirmText="Karte endgültig löschen?" onConfirm={() => { update((d) => { d.maps = d.maps.filter((x) => x.id !== map.id); d.maps.forEach((m) => m.markers.forEach((mk) => { if (mk.linkedMapId === map.id) mk.linkedMapId = undefined; })); if (d.party.mapId === map.id) { const w = d.maps.find((m) => m.id === d.activeWorldMapId)!; d.party = { mapId: w.id, x: w.width / 2, y: w.height / 2 }; } }); setOpen(false); navigate('karte'); }}><Trash2 size={15} /> Karte löschen</ConfirmButton>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
