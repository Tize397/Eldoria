import { Castle, House, Trees, MountainSnow, Waves, Droplet, Landmark, Skull, Sparkles, Crown, Square, DoorClosed, TriangleAlert, KeyRound, Gem, User, Swords, StickyNote, type LucideIcon } from 'lucide-react';
import type { MarkerType } from '../../core/types';

export const MARKER_ICONS: Record<MarkerType, LucideIcon> = {
  kingdom: Crown, city: Castle, village: House, forest: Trees, mountain: MountainSnow, river: Waves, lake: Droplet,
  ruin: Landmark, dungeon: Skull, special: Sparkles, room: Square, door: DoorClosed, trap: TriangleAlert, secret: KeyRound,
  treasure: Gem, npc: User, enemy: Swords, note: StickyNote,
};

export const MARKER_COLORS: Record<MarkerType, string> = {
  kingdom: '#7d5a24', city: '#7d2b1f', village: '#8a5a2b', forest: '#3f5527', mountain: '#4a3f38', river: '#3f6a72', lake: '#3f6a72',
  ruin: '#5b4527', dungeon: '#2e2214', special: '#5a3f8c', room: '#5b4527', door: '#8a5a2b', trap: '#a3301f', secret: '#5a3f8c',
  treasure: '#a67a32', npc: '#3f6a72', enemy: '#a3301f', note: '#5b4527',
};

/** Ortsmarke in Kartenkoordinaten. `size` ist bereits an den Zoom angepasst. */
export function MarkerGlyph({ type, size, hidden, selected }: { type: MarkerType; size: number; hidden?: boolean; selected?: boolean }) {
  const I = MARKER_ICONS[type];
  const r = size / 2;
  return (
    <g opacity={hidden ? 0.55 : 1}>
      {selected && <circle r={r * 1.55} fill="none" stroke="#e2bd6a" strokeWidth={size * 0.12} />}
      <circle r={r} fill="#f3e7c9" stroke={MARKER_COLORS[type]} strokeWidth={size * 0.09} strokeDasharray={hidden ? `${size * 0.18} ${size * 0.12}` : undefined} />
      <I x={-r * 0.62} y={-r * 0.62} width={r * 1.24} height={r * 1.24} color={MARKER_COLORS[type]} strokeWidth={2.2} />
    </g>
  );
}

export function PartyGlyph({ size }: { size: number }) {
  return (
    <g pointerEvents="none">
      <circle r={size * 0.6} fill="none" stroke="#e2bd6a" strokeWidth={size * 0.08}>
        <animate attributeName="r" from={size * 0.5} to={size * 1.4} dur="2s" repeatCount="indefinite" />
        <animate attributeName="opacity" from="0.9" to="0" dur="2s" repeatCount="indefinite" />
      </circle>
      <g transform={`translate(0,${-size * 0.15})`}>
        <line x1={-size * 0.3} y1={size * 0.55} x2={-size * 0.3} y2={-size * 0.9} stroke="#2e2214" strokeWidth={size * 0.09} strokeLinecap="round" />
        <path d={`M${-size * 0.3},${-size * 0.9} L${size * 0.55},${-size * 0.65} L${-size * 0.3},${-size * 0.35}Z`} fill="#c2412f" stroke="#2e2214" strokeWidth={size * 0.05} />
      </g>
      <circle r={size * 0.16} fill="#e2bd6a" stroke="#2e2214" strokeWidth={size * 0.05} />
    </g>
  );
}
