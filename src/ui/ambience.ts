// Welche Geräuschkulisse passt gerade? Ort, Tageszeit und Wetter entscheiden.
import type { Campaign } from '../core/types';
import type { Ambience } from './sound';
import { dayPart, weather } from '../core/time';

export function ambienceFor(c: Campaign): Ambience {
  if (c.combat?.started) return 'kampf';
  const map = c.maps.find((m) => m.id === c.party.mapId);
  const mk = c.maps.flatMap((m) => m.markers).find((m) => m.id === c.party.locationId);
  const where = `${map?.name ?? ''} ${mk?.name ?? ''}`.toLowerCase();
  if (/taverne|krug|schänke|gasthaus/.test(where)) return 'taverne';
  if (map?.kind === 'dungeon' || mk?.type === 'dungeon' || /höhle|grab|mine|binge|keller/.test(where)) return 'hoehle';
  const w = weather(c);
  if (w === 'gewitter') return 'gewitter';
  if (w === 'regen') return 'regen';
  if (/friedhof|ruine|moor/.test(where) || mk?.type === 'ruin') return 'friedhof';
  if (mk?.type === 'mountain' || /berg|gebirge|kloster|turm/.test(where)) return 'berge';
  if (mk?.type === 'city' || mk?.type === 'village' || map?.kind === 'local') return dayPart(c.time) === 'nacht' ? 'nachtwald' : 'dorf';
  return dayPart(c.time) === 'nacht' ? 'nachtwald' : 'wald';
}
