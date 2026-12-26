import { useCallback, useEffect, useLayoutEffect, useImperativeHandle, useRef, useState, forwardRef, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ZoomIn, ZoomOut, Maximize } from 'lucide-react';

export interface View { x: number; y: number; w: number; h: number }
export interface PanZoomHandle { zoom: (f: number) => void; fit: () => void; centerOn: (x: number, y: number, zoomW?: number) => void; toSvg: (clientX: number, clientY: number) => { x: number; y: number } }

interface Props {
  width: number;
  height: number;
  children: (k: number) => ReactNode; // k = aktueller Maßstab (sichtbare Breite / Kartenbreite)
  onTap?: (pt: { x: number; y: number }) => void;
  className?: string;
  minZoomW?: number;
  overlay?: ReactNode;
  focus?: { x: number; y: number }; // Startpunkt im Hochformat (z. B. Position der Gruppe)
  fit?: 'auto' | 'contain'; // 'contain' zeigt immer die ganze Fläche (z. B. Kampfraster)
  hideControls?: boolean; // Zoomknöpfe nicht über die Fläche legen (z. B. Kampfraster: Knöpfe in der Werkzeugleiste)
}

/**
 * Zoom- und verschiebbare SVG-Fläche. Funktioniert mit Maus (Ziehen, Mausrad),
 * Touch (ein Finger verschieben, zwei Finger zoomen) und Tasten (+/−).
 */
export const PanZoom = forwardRef<PanZoomHandle, Props>(function PanZoom({ width, height, children, onTap, className, minZoomW, overlay, focus, fit: fitMode = 'auto', hideControls }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, w: width, h: height });
  const viewRef = useRef(view);
  viewRef.current = view;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startX: number; startY: number; moved: boolean; lastDist?: number; lastMid?: { x: number; y: number } } | null>(null);

  const apply = useCallback((v: View) => {
    const minW = minZoomW ?? width / 10;
    const maxW = width * 1.6;
    let w = Math.min(maxW, Math.max(minW, v.w));
    const f = w / v.w;
    let h = v.h * f;
    let x = v.x + (v.w - w) / 2;
    let y = v.y + (v.h - h) / 2;
    if (f === 1) { x = v.x; y = v.y; w = v.w; h = v.h; }
    // nicht komplett aus dem Bild schieben
    x = Math.min(width - w * 0.2, Math.max(-w * 0.8, x));
    y = Math.min(height - h * 0.2, Math.max(-h * 0.8, y));
    setView({ x, y, w, h });
  }, [width, height, minZoomW]);

  const metrics = useCallback(() => {
    const r = box.current!.getBoundingClientRect();
    const v = viewRef.current;
    const scale = Math.max(v.w / r.width, v.h / r.height);
    const offX = (r.width * scale - v.w) / 2;
    const offY = (r.height * scale - v.h) / 2;
    return { r, v, scale, offX, offY };
  }, []);

  const toSvg = useCallback((cx: number, cy: number) => {
    const { r, v, scale, offX, offY } = metrics();
    return { x: v.x - offX + (cx - r.left) * scale, y: v.y - offY + (cy - r.top) * scale };
  }, [metrics]);

  const zoomAt = useCallback((cx: number, cy: number, f: number) => {
    const p = toSvg(cx, cy);
    const v = viewRef.current;
    const minW = minZoomW ?? width / 10;
    const nf = Math.min(width * 1.6, Math.max(minW, v.w * f)) / v.w;
    apply({ x: p.x - (p.x - v.x) * nf, y: p.y - (p.y - v.y) * nf, w: v.w * nf, h: v.h * nf });
  }, [toSvg, apply, width, minZoomW]);

  const fit = useCallback(() => setView({ x: 0, y: 0, w: width, h: height }), [width, height]);
  const centerOn = useCallback((x: number, y: number, zoomW?: number) => {
    const w = zoomW ?? viewRef.current.w;
    const h = (w / width) * height;
    apply({ x: x - w / 2, y: y - h / 2, w, h });
  }, [apply, width, height]);
  const zoom = useCallback((f: number) => { const r = box.current!.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, f); }, [zoomAt]);
  useImperativeHandle(ref, () => ({ zoom, fit, centerOn, toSvg }), [zoom, fit, centerOn, toSvg]);
  // Startansicht: im Querformat ganze Karte, im Hochformat (Smartphone) kartenhoch und auf den Fokus zentriert
  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect();
    if (fitMode === 'auto' && r && r.width > 0 && r.height / r.width > (height / width) * 1.15) {
      const w = Math.min(width, height * (r.width / r.height));
      const cx = focus?.x ?? width / 2;
      setView({ x: Math.max(0, Math.min(width - w, cx - w / 2)), y: 0, w, h: height });
    } else setView({ x: 0, y: 0, w: width, h: height });
  }, [width, height]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mausrad (non-passive, damit die Seite nicht scrollt)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const h = (e: WheelEvent) => {
      e.preventDefault();
      const f = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      zoomAt(e.clientX, e.clientY, f);
    };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('[data-drag]')) return; // Markierungen ziehen sich selbst
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { startX: e.clientX, startY: e.clientY, moved: false };
    else if (gesture.current) {
      gesture.current.moved = true;
      gesture.current.lastDist = undefined;
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !gesture.current) return;
    const g = gesture.current;
    if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 6) {
      g.moved = true;
      box.current?.setPointerCapture(e.pointerId);
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!g.moved) return;
    if (pointers.current.size === 1) {
      const { scale } = metrics();
      const v = viewRef.current;
      apply({ ...v, x: v.x - (e.clientX - prev.x) * scale, y: v.y - (e.clientY - prev.y) * scale });
    } else if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (g.lastDist && g.lastMid) {
        const { scale } = metrics();
        const v = viewRef.current;
        const panned = { ...v, x: v.x - (mid.x - g.lastMid.x) * scale, y: v.y - (mid.y - g.lastMid.y) * scale };
        viewRef.current = panned;
        zoomAt(mid.x, mid.y, g.lastDist / dist);
      }
      g.lastDist = dist;
      g.lastMid = mid;
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    const wasTap = g && !g.moved && pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
    else if (g) { g.lastDist = undefined; g.lastMid = undefined; }
    if (wasTap && onTap && !(e.target as Element).closest('[data-interactive]')) onTap(toSvg(e.clientX, e.clientY));
  };

  const k = view.w / width;
  return (
    <div className={`relative overflow-hidden ${className ?? ''}`}>
      <div
        ref={box}
        className="h-full w-full touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        tabIndex={0}
        role="application"
        aria-label="Karte – ziehen zum Verschieben, Mausrad oder zwei Finger zum Zoomen"
        onKeyDown={(e) => {
          const r = box.current!.getBoundingClientRect();
          if (e.key === '+' || e.key === '=') zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.8);
          if (e.key === '-') zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.25);
          const step = viewRef.current.w * 0.1;
          if (e.key === 'ArrowLeft') apply({ ...viewRef.current, x: viewRef.current.x - step });
          if (e.key === 'ArrowRight') apply({ ...viewRef.current, x: viewRef.current.x + step });
          if (e.key === 'ArrowUp') apply({ ...viewRef.current, y: viewRef.current.y - step });
          if (e.key === 'ArrowDown') apply({ ...viewRef.current, y: viewRef.current.y + step });
        }}
      >
        <svg className="h-full w-full" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet">
          {children(k)}
        </svg>
      </div>
      {!hideControls && <div className="absolute right-3 top-3 flex flex-col gap-1.5">
        {[{ I: ZoomIn, f: 0.7, l: 'Hineinzoomen' }, { I: ZoomOut, f: 1.4, l: 'Herauszoomen' }].map(({ I, f, l }) => (
          <button key={l} className="btn-icon bg-ink-900/85 backdrop-blur" aria-label={l} onClick={() => { const r = box.current!.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, f); }}><I size={18} /></button>
        ))}
        <button className="btn-icon bg-ink-900/85 backdrop-blur" aria-label="Ganze Karte zeigen" onClick={fit}><Maximize size={17} /></button>
      </div>}
      {overlay}
    </div>
  );
});

// ---------- Rasterisierte Hintergründe (einmal gezeichnet → flüssiges Zoomen auch auf Smartphones) ----------
const rasterCache = new Map<string, string>();

export function RasterLayer({ id, width, height, children, scale = 2 }: { id: string; width: number; height: number; children: ReactNode; scale?: number }) {
  const [url, setUrl] = useState<string | undefined>(() => rasterCache.get(id));
  useEffect(() => {
    if (rasterCache.has(id)) { setUrl(rasterCache.get(id)); return; }
    let cancelled = false;
    const run = async () => {
      try {
        const markup = renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>{children}</svg>);
        const svgUrl = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
        const img = new Image();
        await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('svg')); img.src = svgUrl; });
        const s = Math.min(scale, 4096 / Math.max(width, height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(width * s);
        cv.height = Math.round(height * s);
        cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(svgUrl);
        const blob: Blob | null = await new Promise((res) => cv.toBlob(res, 'image/png'));
        if (!blob) throw new Error('blob');
        const out = URL.createObjectURL(blob);
        rasterCache.set(id, out);
        if (!cancelled) setUrl(out);
      } catch {
        /* Fallback: Live-SVG bleibt sichtbar */
      }
    };
    const t = setTimeout(run, 30);
    return () => { cancelled = true; clearTimeout(t); };
  }, [id, width, height, scale]); // eslint-disable-line react-hooks/exhaustive-deps
  if (url) return <image href={url} x={0} y={0} width={width} height={height} preserveAspectRatio="none" />;
  return <g>{children}</g>;
}
