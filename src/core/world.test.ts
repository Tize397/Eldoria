import { beforeEach, describe, it, expect } from 'vitest';
import { buildCharacter, CLASSES, suggestedAbilities } from './srd';
import { createSeedCampaign } from './seed';
import { evaluateChanges, parseChangeFile, applyChanges } from './changes';
import { buildDmSummary } from './summary';
import { advance, dateParts, formatDate, moon, parseDate, START_TIME } from './time';
import { planTrip, travelEvent, campEvent } from './travel';
import { applyLevelUp, learnable, slotsFor } from './progression';
import { litForHeroes, sightLine, areaCells } from './tactics';
import { createCombat, rateThreat, scaleEnemies, threat, visibleEncounters, ENCOUNTERS } from './encounters';
import { npcFigure } from './avatar/npc';
import { renderCharacter } from './avatar';
import { migrate } from './migrate';
import type { Campaign, CombatUnit } from './types';
import { useStore } from '../state/store';
import * as cb from '../state/combat';
import * as world from '../state/world';

const hero = (name: string, cls: string, race = 'Mensch') => buildCharacter({ name, player: '', race, className: cls, base: suggestedAbilities(CLASSES.find((x) => x.name === cls)!), skills: [], background: '', backstory: '' });
function camp(): Campaign { const c = createSeedCampaign(); c.characters.push(hero('Kael', 'Kämpfer'), hero('Lyra', 'Magier', 'Elf')); return c; }
const S = () => useStore.getState().campaign;
beforeEach(() => { useStore.setState({ campaign: camp(), dmMode: false }); });
const parse = (changes: unknown[]) => parseChangeFile(JSON.stringify({ format: 'eldoria-changes', version: 1, changes }));

describe('Zeit und Uhren', () => {
  it('Datum lässt sich schreiben und wieder lesen; Vollmond in der Monatsmitte', () => {
    expect(parseDate(formatDate(START_TIME), START_TIME)).toBe(START_TIME.day);
    const full = Array.from({ length: 30 }, (_, i) => i).filter((d) => moon({ day: START_TIME.day + d, hour: 12 }).toFull === 0);
    expect(full.length).toBe(1);
  });
  it('Fackel brennt herunter, Mitternacht wechselt den Tag', () => {
    const c = camp(); c.light = { kind: 'Fackel', hoursLeft: 1 };
    const ev = advance(c, 8);
    expect(c.light).toBeNull();
    expect(ev.map((e) => e.kind)).toEqual(expect.arrayContaining(['licht', 'tag']));
    expect(c.time.day).toBe(START_TIME.day + 1);
    expect(c.ingameDate).toBe(formatDate(c.time));
  });
  it('das Ritual vollendet sich nur bei Vollmond und genau einmal', () => {
    const c = camp(); const k = c.clocks.find((x) => x.finaleAtFullMoon)!;
    let done = -1;
    for (let i = 0; i < 120 && done < 0; i++) { advance(c, 24); if (k.filled === k.segments) done = c.time.day; }
    expect(done).toBeGreaterThan(0);
    expect(dateParts({ day: done, hour: 0 }).day).toBe(15);
    advance(c, 24 * 40); expect(k.filled).toBe(k.segments);
  });
});

describe('Reisen und Rasten', () => {
  it('vorsichtig dauert länger als eilig; lange Wege brauchen Lager und Rationen', () => {
    const c = camp();
    const w = c.maps.find((m) => m.kind === 'world')!;
    const far = [...w.markers].sort((a, b) => planTrip(c, b, 'normal').km - planTrip(c, a, 'normal').km)[0];
    expect(planTrip(c, far, 'vorsichtig').hours).toBeGreaterThan(planTrip(c, far, 'eilig').hours);
    const p = planTrip(c, far, 'normal'); expect(p.camps).toBeGreaterThan(0); expect(p.rations).toBeGreaterThan(0);
  });
  it('Reise kostet Zeit, Ereignisse halten höchstens auf, am Ende kommt man an', () => {
    const w = S().maps.find((m) => m.kind === 'world')!;
    const to = w.markers.find((m) => m.name === 'Aurelion')!;
    const t0 = S().time.day * 24 + S().time.hour;
    let r = world.travelTo(to.id, 'normal', true)!;
    for (let i = 0; i < 40 && !r.arrived; i++) r = world.travelTo(to.id, 'normal', true)!;
    expect(r.arrived).toBe(true);
    expect(S().party.locationId).toBe(to.id);
    expect(S().time.day * 24 + S().time.hour).toBeGreaterThan(t0 + 1);
  });
  it('alle Reise- und Lagerereignisse nennen vorhandene Arenen und Gegner', () => {
    const c = camp();
    for (const reg of ['strasse', 'wald', 'berge', 'wildnis', 'sumpf'] as const) for (let i = 0; i < 300; i++) for (const e of [travelEvent(reg, 'normal', i % 2 === 0, Math.random), campEvent(reg, false, Math.random)]) if (e?.encounter) {
      const cc = createCombat(c, { name: 'x', arena: e.encounter.arena, enemies: e.encounter.enemies });
      expect(cc.units.filter((u) => u.side === 'enemy').length).toBeGreaterThan(0);
    }
  });
  it('lange Rast heilt, braucht draußen Rationen und wirkt nur einmal am Tag', () => {
    useStore.getState().update((c) => { c.characters[0].hp = 3; c.characters[1].spellSlots[0].used = 2; });
    world.longRest(true);
    expect(S().characters[0].hp).toBe(S().characters[0].maxHp);
    expect(S().characters[1].spellSlots[0].used).toBe(0);
    expect(world.longRestWait(S())).toBeGreaterThan(0);
  });
  it('kurze Rast verbraucht Trefferwürfel', () => {
    const id = S().characters[0].id;
    useStore.getState().update((c) => { c.characters[0].hp = 2; });
    world.shortRest({ [id]: 1 });
    expect(S().characters[0].hp).toBeGreaterThan(2);
    expect(S().characters[0].hitDiceUsed).toBe(1);
    const hp = S().characters[0].hp; world.shortRest({ [id]: 1 }); expect(S().characters[0].hp).toBe(hp);
  });
});

describe('Stufenaufstieg', () => {
  it('Magier bekommt TP, Plätze und einen Zauber; Stufe 4 zwei Attributspunkte', () => {
    const c = hero('Lyra', 'Magier'); const hp = c.maxHp;
    const sp = learnable(c, 2)[0][0];
    applyLevelUp(c, { spell: sp });
    expect(c.level).toBe(2); expect(c.maxHp).toBeGreaterThan(hp); expect(c.spells.some((s) => s.name === sp)).toBe(true);
    expect(c.spellSlots).toEqual(slotsFor('Magier', 2).map((s) => ({ ...s, used: expect.any(Number) })));
    applyLevelUp(c, {}); const i = c.abilities.int; applyLevelUp(c, { abilities: { int: 2 } });
    expect(c.abilities.int).toBe(Math.min(20, i + 2));
  });
});

describe('Kampf: Taktik', () => {
  const fight = (pos: Record<string, [number, number]>, extra: Partial<NonNullable<Campaign['combat']>> = {}) => {
    useStore.getState().update((c) => {
      c.combat = createCombat(c, { name: 'T', arena: 'wald-1', enemies: [{ name: 'Goblin', count: 1 }] });
      Object.assign(c.combat, { obstacles: [], dark: false, started: true, round: 1 }, extra);
      c.combat.units.forEach((u, i) => { const p = pos[u.name] ?? [i, 0]; u.x = p[0]; u.y = p[1]; u.initiative = 20 - i; });
      c.combat.turnIndex = 0;
    });
    const U = (n: string) => S().combat!.units.find((u) => u.name.startsWith(n))!;
    return U;
  };
  it('pro Zug nur eine Aktion; nur die aktive Einheit handelt', () => {
    const U = fight({ Kael: [3, 3], Lyra: [1, 1], Goblin: [4, 3] });
    const atk = cb.heroAttackOptions(S().characters[0])[0];
    expect(cb.activeUnit(S().combat!)!.name).toBe('Kael');
    const r = cb.rollAttack(U('Kael').id, U('Goblin').id, atk); expect(r.ok).toBe(true);
    expect(cb.rollAttack(U('Kael').id, U('Goblin').id, atk).ok).toBe(false);
    expect(cb.blockedBy(S(), U('Lyra'), 'aktion')).toBeTruthy();
  });
  it('Mauer verdeckt die Sicht, Gelände gibt Deckung', () => {
    const base = { units: [] as CombatUnit[] };
    expect(sightLine({ ...base, obstacles: [{ x: 2, y: 0, t: 'wand' }] as never }, { x: 0, y: 0 }, { x: 4, y: 0 }).visible).toBe(false);
    const cov = sightLine({ ...base, obstacles: [{ x: 2, y: 0, t: 'fass' }] as never }, { x: 0, y: 0 }, { x: 4, y: 0 });
    expect(cov.visible).toBe(true); expect(cov.cover).toBeGreaterThan(0);
  });
  it('Dunkelheit: ohne Licht sieht der Mensch nichts, mit Fackel 12 m', () => {
    fight({ Kael: [1, 1], Lyra: [0, 0], Goblin: [9, 1] }, { dark: true });
    useStore.getState().update((c) => { c.characters = [c.characters[0]]; c.combat!.units = c.combat!.units.filter((u) => u.name !== 'Lyra'); });
    expect(litForHeroes(S(), S().combat!, 4, 1)).toBe(false);
    useStore.getState().update((c) => { c.light = { kind: 'Fackel', hoursLeft: 1 }; });
    expect(litForHeroes(S(), S().combat!, 4, 1)).toBe(true);
    expect(litForHeroes(S(), S().combat!, 11, 1)).toBe(false);
  });
  it('wer von einem Gegner wegläuft, löst eine Reaktion aus – mit Rückzug nicht', () => {
    let U = fight({ Kael: [3, 3], Lyra: [0, 0], Goblin: [4, 3] });
    cb.placeUnit(U('Kael').id, 1, 3, 3); expect(U('Goblin').reacted).toBe(true);
    U = fight({ Kael: [3, 3], Lyra: [0, 0], Goblin: [4, 3] });
    expect(cb.maneuver(U('Kael').id, 'rueckzug').ok).toBe(true);
    cb.placeUnit(U('Kael').id, 1, 3, 3); expect(U('Goblin').reacted).toBeFalsy();
  });
  it('Flächenzauber deckt Felder in Richtung des Ziels ab', () => {
    const cells = areaCells({ cols: 10, rows: 8, obstacles: [], units: [] }, { x: 1, y: 4 }, { x: 3, y: 4 }, { shape: 'kegel', size: 4.5 });
    expect(cells.size).toBeGreaterThan(2); expect(cells.has('1,4')).toBe(false);
  });
  it('Belohnung nach dem Sieg; Kampfzustände verschwinden', () => {
    const U = fight({ Kael: [3, 3], Lyra: [1, 1], Goblin: [4, 3] });
    cb.setCondition(U('Kael').id, 'Liegend', true);
    cb.changeUnitHp(U('Goblin').id, -99);
    const r = cb.computeRewards(S()); expect(r.defeated.length).toBe(1); expect(r.xpEach).toBeGreaterThan(0);
    useStore.getState().update((c) => cb.clearCombatStates(c));
    expect(S().characters[0].conditions).not.toContain('Liegend');
  });
  it('Begegnungen passen sich an: ein einzelner Held bekommt keinen tödlichen Kampf', () => {
    const c = camp(); c.characters = [c.characters[0]];
    for (const e of ENCOUNTERS.filter((x) => x.difficulty === 'leicht')) expect(['leicht', 'mittel']).toContain(rateThreat(threat(c, scaleEnemies(c, e.enemies, 'leicht'))));
  });
});

describe('Neue DM-Befehle und Geheimnisse', () => {
  it('Zeit, Uhr, Fundstück, Vertrauen, Heldenmut und Licht', () => {
    const c = camp(); c.characters[0].heroPoint = false; const h = c.handouts.find((x) => !x.found)!; const k = c.clocks[0];
    const ev = evaluateChanges(c, parse([{ op: 'advanceTime', hours: 3 }, { op: 'clock', clock: k.name, delta: 1 }, { op: 'giveHandout', title: h.title }, { op: 'trust', npc: 'Marta', delta: 1, memory: 'Ihr habt ihr geholfen.' }, { op: 'heroPoint', character: 'Kael' }, { op: 'light', kind: 'Fackel' }]));
    expect(ev.filter((e) => !e.ok).map((e) => e)).toEqual([]);
    const r = applyChanges(c, ev.map((e) => e.change!)).campaign;
    expect(r.time.hour).not.toBe(c.time.hour);
    expect(r.clocks[0].filled).toBe(k.filled + 1);
    expect(r.handouts.find((x) => x.id === h.id)!.found).toBe(true);
    const m = r.npcs.find((n) => n.name.startsWith('Marta'))!; expect(m.trust).toBe(2); expect(m.memories).toContain('Ihr habt ihr geholfen.');
    expect(r.characters[0].heroPoint).toBe(true); expect(r.light?.kind).toBe('Fackel');
  });
  it('Zusammenfassung ohne Geheimnisse verrät weder Morvan noch verborgene Uhren oder Fundstücke', () => {
    const c = camp(); const t = buildDmSummary(c, { includeDmSecrets: false, journalCount: 5 });
    expect(t).not.toMatch(/Morvan|Vharoth|siebte Held/);
    c.clocks.filter((k) => !k.visible).forEach((k) => expect(t).not.toContain(k.name));
    c.handouts.filter((h) => !h.found).forEach((h) => expect(t).not.toContain(h.title));
    expect(visibleEncounters(c, false).some((e) => /Morvan/.test(JSON.stringify(e)))).toBe(false);
  });
  it('Porträts: jede Person zeichenbar, auch ohne hinterlegtes Aussehen; unbekannte Personen bleiben gleich', () => {
    const c = camp(); c.npcs.forEach((n) => expect(renderCharacter(npcFigure(n), { crop: 'bust' })).toContain('<svg'));
    const n = { ...c.npcs[0], look: undefined, wears: undefined, name: 'Greta', description: 'Alte Kräuterfrau, sie hinkt.' };
    expect(npcFigure(n).appearance).toEqual(npcFigure(n).appearance);
    expect(npcFigure(n).appearance.beard).toBe('keiner');
  });
  it('alte Spielstände ohne die neuen Felder laden weiter', () => {
    const old = JSON.parse(JSON.stringify(camp())); ['time', 'clocks', 'handouts', 'light', 'weatherSeed'].forEach((k) => delete old[k]); old.schemaVersion = 2;
    old.characters.forEach((h: Record<string, unknown>) => { delete h.heroPoint; delete h.featureUses; });
    const c = migrate(old); expect(c.time.day).toBeGreaterThan(0); expect(Array.isArray(c.clocks)).toBe(true); expect(c.characters[0].featureUses).toEqual({});
  });
});
