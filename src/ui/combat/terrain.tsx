// Zeichnet Geländefelder der Kampfarenen als kleine SVG-Symbole (Baum, Fels, Fass …).
import { memo } from 'react';
import type { Combat } from '../../core/types';
import { TERRAIN, type Terrain, type ArenaDef } from '../../core/arenas';

export function TerrainGlyph({ t, x, y, s }: { t: Terrain | undefined; x: number; y: number; s: number }) {
  const cx = x + s / 2, cy = y + s / 2, k = s / 50;
  switch (t) {
    case 'baum': return <g><circle cx={cx + 3 * k} cy={cy + 4 * k} r={20 * k} fill="#0f150b" opacity={0.5} /><circle cx={cx} cy={cy} r={20 * k} fill="#2f5a25" stroke="#1a3314" strokeWidth={2 * k} /><circle cx={cx - 6 * k} cy={cy - 5 * k} r={9 * k} fill="#3f7330" /><circle cx={cx + 7 * k} cy={cy + 4 * k} r={7 * k} fill="#356628" /></g>;
    case 'busch': return <g opacity={0.9}><circle cx={cx - 8 * k} cy={cy + 4 * k} r={9 * k} fill="#46703a" /><circle cx={cx + 7 * k} cy={cy + 2 * k} r={10 * k} fill="#3d6532" /><circle cx={cx} cy={cy - 7 * k} r={9 * k} fill="#55823f" /></g>;
    case 'fels': return <g><polygon points={`${x + 7 * k},${y + 38 * k} ${x + 12 * k},${y + 14 * k} ${x + 27 * k},${y + 7 * k} ${x + 42 * k},${y + 17 * k} ${x + 44 * k},${y + 38 * k} ${x + 25 * k},${y + 45 * k}`} fill="#6b6459" stroke="#3a352e" strokeWidth={2 * k} /><path d={`M${x + 14 * k} ${y + 18 * k}L${x + 26 * k} ${y + 24 * k}L${x + 40 * k} ${y + 20 * k}`} stroke="#8a8274" strokeWidth={2 * k} fill="none" /></g>;
    case 'wasser': return <g><rect x={x} y={y} width={s} height={s} fill="#24485e" /><path d={`M${x + 6 * k} ${cy - 6 * k}q${6 * k} ${-5 * k} ${12 * k} 0t${12 * k} 0t${12 * k} 0M${x + 6 * k} ${cy + 8 * k}q${6 * k} ${-5 * k} ${12 * k} 0t${12 * k} 0t${12 * k} 0`} stroke="#5d8fa8" strokeWidth={2 * k} fill="none" opacity={0.8} /></g>;
    case 'wand': return <g><rect x={x} y={y} width={s} height={s} fill="#4a443d" /><path d={`M${x} ${y + s / 3}H${x + s}M${x} ${y + (2 * s) / 3}H${x + s}M${x + s / 2} ${y}V${y + s / 3}M${x + s / 4} ${y + s / 3}V${y + (2 * s) / 3}M${x + (3 * s) / 4} ${y + s / 3}V${y + (2 * s) / 3}M${x + s / 2} ${y + (2 * s) / 3}V${y + s}`} stroke="#2e2a25" strokeWidth={2 * k} /></g>;
    case 'tisch': return <g><rect x={x + 6 * k} y={y + 10 * k} width={38 * k} height={30 * k} rx={3 * k} fill="#7a5532" stroke="#4a3220" strokeWidth={2 * k} /><path d={`M${x + 8 * k} ${y + 20 * k}H${x + 42 * k}M${x + 8 * k} ${y + 30 * k}H${x + 42 * k}`} stroke="#5f4126" strokeWidth={1.2 * k} /></g>;
    case 'fass': return <g><circle cx={cx} cy={cy} r={15 * k} fill="#80582f" stroke="#3e2a17" strokeWidth={2 * k} /><circle cx={cx} cy={cy} r={10 * k} fill="none" stroke="#3e2a17" strokeWidth={1.5 * k} /><circle cx={cx} cy={cy} r={3 * k} fill="#3e2a17" /></g>;
    case 'kiste': return <g><rect x={x + 9 * k} y={y + 9 * k} width={32 * k} height={32 * k} fill="#8b6a3e" stroke="#4a3520" strokeWidth={2 * k} /><path d={`M${x + 9 * k} ${y + 9 * k}L${x + 41 * k} ${y + 41 * k}M${x + 41 * k} ${y + 9 * k}L${x + 9 * k} ${y + 41 * k}`} stroke="#4a3520" strokeWidth={2 * k} /></g>;
    case 'saeule': return <g><circle cx={cx} cy={cy} r={16 * k} fill="#8c857a" stroke="#4d4840" strokeWidth={2 * k} /><circle cx={cx} cy={cy} r={11 * k} fill="none" stroke="#a69f93" strokeWidth={1.5 * k} /></g>;
    case 'grab': return <g><path d={`M${x + 14 * k} ${y + 42 * k}V${y + 18 * k}a${11 * k} ${11 * k} 0 0 1 ${22 * k} 0V${y + 42 * k}Z`} fill="#77736b" stroke="#3f3c37" strokeWidth={2 * k} /><path d={`M${cx} ${y + 16 * k}V${y + 30 * k}M${cx - 5 * k} ${y + 21 * k}H${cx + 5 * k}`} stroke="#4f4b45" strokeWidth={2 * k} /></g>;
    case 'feuer': return <g><circle cx={cx} cy={cy + 6 * k} r={14 * k} fill="#3a2a1c" /><path d={`M${cx} ${y + 8 * k}c${8 * k} ${10 * k} ${12 * k} ${16 * k} ${6 * k} ${26 * k}c${-3 * k} ${4 * k} ${-9 * k} ${4 * k} ${-12 * k} 0c${-6 * k} ${-8 * k} ${-2 * k} ${-14 * k} ${6 * k} ${-26 * k}z`} fill="#e07a2c" /><path d={`M${cx} ${y + 20 * k}c${4 * k} ${5 * k} ${5 * k} ${9 * k} ${2 * k} ${13 * k}c${-2 * k} ${2 * k} ${-5 * k} ${2 * k} ${-6 * k} 0c${-2 * k} ${-4 * k} 0 ${-8 * k} ${4 * k} ${-13 * k}z`} fill="#f5c84a" /></g>;
    case 'zelt': return <g><polygon points={`${cx},${y + 5 * k} ${x + 45 * k},${y + 44 * k} ${x + 5 * k},${y + 44 * k}`} fill="#8a7650" stroke="#4d3f27" strokeWidth={2 * k} /><path d={`M${cx} ${y + 5 * k}V${y + 44 * k}`} stroke="#4d3f27" strokeWidth={2 * k} /></g>;
    case 'stand': return <g><rect x={x + 4 * k} y={y + 8 * k} width={42 * k} height={34 * k} fill="#6e4d2c" stroke="#3e2a17" strokeWidth={2 * k} />{[0, 1, 2, 3].map((i) => <rect key={i} x={x + (4 + i * 10.5) * k} y={y + 8 * k} width={5.25 * k} height={34 * k} fill="#a8443a" opacity={0.85} />)}</g>;
    case 'brunnen': return <g><circle cx={cx} cy={cy} r={18 * k} fill="#77706a" stroke="#3f3a35" strokeWidth={2 * k} /><circle cx={cx} cy={cy} r={11 * k} fill="#2b5570" /></g>;
    case 'altar': return <g><rect x={x + 7 * k} y={y + 14 * k} width={36 * k} height={22 * k} fill="#9a9184" stroke="#4d4840" strokeWidth={2 * k} /><rect x={x + 18 * k} y={y + 19 * k} width={14 * k} height={12 * k} fill="#c99a45" /></g>;
    case 'gitter': return <g><rect x={x} y={y} width={s} height={s} fill="rgba(0,0,0,0.25)" />{[1, 2, 3, 4].map((i) => <path key={i} d={`M${x + (i * s) / 5} ${y}V${y + s}`} stroke="#8b8a86" strokeWidth={2.5 * k} />)}<path d={`M${x} ${y + s / 2}H${x + s}`} stroke="#8b8a86" strokeWidth={2 * k} /></g>;
    case 'statue': return <g><rect x={x + 10 * k} y={y + 10 * k} width={30 * k} height={30 * k} fill="#6d6860" stroke="#3f3c37" strokeWidth={2 * k} /><circle cx={cx} cy={cy - 4 * k} r={6 * k} fill="#a39d92" /><path d={`M${cx - 8 * k} ${cy + 11 * k}q${8 * k} ${-14 * k} ${16 * k} 0`} fill="#a39d92" /></g>;
    case 'erz': return <g><polygon points={`${x + 6 * k},${y + 42 * k} ${x + 16 * k},${y + 18 * k} ${x + 30 * k},${y + 12 * k} ${x + 44 * k},${y + 42 * k}`} fill="#5a4a3b" stroke="#2f261d" strokeWidth={2 * k} /><circle cx={x + 22 * k} cy={y + 30 * k} r={3 * k} fill="#d7b050" /><circle cx={x + 32 * k} cy={y + 36 * k} r={2.5 * k} fill="#d7b050" /><circle cx={x + 27 * k} cy={y + 22 * k} r={2 * k} fill="#a9c4d6" /></g>;
    case 'boot': return <g><path d={`M${x + 4 * k} ${cy}q${21 * k} ${-26 * k} ${42 * k} 0q${-21 * k} ${26 * k} ${-42 * k} 0z`} fill="#6e4b2b" stroke="#3a2715" strokeWidth={2 * k} /><path d={`M${x + 14 * k} ${cy}H${x + 36 * k}`} stroke="#3a2715" strokeWidth={1.5 * k} /></g>;
    default: return <g><rect x={x} y={y} width={s} height={s} fill="#4d4135" /><path d={`M${x} ${y + s}L${x + s} ${y}`} stroke="#2c251e" strokeWidth={3 * k} /></g>;
  }
}

export const TerrainLayer = memo(function TerrainLayer({ cb, cell }: { cb: Pick<Combat, 'obstacles'>; cell: number }) {
  return <>{cb.obstacles.map((o) => <TerrainGlyph key={`${o.x},${o.y}`} t={o.t as Terrain | undefined} x={o.x * cell} y={o.y * cell} s={cell} />)}</>;
});

/** Legende der in einer Arena vorkommenden Geländearten. */
export function TerrainLegend({ cb }: { cb: Pick<Combat, 'obstacles'> }) {
  const types = [...new Set(cb.obstacles.map((o) => o.t as Terrain | undefined))];
  if (!types.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-parchment-200/65" data-testid="terrain-legend">
      {types.map((t) => (
        <span key={t ?? 'x'} className="flex items-center gap-1" title={t ? TERRAIN[t].hint : 'Blockiert'}>
          <svg width={16} height={16} viewBox="0 0 50 50" aria-hidden><TerrainGlyph t={t} x={0} y={0} s={50} /></svg>
          {t ? `${TERRAIN[t].label}${TERRAIN[t].blocks ? '' : ' (begehbar)'}` : 'Hindernis'}
        </span>
      ))}
    </div>
  );
}

/** Kleine Vorschau einer Arena (für die Auswahl). */
export function ArenaPreview({ a, className }: { a: ArenaDef; className?: string }) {
  const s = 10;
  return (
    <svg viewBox={`0 0 ${a.cols * s} ${a.rows * s}`} className={className} aria-hidden>
      <rect width={a.cols * s} height={a.rows * s} fill={a.ground} />
      {a.cells.map((c) => <TerrainGlyph key={`${c.x},${c.y}`} t={c.t} x={c.x * s} y={c.y * s} s={s} />)}
      <rect x={a.heroCols[0] * s} y={0} width={(a.heroCols[1] - a.heroCols[0] + 1) * s} height={a.rows * s} fill="#c99a45" opacity={0.15} />
      <rect x={a.enemyCols[0] * s} y={0} width={(a.enemyCols[1] - a.enemyCols[0] + 1) * s} height={a.rows * s} fill="#c2412f" opacity={0.15} />
    </svg>
  );
}
