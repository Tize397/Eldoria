import type { Character } from '../types';
import { gearVisuals, resolveBuild, resolveEars } from '../equipment';
import { renderAvatar, type Look, type RenderOptions } from './render';

export { renderAvatar } from './render';
export type { Look, Crop } from './render';

export function lookOf(c: Character): Look {
  const a = c.appearance;
  return { ...a, build: resolveBuild(c), ears: resolveEars(c) };
}

/** Figur eines Charakters – vollständig aus Aussehen + Inventar abgeleitet. */
export function renderCharacter(c: Character, opts: Omit<RenderOptions, 'state'> & { noState?: boolean } = {}): string {
  const state = opts.noState ? {} : { down: c.hp <= 0, invisible: c.conditions.includes('Unsichtbar'), poisoned: c.conditions.includes('Vergiftet') };
  return renderAvatar(lookOf(c), gearVisuals(c), { ...opts, state });
}
