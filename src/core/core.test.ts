import { describe, it, expect } from 'vitest';
import { abilityMod, proficiencyBonus, skillBonus, savingThrowBonus, applyDamage, applyHealing, hpState, levelForXp, gridDistanceMeters, initiative } from './rules';
import { parseExpression, roll, cryptoRandom } from './dice';
import { buildCharacter, CLASSES, RACES, suggestedAbilities } from './srd';
import { createSeedCampaign } from './seed';
import { parseChangeFile, evaluateChanges, applyChanges } from './changes';
import { buildSaveFile, parseSaveFile } from './saveFile';
import { buildDmSummary } from './summary';
import type { Campaign } from './types';
import { effectiveStats, equipItem, detectGear, gearVisuals, checkProficiency, GEAR_BY_ID } from './equipment';
import { renderCharacter } from './avatar';

function campaignWithHeroes(): Campaign {
  const c = createSeedCampaign();
  c.characters.push(buildCharacter({ name: 'Kael', player: 'Tim', race: 'Mensch', className: 'Kämpfer', base: suggestedAbilities(CLASSES[0]), skills: ['athletik', 'wahrnehmung'], background: '', backstory: '' }));
  c.characters.push(buildCharacter({ name: 'Lyra', player: 'Lena', race: 'Elf', className: 'Magier', base: suggestedAbilities(CLASSES.find((x) => x.name === 'Magier')!), skills: ['arkane_kunde', 'geschichte'], background: '', backstory: '' }));
  return c;
}

describe('Regeln', () => {
  it('berechnet Attributsmodifikatoren korrekt', () => {
    expect([1, 3, 8, 9, 10, 11, 12, 15, 18, 20, 30].map(abilityMod)).toEqual([-5, -4, -1, -1, 0, 0, 1, 2, 4, 5, 10]);
  });
  it('berechnet den Übungsbonus nach Stufe', () => {
    expect([1, 4, 5, 8, 9, 13, 17, 20].map(proficiencyBonus)).toEqual([2, 2, 3, 3, 4, 5, 6, 6]);
  });
  it('Schaden zieht zuerst temporäre TP ab und fällt nie unter 0', () => {
    expect(applyDamage(10, 5, 3)).toEqual({ hp: 10, tempHp: 2 });
    expect(applyDamage(10, 5, 8)).toEqual({ hp: 7, tempHp: 0 });
    expect(applyDamage(4, 0, 50)).toEqual({ hp: 0, tempHp: 0 });
  });
  it('Heilung überschreitet das Maximum nicht', () => {
    expect(applyHealing(5, 12, 4)).toBe(9);
    expect(applyHealing(10, 12, 40)).toBe(12);
  });
  it('erkennt kritische Lebenspunkte', () => {
    expect(hpState(12, 12)).toBe('ok');
    expect(hpState(6, 12)).toBe('angeschlagen');
    expect(hpState(3, 12)).toBe('kritisch');
    expect(hpState(0, 12)).toBe('bewusstlos');
  });
  it('ermittelt die Stufe aus Erfahrungspunkten', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(299)).toBe(1);
    expect(levelForXp(300)).toBe(2);
    expect(levelForXp(6500)).toBe(5);
  });
  it('misst Rasterabstände (Diagonale = 1 Feld = 1,5 m)', () => {
    expect(gridDistanceMeters(0, 0, 3, 0)).toBe(4.5);
    expect(gridDistanceMeters(0, 0, 3, 3)).toBe(4.5);
    expect(gridDistanceMeters(2, 2, 0, 5)).toBe(4.5);
  });
});

describe('Charaktererstellung', () => {
  it('baut einen Kämpfer mit Volksboni, TP und RK', () => {
    const ch = buildCharacter({ name: 'Kael', player: '', race: 'Zwerg', className: 'Kämpfer', base: { str: 15, con: 14, dex: 13, wis: 12, cha: 10, int: 8 }, skills: ['athletik'], background: '', backstory: '' });
    expect(ch.abilities.str).toBe(17);
    expect(ch.abilities.con).toBe(16);
    expect(ch.maxHp).toBe(10 + 3);
    expect(effectiveStats(ch).ac).toBe(19); // Kettenpanzer 16 + Schild 2 + Verteidigung 1
    expect(ch.speed).toBe(7.5);
    expect(skillBonus(ch, 'athletik')).toBe(3 + 2);
    expect(savingThrowBonus(ch, 'str')).toBe(5);
    expect(savingThrowBonus(ch, 'dex')).toBe(1);
    expect(initiative(ch)).toBe(1);
  });
  it('Zauberwirker erhalten Zauberplätze', () => {
    const ch = buildCharacter({ name: 'Lyra', player: '', race: 'Elf', className: 'Magier', base: suggestedAbilities(CLASSES.find((x) => x.name === 'Magier')!), skills: [], background: '', backstory: '' });
    expect(ch.spellSlots).toEqual([{ level: 1, max: 2, used: 0 }]);
    expect(ch.spellcastingAbility).toBe('int');
  });
  it('alle Volk/Klasse-Kombinationen ergeben gültige Werte', () => {
    for (const r of RACES) for (const k of CLASSES) {
      const ch = buildCharacter({ name: 'X', player: '', race: r.name, className: k.name, base: suggestedAbilities(k), skills: [], background: '', backstory: '' });
      expect(ch.maxHp).toBeGreaterThan(0);
      expect(effectiveStats(ch).ac).toBeGreaterThanOrEqual(10);
      expect(renderCharacter(ch)).toContain('<svg');
    }
  });
});

describe('Würfel', () => {
  it('parst deutsche und englische Schreibweisen', () => {
    expect(parseExpression('2W6+3')).toEqual({ dice: [{ count: 2, sides: 6 }], modifier: 3 });
    expect(parseExpression('1d20 - 1')).toEqual({ dice: [{ count: 1, sides: 20 }], modifier: -1 });
    expect(parseExpression('W100')).toEqual({ dice: [{ count: 1, sides: 100 }], modifier: 0 });
    expect(() => parseExpression('2W7')).toThrow();
    expect(() => parseExpression('hallo')).toThrow();
  });
  it('liefert gleichverteilte Ergebnisse im gültigen Bereich', () => {
    const counts = new Array(21).fill(0);
    for (let i = 0; i < 40000; i++) counts[cryptoRandom(20)]++;
    expect(counts[0]).toBe(0);
    for (let f = 1; f <= 20; f++) expect(counts[f]).toBeGreaterThan(1700);
  });
  it('summiert Würfel und Modifikator', () => {
    const seq = [3, 5];
    const r = roll('2W6+2', { random: () => seq.shift()! });
    expect(r.total).toBe(10);
  });
  it('Vorteil nimmt den höheren, Nachteil den niedrigeren W20', () => {
    const a = [4, 17];
    expect(roll('W20+1', { mode: 'vorteil', random: () => a.shift()! }).total).toBe(18);
    const b = [4, 17];
    expect(roll('W20+1', { mode: 'nachteil', random: () => b.shift()! }).total).toBe(5);
  });
  it('entscheidet Erfolg nur mit Schwierigkeitsgrad', () => {
    expect(roll('W20', { random: () => 12 }).success).toBeUndefined();
    expect(roll('W20', { random: () => 12, dc: 12 }).success).toBe(true);
    expect(roll('W20', { random: () => 11, dc: 12 }).success).toBe(false);
  });
  it('Würfe sind nach dem Wurf unveränderlich', () => {
    const r = roll('W20', { random: () => 7 });
    expect(Object.isFrozen(r)).toBe(true);
    expect(() => { (r as { total: number }).total = 20; }).toThrow();
  });
});

describe('Änderungsprotokoll', () => {
  it('übernimmt gültige und lehnt unplausible Änderungen ab', () => {
    const c = campaignWithHeroes();
    const text = JSON.stringify({ format: 'eldoria-changes', version: 1, changes: [
      { op: 'hp', character: 'Kael', delta: -4 },
      { op: 'gold', target: 'Gruppe', delta: 30 },
      { op: 'gold', target: 'Lyra', delta: -9999 },
      { op: 'addItem', target: 'Kael', item: { name: 'Heiltrank', category: 'trank', quantity: 2 } },
      { op: 'removeItem', target: 'Gruppe', item: 'Drachenei' },
      { op: 'discoverLocation', location: 'Goblinhöhlen' },
      { op: 'moveParty', location: 'Goblinhöhlen' },
      { op: 'questStatus', quest: 'Die verschwundenen Schafe', status: 'abgeschlossen' },
      { op: 'hp', character: 'Gandalf', delta: 5 },
      { op: 'teleport', to: 'Mond' },
      { op: 'level', character: 'Kael', set: 9 },
    ] });
    const parsed = parseChangeFile(text);
    expect(parsed.ok).toBe(true);
    const ev = evaluateChanges(c, parsed);
    expect(ev.map((e) => e.ok)).toEqual([true, true, false, true, false, true, true, true, false, false, false]);
    expect(ev[9].reason).toContain('Unbekannte Operation');
    const res = applyChanges(c, ev.filter((e) => e.ok).map((e) => e.change!));
    const kael = res.campaign.characters.find((x) => x.name === 'Kael')!;
    expect(kael.hp).toBe(kael.maxHp - 4);
    expect(kael.inventory.find((i) => i.name === 'Heiltrank')!.quantity).toBe(2);
    expect(res.campaign.partyGold).toBe(50);
    const cave = res.campaign.maps[0].markers.find((m) => m.name === 'Goblinhöhlen')!;
    expect(cave.discovered).toBe(true);
    expect(res.campaign.party.locationId).toBe(cave.id);
    expect(res.campaign.quests.find((q) => q.title === 'Die verschwundenen Schafe')!.status).toBe('abgeschlossen');
    // Original bleibt unverändert
    expect(c.partyGold).toBe(20);
  });
  it('akzeptiert JSON in Markdown-Codeblöcken und lehnt Unsinn ab', () => {
    expect(parseChangeFile('```json\n{"changes":[{"op":"setChapter","chapter":"Kapitel 2"}]}\n```').ok).toBe(true);
    expect(parseChangeFile('kein json').ok).toBe(false);
    expect(parseChangeFile('{"changes": []}').ok).toBe(false);
  });
});

describe('Export und Import', () => {
  it('Export → Import ergibt identische Kampagne', () => {
    const c = campaignWithHeroes();
    c.revision = 42;
    const text = JSON.stringify(buildSaveFile(c));
    const res = parseSaveFile(text);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.campaign).toEqual(c);
      expect(res.meta.revision).toBe(42);
    }
  });
  it('lehnt beschädigte oder fremde Dateien ab', () => {
    expect(parseSaveFile('{').ok).toBe(false);
    expect(parseSaveFile(JSON.stringify({ format: 'eldoria-campaign', campaign: { name: 'x' } })).ok).toBe(false);
    expect(parseSaveFile(JSON.stringify({ format: 'eldoria-changes', changes: [] })).ok).toBe(false);
    const future = buildSaveFile(createSeedCampaign());
    future.campaign.schemaVersion = 99;
    expect(parseSaveFile(JSON.stringify(future)).ok).toBe(false);
  });
});

describe('Zusammenfassung für den Dungeon Master', () => {
  it('enthält Spielwerte, aber ohne Briefing keine Geheimnisse', () => {
    const c = campaignWithHeroes();
    const txt = buildDmSummary(c, { includeDmSecrets: false, includeProtocolHelp: false, journalCount: 5 });
    expect(txt).toContain('Kael');
    expect(txt).toContain('Dornhain');
    expect(txt).toContain('Gruppengold: 20');
    expect(txt).not.toContain('Morvan');
    expect(txt).not.toContain('Goblinhöhlen');
    expect(txt).not.toContain('GEHEIMNIS');
    const dm = buildDmSummary(c, { includeDmSecrets: true, includeProtocolHelp: true, journalCount: 5 });
    expect(dm).toContain('Morvan');
    expect(dm).toContain('GEHEIMNIS');
    expect(dm).toContain('eldoria-changes');
  });
});

describe('Ausrüstung', () => {
  const hero = () => buildCharacter({ name: 'Kael', player: '', race: 'Mensch', className: 'Kämpfer', base: suggestedAbilities(CLASSES[0]), skills: [], background: '', backstory: '' });
  it('erkennt Gegenstände am Namen, ohne Fehlgriffe', () => {
    expect(detectGear('Langschwert +1', 'waffe')?.id).toBe('langschwert');
    expect(detectGear('Rostiges Kettenhemd', 'ruestung')?.id).toBe('kettenhemd');
    expect(detectGear('Lederbeutel', 'sonstiges')).toBeUndefined();
    expect(detectGear('Ring des Schutzes', 'magisch')?.id).toBe('ring_schutz');
    expect(detectGear('Heiltrank', 'trank')).toBeUndefined();
  });
  it('Rüstung, Schild und Zustand bestimmen die RK', () => {
    const ch = hero();
    expect(effectiveStats(ch).ac).toBe(19);
    const shield = ch.inventory.find((i) => i.gearId === 'wappenschild')!;
    shield.condition = 'beschaedigt';
    expect(effectiveStats(ch).ac).toBe(18);
    shield.condition = 'zerstoert';
    expect(effectiveStats(ch).ac).toBe(17);
    expect(gearVisuals(ch).offHand).toBeUndefined();
  });
  it('Waffen erzeugen Angriffe; Zweihandwaffen räumen beide Hände', () => {
    const ch = hero();
    expect(effectiveStats(ch).attacks.map((a) => a.name)).toEqual(['Langschwert']);
    ch.inventory.push({ id: 'zh', name: 'Zweihänder', description: '', category: 'waffe', quantity: 1, value: 50, rarity: 'gewoehnlich', icon: 'sword', gearId: 'zweihaender', magicBonus: 1 });
    equipItem(ch, 'zh');
    const st = effectiveStats(ch);
    expect(st.attacks.map((a) => a.name)).toEqual(['Zweihänder']);
    expect(st.hasShield).toBe(false);
    expect(st.attacks[0].damage).toBe('2W6');
    expect(st.attacks[0].bonus).toBe(3 + 2 + 1);
  });
  it('zu wenig Stärke für schwere Rüstung kostet Bewegung', () => {
    const ch = hero();
    ch.abilities.str = 10;
    expect(effectiveStats(ch).speed).toBe(6);
  });
  it('Abgelegte, verkaufte oder verlorene Gegenstände verschwinden aus der Figur', () => {
    const ch = hero();
    const svg1 = renderCharacter(ch);
    ch.inventory = ch.inventory.filter((i) => i.gearId !== 'langschwert');
    expect(gearVisuals(ch).mainHand).toBeUndefined();
    expect(renderCharacter(ch)).not.toEqual(svg1);
  });
  it('Änderungsprotokoll kann anlegen und beschädigen', () => {
    const c = campaignWithHeroes();
    const ev = evaluateChanges(c, parseChangeFile(JSON.stringify({ changes: [
      { op: 'addItem', target: 'Kael', item: { name: 'Plattenrüstung', category: 'ruestung' } },
      { op: 'equip', character: 'Kael', item: 'Plattenrüstung' },
      { op: 'itemCondition', target: 'Kael', item: 'Plattenrüstung', condition: 'beschaedigt' },
    ] })));
    expect(ev.every((e) => e.ok)).toBe(true);
    const res = applyChanges(c, ev.map((e) => e.change!));
    const kael = res.campaign.characters.find((x) => x.name === 'Kael')!;
    expect(effectiveStats(kael).ac).toBe(18 + 2 + 1 - 1);
  });
});

describe('Übung nach Klasse', () => {
  const make = (cls: string, race = 'Mensch') => buildCharacter({ name: 'X', player: '', race, className: cls, base: suggestedAbilities(CLASSES.find((k) => k.name === cls)!), skills: [], background: '', backstory: '' });
  it('jede Startausrüstung passt zur Klasse', () => {
    for (const k of CLASSES) expect(effectiveStats(make(k.name)).warnings.map((w) => w.itemName), k.name).toEqual([]);
  });
  it('Druide startet mit Kampfstab und Holzschild', () => {
    const d = make('Druide');
    const names = d.inventory.filter((i) => i.equipped).map((i) => i.gearId);
    expect(names).toContain('kampfstab');
    expect(names).toContain('rundschild');
    expect(names).not.toContain('krummsaebel');
  });
  it('Druiden lehnen Metall ab, dürfen aber Holzschild', () => {
    const d = make('Druide');
    expect(checkProficiency(d, GEAR_BY_ID.rundschild).ok).toBe(true);
    expect(checkProficiency(d, GEAR_BY_ID.wappenschild).ok).toBe(false);
    expect(checkProficiency(d, GEAR_BY_ID.kettenhemd).ok).toBe(false);
    expect(checkProficiency(d, GEAR_BY_ID.langschwert).ok).toBe(false);
  });
  it('nicht geübte Waffe: kein Übungsbonus; nicht geübter Schild: Warnung, RK zählt trotzdem', () => {
    const m = make('Magier');
    const acBefore = effectiveStats(m).ac;
    m.inventory.push({ id: 'ls', name: 'Langschwert', description: '', category: 'waffe', quantity: 1, value: 15, rarity: 'gewoehnlich', icon: 'sword', gearId: 'langschwert' });
    m.inventory.push({ id: 'sh', name: 'Wappenschild', description: '', category: 'ruestung', quantity: 1, value: 10, rarity: 'gewoehnlich', icon: 'shield', gearId: 'wappenschild' });
    const notes = [...equipItem(m, 'ls'), ...equipItem(m, 'sh')];
    expect(notes.some((n) => n.includes('nicht geübt'))).toBe(true);
    const st = effectiveStats(m);
    const atk = st.attacks.find((a) => a.name === 'Langschwert')!;
    expect(atk.proficient).toBe(false);
    expect(atk.bonus).toBe(0 + 0); // STÄ-Mod 0 (Standardwerte Magier), kein Übungsbonus
    expect(st.armorPenalty).toBe(true);
    expect(st.ac).toBe(acBefore + 2);
    expect(st.warnings.length).toBe(2);
  });
  it('Kämpfer ist mit allem geübt, selbst eingetragene Klassen auch', () => {
    const k = make('Kämpfer');
    expect(['platte', 'zweihaender', 'turmschild', 'langbogen'].every((id) => checkProficiency(k, GEAR_BY_ID[id]).ok)).toBe(true);
    const custom = { ...make('Kämpfer'), className: 'Hexenjäger' };
    expect(checkProficiency(custom, GEAR_BY_ID.platte).ok).toBe(true);
  });
});
