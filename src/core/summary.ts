// Erzeugt die Textzusammenfassung „Spielstand für Dungeon Master kopieren“.
import type { Campaign, Character, Item } from './types';
import { ABILITIES, type Ability } from './types';
import { DEATH_LABELS, deathState, gridDistanceMeters, ABILITY_LABELS, abilityMod, fmtMod, initiative, passivePerception, proficiencyBonus, attackBonus, spellSaveDc, spellAttackBonus, spellMod, savingThrowBonus, skillBonus, SKILLS, MARKER_LABELS, NPC_RELATION_LABELS, NPC_STATUS_LABELS, CATEGORY_LABELS } from './rules';
import { spellInfo } from './spells';
import { allEnemyTemplates, visibleEncounters } from './encounters';
import { ARENAS, ARENA_BY_ID, type Terrain } from './arenas';
import { cellName, colName } from './grid';
import { traitText } from './monsters';
import { absHour, clockText, dayPart, DAYPART_LABELS, moon, weather, WEATHER } from './time';
import { FEATURE_USES, hasFeature, usesLeft } from './features';
import { hitDiceLeft } from './progression';
import { catalogForDm } from './catalog';
import { CHANGE_FORMAT_HELP } from './changeFormat';
import { effectiveStats, formatAcParts, fmtDamage, gearOf, SLOT_LABELS } from './equipment';

export interface SummaryOptions {
  includeDmSecrets: boolean; // Spielleiter-Briefing: unentdeckte Orte, Geheimnisse, DM-Notizen
  includeProtocolHelp?: boolean; // veraltet – Format, Katalog, Gegner und Arenen werden immer mitgeliefert
  journalCount: number;
}

const itemLine = (i: Item) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.name}${i.magicBonus ? ` (+${i.magicBonus})` : ''}${i.equipped && gearOf(i) ? ` [angelegt: ${SLOT_LABELS[i.slotUsed ?? gearOf(i)!.slot]}]` : ''}${i.condition === 'beschaedigt' ? ' [beschädigt]' : i.condition === 'zerstoert' ? ' [zerstört]' : ''}${i.category === 'magisch' || i.rarity !== 'gewoehnlich' ? ` [${i.rarity.replace('_', ' ')}]` : ''}`;

function charBlock(c: Character): string {
  const st = effectiveStats(c);
  const abil = ABILITIES.map((a: Ability) => `${ABILITY_LABELS[a].short} ${c.abilities[a]} (${fmtMod(abilityMod(c.abilities[a]))})`).join(', ');
  const lines = [
    `### ${c.name}${c.player ? ` (gespielt von ${c.player})` : ''}`,
    `${c.race} ${c.className}, Stufe ${c.level}, ${c.xp} EP`,
    `TP ${c.hp}/${c.maxHp}${c.tempHp ? ` (+${c.tempHp} temp.)` : ''} | RK ${st.ac}${st.acAuto ? ` (${formatAcParts(st.acParts)})` : ''} | Initiative ${fmtMod(initiative(c))} | Bewegung ${st.speed} m | Übungsbonus +${proficiencyBonus(c.level)} | Passive Wahrnehmung ${passivePerception(c)}`,
    `Attribute: ${abil}`,
    `Rettungswürfe: ${(['str', 'dex', 'con', 'int', 'wis', 'cha'] as Ability[]).map((a) => `${ABILITY_LABELS[a].short} ${fmtMod(savingThrowBonus(c, a) + st.saveBonus)}${c.savingThrows.includes(a) ? '*' : ''}`).join(', ')} (* = geübt)`,
    `Geübte Fertigkeiten: ${SKILLS.filter((sk) => c.skills[sk.id]).map((sk) => `${sk.label} ${fmtMod(skillBonus(c, sk.id))}`).join(', ') || 'keine'}`,
  ];
  if (st.warnings.length) lines.push(`Nicht geübt: ${st.warnings.map((w) => `${w.itemName} (${w.effect})`).join('; ')}`);
  const atk = [...st.attacks.map((a) => `${a.name} ${fmtMod(a.bonus)} (${fmtDamage(a)} ${a.damageType})`), ...c.attacks.map((a) => `${a.name} ${fmtMod(attackBonus(c, a.ability, a.proficient, a.bonusExtra))} (${a.damage} ${a.damageType})`)];
  if (atk.length) lines.push(`Angriffe: ${atk.join('; ')}`);
  if (st.stealthDisadv) lines.push('Rüstung: Nachteil auf Heimlichkeit');
  if (st.saveBonus) lines.push(`Rettungswürfe +${st.saveBonus} durch Ausrüstung`);
  if (c.spellcastingAbility) lines.push(`Zauberwirken: ${ABILITY_LABELS[c.spellcastingAbility].long} | Zauberangriff ${fmtMod(spellAttackBonus(c)!)} | Zauber-SG ${spellSaveDc(c)}`);
  if (c.spellSlots.length) lines.push(`Zauberplätze: ${c.spellSlots.map((s) => `Grad ${s.level}: ${s.max - s.used}/${s.max} frei`).join(', ')}`);
  if (c.spells.length) {
    lines.push('Zauber:');
    c.spells.forEach((sp) => {
      const info = spellInfo(sp);
      let mech = '';
      if (info?.kind === 'angriff') mech = `Zauberangriff ${fmtMod(spellAttackBonus(c) ?? 0)}, ${info.damage} ${info.damageType ?? ''}`;
      else if (info?.kind === 'rettungswurf') mech = `${info.save ? ABILITY_LABELS[info.save].short : ''}-Rettungswurf gegen SG ${spellSaveDc(c)}${info.damage ? `, ${info.damage} ${info.damageType ?? ''}${info.halfOnSave ? ' (halb bei Erfolg)' : ''}` : ''}`;
      else if (info?.kind === 'auto') mech = `trifft automatisch, ${info.damage} ${info.damageType ?? ''}`;
      else if (info?.kind === 'heilung') mech = `heilt ${info.damage}${info.addMod ? fmtMod(spellMod(c)) : ''} TP`;
      lines.push(`- ${sp.name} (${sp.level === 0 ? 'Zaubertrick, beliebig oft' : `Grad ${sp.level}, verbraucht Zauberplatz`})${mech ? `: ${mech.trim()}` : ''}${sp.description ? ` – ${sp.description}` : ''}`);
    });
  }
  if (c.classFeatures.length || c.traits.length) lines.push(`Fähigkeiten: ${[...c.classFeatures, ...c.traits].map((f) => f.name).join(', ')}`);
  const lim = Object.keys(FEATURE_USES).filter((n) => hasFeature(c, n) && FEATURE_USES[n].max(c) < 90);
  if (lim.length) lines.push(`Einsätze: ${lim.map((n) => `${n} ${usesLeft(c, n)}/${FEATURE_USES[n].max(c)} (nach ${FEATURE_USES[n].rest === 'kurz' ? 'kurzer' : 'langer'} Rast)`).join(', ')}`);
  lines.push(`Trefferwürfel: ${hitDiceLeft(c)}/${c.level} W${c.hitDie}${c.heroPoint ? ' | Heldenmut: vorhanden' : ''}`);
  if (c.goal) lines.push(`ZIEL: ${c.goal}`);
  if (c.flaw) lines.push(`SCHWÄCHE: ${c.flaw}`);
  if (c.bond) lines.push(`BINDUNG: ${c.bond}`);
  lines.push(`Zustände: ${c.conditions.length ? c.conditions.join(', ') : 'keine'}`);
  if (c.hp === 0) lines.push(`Bei 0 TP: ${DEATH_LABELS[deathState(c)]} – Rettungswürfe gegen den Tod: ${c.deathSaves.successes}/3 Erfolge, ${c.deathSaves.failures}/3 Fehlschläge`);
  lines.push(`Gold: ${c.gold}`);
  lines.push(`Inventar: ${c.inventory.length ? c.inventory.map(itemLine).join(', ') : 'leer'}`);
  return lines.join('\n');
}

export function buildDmSummary(c: Campaign, opts: SummaryOptions): string {
  const out: string[] = [];
  const world = c.maps.find((m) => m.id === c.activeWorldMapId) ?? c.maps[0];
  const allMarkers = c.maps.flatMap((m) => m.markers.map((mk) => ({ map: m, mk })));
  const loc = c.party.locationId ? allMarkers.find((x) => x.mk.id === c.party.locationId) : undefined;

  out.push(`# ELDORIA – Spielstand für den Dungeon Master`);
  out.push(`Kampagne: ${c.name} | ${c.chapter || 'Kein Kapitel'} | Spieldatum: ${c.ingameDate || '–'}, ${clockText(c.time)} (${DAYPART_LABELS[dayPart(c.time)]}) | Stand: Revision ${c.revision}, ${new Date().toLocaleString('de-DE')}`);
  out.push(`Hinweis: Die Eldoria-App ist die verbindliche Quelle für alle Spielwerte. Bitte keine Werte erfinden, sondern die hier genannten verwenden.`);
  if (opts.includeDmSecrets) out.push(`⚠ Enthält Spielleiter-Geheimnisse – nicht vor den Spielern vorlesen.`);
  out.push('');
  out.push(`## Aufenthaltsort`);
  out.push(loc ? `${loc.mk.name} (${MARKER_LABELS[loc.mk.type]}, Karte „${loc.map.name}“)${loc.mk.description ? ` – ${loc.mk.description}` : ''}` : `Freie Position auf der Karte „${world.name}“ (x ${Math.round(c.party.x)}, y ${Math.round(c.party.y)})`);
  const mo = moon(c.time), wx = weather(c);
  out.push(`Wetter: ${WEATHER[wx].label}${WEATHER[wx].effect ? ` (${WEATHER[wx].effect})` : ''}. Mond: ${mo.name}, nächster Vollmond ${mo.toFull === 0 ? 'heute' : `in ${mo.toFull} Tagen`}. Licht der Gruppe: ${c.light ? `${c.light.kind} (noch ${Math.round(c.light.hoursLeft * 60)} Minuten)` : 'keines'}. Letzte lange Rast vor ${Math.max(0, Math.round(absHour(c.time) - c.lastLongRest))} Stunden.`);
  const clocks = c.clocks.filter((k) => opts.includeDmSecrets || k.visible);
  if (clocks.length) {
    out.push('');
    out.push(`## Uhren (die Welt läuft weiter)`);
    clocks.forEach((k) => {
      out.push(`- ${k.name}${k.visible ? '' : ' [VERBORGEN – den Spielern nie nennen]'}: ${k.filled} von ${k.segments}${k.paused ? ', angehalten' : k.everyDays && k.filled < k.segments ? `, rückt alle ${k.everyDays} Tage vor` : ''}. ${k.description}`);
      if (opts.includeDmSecrets) {
        if (k.dmNotes) out.push(`  SL: ${k.dmNotes}`);
        const next = k.steps[k.filled];
        if (next) out.push(`  Als Nächstes: ${[next.text, next.dm && `(${next.dm})`].filter(Boolean).join(' ')}`);
      }
    });
  }
  out.push('');
  out.push(`## Gruppe`);
  if (!c.characters.length) out.push('Noch keine Charaktere angelegt – die Spieler erstellen sie in der App (Helden → Neuer Held).');
  c.characters.forEach((ch) => {
    out.push(charBlock(ch));
    out.push('');
  });
  out.push(`### Gemeinsam`);
  out.push(`Gruppengold: ${c.partyGold}`);
  if (c.partyResources.length) out.push(`Ressourcen: ${c.partyResources.map((r) => `${r.name} ${r.current}${r.max ? `/${r.max}` : ''}`).join(', ')}`);
  out.push(`Gruppeninventar: ${c.partyInventory.length ? c.partyInventory.map(itemLine).join(', ') : 'leer'}`);
  out.push('');

  const active = c.quests.filter((q) => q.status === 'aktiv');
  out.push(`## Aktive Quests`);
  if (!active.length) out.push('Keine.');
  active.forEach((q) => {
    out.push(`- ${q.isMain ? '[HAUPTQUEST] ' : ''}${q.title} (von ${q.giver || 'unbekannt'}${q.locationName ? `, ${q.locationName}` : ''}): ${q.description}${q.hints ? ` Hinweise: ${q.hints}` : ''}${q.reward ? ` Belohnung: ${q.reward}` : ''}`);
    if (opts.includeDmSecrets && q.dmNotes) out.push(`  SL-Notiz: ${q.dmNotes}`);
  });
  const done = c.quests.filter((q) => q.status === 'abgeschlossen' || q.status === 'fehlgeschlagen');
  if (done.length) out.push(`Erledigt: ${done.map((q) => `${q.title} (${q.status})`).join(', ')}`);
  if (opts.includeDmSecrets) {
    const hidden = c.quests.filter((q) => q.status === 'unbekannt');
    if (hidden.length) {
      out.push(`Noch nicht vergebene Quests:`);
      hidden.forEach((q) => out.push(`- ${q.title} (von ${q.giver || '?'}): ${q.description}${q.dmNotes ? ` SL: ${q.dmNotes}` : ''}`));
    }
  }
  out.push('');

  const openTasks = c.tasks.filter((t) => !t.done);
  out.push(`## Offene Handlungsstränge und Aufgaben`);
  out.push(openTasks.length ? openTasks.map((t) => `- ${t.text}`).join('\n') : 'Keine.');
  out.push('');

  const papers = c.handouts.filter((h) => opts.includeDmSecrets || h.found);
  if (papers.length) {
    out.push(`## Fundstücke (liest die Gruppe in der App)`);
    papers.forEach((h) => out.push(`- ${h.title}${h.found ? (h.sealed ? ' [bei der Gruppe, noch versiegelt]' : ' [bei der Gruppe]') : ' [noch nicht gefunden – mit „giveHandout“ geben]'}${opts.includeDmSecrets ? `: „${h.text.replace(/\s*\n+\s*/g, ' / ')}“${h.dmNotes ? ` SL: ${h.dmNotes}` : ''}` : ''}`));
    out.push('');
  }

  const npcs = c.npcs.filter((n) => opts.includeDmSecrets || n.known);
  out.push(`## Personen (vollständig – niemanden doppelt erfinden)`);
  if (!npcs.length) out.push('Keine.');
  npcs.forEach((n) => {
    out.push(`- ${n.name}${!n.known ? ' [der Gruppe noch unbekannt]' : ''} – ${n.location || '?'} – ${NPC_RELATION_LABELS[n.relation]}, ${NPC_STATUS_LABELS[n.status]}. ${n.description}${n.personality ? ` Persönlichkeit: ${n.personality}` : ''}${n.knownInfo ? ` Bekannt: ${n.knownInfo}` : ''}${n.trust ? ` Vertrauen ${n.trust > 0 ? '+' : ''}${n.trust}.` : ''}${n.memories?.length ? ` Erinnert sich: ${n.memories.join('; ')}.` : ''}`);
    if (opts.includeDmSecrets && n.secrets) out.push(`  GEHEIMNIS: ${n.secrets}`);
  });
  out.push('');

  out.push(`## Letzte Ereignisse`);
  const recent = [...c.journal].sort((a, b) => b.date.localeCompare(a.date)).slice(0, opts.journalCount).reverse();
  if (!recent.length) out.push('Keine.');
  recent.forEach((j) => out.push(`- ${j.ingameDate ? `[${j.ingameDate}] ` : ''}${j.title}: ${j.text}`));
  out.push('');

  out.push(`## Bekannte Orte`);
  const known = world.markers.filter((m) => m.discovered && m.type !== 'kingdom');
  out.push(known.map((m) => `${m.name} (${MARKER_LABELS[m.type]})`).join(', ') || 'Keine.');
  if (opts.includeDmSecrets) {
    out.push('');
    out.push(`## SPIELLEITER-BRIEFING`);
    if (c.dmBriefing) out.push(c.dmBriefing);
    out.push(`Kartengröße der Weltkarte: ${world.width} × ${world.height} (x nach rechts, y nach unten).`);
    out.push(`Alle Orte (für den SL):`);
    world.markers.filter((m) => m.type !== 'kingdom').forEach((m) => out.push(`- ${m.name} (${MARKER_LABELS[m.type]}, ${m.discovered ? 'entdeckt' : 'UNENTDECKT'}, x ${Math.round(m.x)} y ${Math.round(m.y)}): ${m.description}${m.dmNotes ? ` SL: ${m.dmNotes}` : ''}`));
    const local = c.maps.filter((m) => m.id !== world.id);
    if (local.length) {
      out.push(`Detailkarten:`);
      local.forEach((m) => {
        out.push(`- ${m.name}: ${m.areas.map((a) => `${a.name}${a.discovered ? '' : ' (unentdeckt)'}${a.dmNotes ? ` – ${a.dmNotes}` : ''}`).join('; ')}`);
      });
    }
  }
  if (c.combat) {
    out.push('');
    out.push(combatForDm(c));
  }

  out.push('');
  out.push(`## Gegner (Werte für Kämpfe)`);
  allEnemyTemplates(c).filter((e) => opts.includeDmSecrets || !e.hidden).forEach((e) => out.push(`- ${e.name}: TP ${e.maxHp}, RK ${e.ac}, Bewegung ${e.speed} m, Initiative ${fmtMod(e.initiativeBonus)}, Angriffe: ${e.attacks}${(e.multi ?? 1) > 1 ? ` (${e.multi} pro Zug)` : ''}, ${e.xp ?? 0} EP.${e.traits?.length ? ` ${traitText(e.traits)}` : ''}${e.notes ? ` ${e.notes}` : ''}`));

  out.push('');
  out.push(`## Kampfarenen (für „startCombat“ – ID angeben)`);
  const byTheme = new Map<string, string[]>();
  ARENAS.forEach((a) => byTheme.set(a.theme, [...(byTheme.get(a.theme) ?? []), `${a.id} ${a.name} (${a.cols}×${a.rows})`]));
  byTheme.forEach((list, theme) => out.push(`- ${theme}: ${list.join('; ')}`));
  out.push(`Fertige Begegnungen: ${visibleEncounters(c, opts.includeDmSecrets).map((e) => `${e.name} [${e.arena}: ${e.enemies.map((x) => `${x.count}× ${x.name}`).join(', ')}]`).join('; ')}`);

  out.push('');
  out.push(`## Ausrüstungskatalog (diese Namen verwenden – Werte und Aussehen ergänzt die App automatisch)`);
  out.push(catalogForDm());
  out.push('Magische Varianten: Name mit „+1“, „+2“ oder „+3“ und dazu "magicBonus" angeben.');

  out.push('');
  out.push(`## So arbeitest du mit der Eldoria-App`);
  out.push(`- Die Spieler würfeln selbst in der App. Die App kennt alle Boni (Angriffe, Zauber, Fertigkeiten) – nenne nur, WAS gewürfelt werden soll und den Schwierigkeitsgrad (SG).`);
  out.push(`- Für einen Kampf: Gib im JSON „startCombat“ mit Arena-ID und Gegnern aus der Gegnerliste an, optional mit „positions“ (Einheit → Feld). Ein noch offener Kampf wird dabei ersetzt. Die App stellt alles auf, die Spieler würfeln Initiative.`);
  out.push(`- Positionen: Felder heißen wie beim Schach – Spalte als Buchstabe (A = links), Zeile als Zahl (1 = oben), z. B. „C5“. 1 Feld = 1,5 m, auch diagonal. Nahkampf nur auf Nachbarfelder; Fernkampf jenseits der normalen Reichweite oder mit Feind direkt daneben mit Nachteil. Blockierende Felder (Bäume, Felsen, Wasser, Wände …) kann man nicht betreten.`);
  out.push(`- Sag Bewegungen immer mit Feld an („Goblin 2 läuft nach K7“). Im Protokoll: „moveUnit“; Schaden an Gegnern: „unitHp“.`);
  out.push(`- Schwierigkeit: Gib bei startCombat „fit“ (leicht, mittel, schwer) an, dann passt die App die Gegnerzahl an die Gruppe an. Nach einem Kampf vergibt die App Erfahrung und Gold selbst – nicht zusätzlich ausgeben.`);
  out.push(`- Die App regelt im Kampf: eine Aktion, eine Bonusaktion, eine Reaktion pro Zug, Gelegenheitsangriffe, Deckung, Sichtlinie, Dunkelheit, Zustände, Konzentration und die Besonderheiten der Gegner. Du beschreibst, was daraus wird.`);
  out.push(`- Zeit zählt: Reisen, Rasten und Suchen kosten Zeit („advanceTime“, „moveParty“ mit „hours“). Uhren rücken mit den Tagen vor. Kündige Folgen an, bevor sie eintreten, und lass die Gruppe Uhren durch gute Ideen anhalten oder zurückdrehen.`);
  out.push(`- Jede neue Person kommt ins Protokoll („addNpc“), jede Veränderung auch („updateNpc“, „trust“ mit kurzer Erinnerung). Personen verhalten sich nach ihrem Vertrauen und ihren Erinnerungen.`);
  out.push(`- Ziele, Schwächen und Bindungen der Helden stehen oben. Greif in jeder Sitzung mindestens eines davon auf. Spielt jemand seine Schwäche aus, obwohl es schadet: „heroPoint“.`);
  out.push(`- Briefe, Inschriften und Aushänge gibst du als Fundstück („giveHandout“ oder „addHandout“), statt sie nur vorzulesen.`);
  out.push(`- Helden bei 0 TP würfeln in ihrem Zug Rettungswürfe gegen den Tod (ab 10 Erfolg, 1 = zwei Fehlschläge, 20 = steht mit 1 TP auf). Schaden bei 0 TP = Fehlschlag, kritisch = zwei. Heilung weckt sofort.`);
  out.push(`- Gegenstände immer mit Namen aus dem Katalog vergeben.`);
  out.push(`- Wenn wir „Änderungen bitte“ sagen, fasse alle Änderungen seit der letzten Zusammenfassung als JSON in genau diesem Format zusammen (nur benötigte Einträge; Namen exakt wie oben; Ziel „Gruppe“ für das Gruppeninventar; delta negativ = Abzug):`);
  out.push('```json');
  out.push(CHANGE_FORMAT_HELP);
  out.push('```');
  out.push(`Gültige Kategorien für Gegenstände: ${Object.keys(CATEGORY_LABELS).join(', ')}. Ortstypen: kingdom, city, village, forest, mountain, river, lake, ruin, dungeon, special.`);
  return out.join('\n');
}

const TERRAIN_CHAR: Record<Terrain, string> = { baum: 'B', busch: ',', fels: 'F', wasser: '~', wand: '#', tisch: 'T', fass: 'o', kiste: 'K', saeule: 'S', grab: '+', feuer: '*', zelt: 'Z', stand: 'M', brunnen: 'O', altar: 'A', gitter: '|', statue: 'X', erz: '%', boot: 'U' };
const TERRAIN_NAME: Record<string, string> = { B: 'Baum', ',': 'Gebüsch (begehbar)', F: 'Felsen', '~': 'Wasser', '#': 'Wand/Hindernis', T: 'Tisch', o: 'Fass', K: 'Kiste', S: 'Säule', '+': 'Grabstein', '*': 'Feuer', Z: 'Zelt', M: 'Marktstand', O: 'Brunnen', A: 'Altar', '|': 'Gitter', X: 'Statue', '%': 'Erzhaufen', U: 'Boot' };

/** Offener Kampf mit Positionen und einer Textkarte der Arena. */
export function combatForDm(c: Campaign): string {
  const cb = c.combat!;
  const out: string[] = [];
  const arena = cb.arenaId ? ARENA_BY_ID[cb.arenaId] : undefined;
  const ord = [...cb.units].filter((u) => u.initiative !== null).sort((a, b) => (b.initiative! - a.initiative!) || (a.side === 'player' ? -1 : 1) || a.name.localeCompare(b.name));
  const active = cb.started ? ord[cb.turnIndex] : undefined;
  out.push(`## ${cb.started ? 'Laufender' : 'Vorbereiteter'} Kampf: ${cb.name}${arena ? ` (Arena ${arena.id})` : ''}${cb.started ? `, Runde ${cb.round}, am Zug: ${active?.name ?? '–'}` : ', noch nicht begonnen'}`);
  out.push(`Raster ${cb.cols}×${cb.rows} Felder: Spalten A–${colName(cb.cols - 1)} (links → rechts), Zeilen 1–${cb.rows} (oben → unten), 1 Feld = 1,5 m.`);
  out.push(`Wenn dieser Kampf nicht mehr läuft: im Protokoll „endCombat“ ausgeben.`);
  const nums = new Map(cb.units.map((u, i) => [u.id, i + 1]));
  cb.units.forEach((u) => {
    const ch = u.characterId ? c.characters.find((x) => x.id === u.characterId) : undefined;
    const hp = ch ? ch.hp : u.hp, max = ch ? ch.maxHp : u.maxHp;
    const ac = ch ? effectiveStats(ch).ac : u.ac;
    const cond = ch ? ch.conditions : u.conditions;
    const extra = ch && ch.hp === 0 ? ` – ${DEATH_LABELS[deathState(ch)]} (Erfolge ${ch.deathSaves.successes}/3, Fehlschläge ${ch.deathSaves.failures}/3)` : !ch && hp === 0 ? ' – besiegt' : '';
    out.push(`- [${nums.get(u.id)}] ${u.name} (${u.side === 'enemy' ? 'Gegner' : u.side === 'ally' ? 'Verbündeter' : 'Held'}) auf ${cellName(u.x, u.y)}: TP ${hp}/${max}, RK ${ac}, Bewegung ${ch ? effectiveStats(ch).speed : u.speed} m, Initiative ${u.initiative ?? '–'}${cond.length ? `, Zustände: ${cond.join(', ')}` : ''}${extra}`);
  });
  // Abstände zwischen Helden und Gegnern
  const heroes = cb.units.filter((u) => u.side !== 'enemy' && u.x !== null);
  const foes = cb.units.filter((u) => u.side === 'enemy' && u.x !== null && u.hp > 0);
  if (heroes.length && foes.length) out.push(`Abstände: ${heroes.map((h) => `${h.name} → ${foes.map((f) => `${f.name} ${gridDistanceMeters(h.x!, h.y!, f.x!, f.y!).toLocaleString('de-DE')} m`).join(', ')}`).join(' | ')}`);
  // Textkarte
  const lines: string[] = [];
  lines.push('    ' + Array.from({ length: cb.cols }, (_, x) => colName(x).padEnd(3)).join(''));
  const used = new Set<string>();
  for (let y = 0; y < cb.rows; y++) {
    let row = String(y + 1).padStart(2) + '  ';
    for (let x = 0; x < cb.cols; x++) {
      const u = cb.units.find((v) => v.x === x && v.y === y);
      if (u) { row += String(nums.get(u.id)).padEnd(3); continue; }
      const o = cb.obstacles.find((p) => p.x === x && p.y === y);
      const ch = o ? (o.t ? TERRAIN_CHAR[o.t as Terrain] ?? '#' : '#') : '.';
      if (o) used.add(ch);
      row += ch.padEnd(3);
    }
    lines.push(row.trimEnd());
  }
  out.push('Karte (Zahl = Einheit wie oben, . = frei):');
  out.push('```');
  out.push(...lines);
  out.push('```');
  if (used.size) out.push(`Legende: ${[...used].map((k) => `${k} = ${TERRAIN_NAME[k] ?? 'Hindernis'}${k === ',' ? '' : ' (blockiert)'}`).join(', ')}`);
  return out.join('\n');
}
