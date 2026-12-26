// Porträts für Personen: aus hinterlegtem Aussehen – oder, wenn keins da ist, passend zu Name und Beschreibung.
import type { Appearance, Character, Npc } from '../types';
import { defaultAppearance } from '../equipment';
import { CATALOG_BY_ID, itemFromCatalog } from '../catalog';
import { emptyCharacter } from '../srd';

const hash = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const SKINS = ['#f1d2b6', '#e8b98f', '#d9a77e', '#c08a63', '#9a6a4a', '#6e4a34'];
const HAIRS = ['#1f1a14', '#3b2a1c', '#5a3a22', '#8a5a2b', '#b5562a', '#c9a24a'];
const SHIRTS = ['#7a6a4f', '#4a4238', '#6b2a22', '#2f4a6b', '#3f5527', '#5b3e28', '#8c7a5a', '#6e5a7a'];

export function guessLook(n: Pick<Npc, 'name' | 'description'>): Appearance {
  const t = `${n.name} ${n.description}`.toLowerCase();
  const h = hash(n.name);
  const pick = <T,>(a: readonly T[], k: number) => a[(h >>> k) % a.length];
  const race = /zwerg/.test(t) ? 'Zwerg' : /elf|dryade/.test(t) ? 'Elf' : /halbling/.test(t) ? 'Halbling' : /gnom/.test(t) ? 'Gnom' : /ork|goblin/.test(t) ? 'Halbork' : /tiefling/.test(t) ? 'Tiefling' : 'Mensch';
  const a = defaultAppearance(race);
  const woman = /\b(frau|sie|wirtin|dame|mädchen|königin|priesterin|händlerin|tochter|mutter|witwe|hexe|bäuerin|magd|ihre?)\b|in\b(?=.*\bihr)/.test(t);
  a.shirtColor = pick(SHIRTS, 3);
  if (race === 'Mensch') { a.skin = pick(SKINS, 5); a.hairColor = pick(HAIRS, 8); }
  a.hair = woman ? pick(['lang', 'zopf', 'dutt', 'locken'] as const, 11) : race === 'Mensch' ? pick(['kurz', 'wild', 'glatze', 'kurz', 'locken'] as const, 11) : a.hair;
  if (!woman && race === 'Mensch') a.beard = pick(['keiner', 'stoppeln', 'kinnbart', 'vollbart', 'schnurrbart'] as const, 14);
  if (/alt|greis|weißhaarig|weise|großvater|großmutter/.test(t)) a.hairColor = '#d9d4c7';
  if (/narbe/.test(t)) a.scar = true;
  if (/glatz|kahl/.test(t)) a.hair = 'glatze';
  if (/bart/.test(t) && !woman && a.beard === 'keiner') a.beard = 'vollbart';
  if (/grimmig|finster|düster|streng/.test(t)) a.expression = 'grimmig';
  if (/freundlich|lach|lächel|fröhlich/.test(t)) a.expression = 'laecheln';
  return a;
}

/** Person als Figur: trägt nur, was für das Porträt hinterlegt ist. */
export function npcFigure(n: Npc): Character {
  const items = (n.wears ?? []).map((id) => CATALOG_BY_ID[id]).filter(Boolean).map((e) => ({ ...itemFromCatalog(e), equipped: true }));
  return { ...emptyCharacter(), id: n.id, name: n.name, race: 'Mensch', appearance: n.look ?? guessLook(n), inventory: items };
}
