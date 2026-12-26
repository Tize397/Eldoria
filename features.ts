// Fähigkeiten mit begrenzten Einsätzen. Die App zählt mit; Rasten füllen sie wieder auf.
import type { Character } from './types';
import { abilityMod } from './rules';

export interface FeatureUse { max: (c: Character) => number; rest: 'kurz' | 'lang'; cost: 'aktion' | 'bonus' | 'automatisch' | 'rast'; hint: string; pool?: boolean }

export const FEATURE_USES: Record<string, FeatureUse> = {
  'Durchschnaufen': { max: () => 1, rest: 'kurz', cost: 'bonus', hint: 'Heilt 1W10 + Stufe.' },
  'Tatendrang': { max: () => 1, rest: 'kurz', cost: 'automatisch', hint: 'Sofort eine weitere Aktion.' },
  'Kampfrausch': { max: (c) => (c.level >= 6 ? 4 : c.level >= 3 ? 3 : 2), rest: 'lang', cost: 'bonus', hint: '+2 Schaden im Nahkampf, halber Schaden durch Waffen – bis zum Kampfende.' },
  'Handauflegen': { max: (c) => 5 * c.level, rest: 'lang', cost: 'aktion', hint: 'Heilt aus dem Vorrat.', pool: true },
  'Göttliches Niederstrecken': { max: () => 99, rest: 'lang', cost: 'automatisch', hint: 'Nach einem Nahkampftreffer: Zauberplatz für +2W8 gleißenden Schaden.' },
  'Arkane Erholung': { max: () => 1, rest: 'lang', cost: 'rast', hint: 'Bei einer kurzen Rast Zauberplätze zurückgewinnen.' },
  'Bardische Inspiration': { max: (c) => Math.max(1, abilityMod(c.abilities.cha)), rest: 'lang', cost: 'bonus', hint: 'Ein Verbündeter bekommt +1W6 auf seinen nächsten Angriff.' },
  'Odemwaffe': { max: () => 1, rest: 'kurz', cost: 'aktion', hint: '2W6 Schaden im 4,5-m-Kegel, GES-Rettungswurf halbiert.' },
  'Unerbittliche Ausdauer': { max: () => 1, rest: 'lang', cost: 'automatisch', hint: 'Statt auf 0 fällt der Held auf 1 TP.' },
};

export const hasFeature = (c: Character, name: string) => c.classFeatures.some((f) => f.name === name) || c.traits.some((f) => f.name === name);

export function usesLeft(c: Character, name: string): number {
  const f = FEATURE_USES[name];
  if (!f || !hasFeature(c, name)) return 0;
  return Math.max(0, f.max(c) - (c.featureUses?.[name] ?? 0));
}

export function spendUse(c: Character, name: string, n = 1) {
  c.featureUses = { ...(c.featureUses ?? {}), [name]: (c.featureUses?.[name] ?? 0) + n };
}

export function refreshUses(c: Character, rest: 'kurz' | 'lang') {
  const next: Record<string, number> = {};
  Object.entries(c.featureUses ?? {}).forEach(([k, v]) => { const f = FEATURE_USES[k]; if (f && rest === 'kurz' && f.rest === 'lang') next[k] = v; });
  c.featureUses = next;
}
