// Erzeugt die Textzusammenfassung „Spielstand für Dungeon Master kopieren“.
import type { Campaign, Character, Item } from './types';
import { ABILITIES, type Ability } from './types';
import { ABILITY_LABELS, abilityMod, fmtMod, initiative, passivePerception, proficiencyBonus, attackBonus, spellSaveDc, spellAttackBonus, spellMod, savingThrowBonus, skillBonus, SKILLS, MARKER_LABELS, NPC_RELATION_LABELS, NPC_STATUS_LABELS, CATEGORY_LABELS } from './rules';
import { spellInfo } from './spells';
import { allEnemyTemplates, ENCOUNTERS } from './encounters';
import { ARENAS } from './arenas';
import { catalogForDm } from './catalog';
import { CHANGE_FORMAT_HELP } from './changes';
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
  lines.push(`Zustände: ${c.conditions.length ? c.conditions.join(', ') : 'keine'}`);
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
  out.push(`Kampagne: ${c.name} | ${c.chapter || 'Kein Kapitel'} | Spieldatum: ${c.ingameDate || '–'} | Stand: Revision ${c.revision}, ${new Date().toLocaleString('de-DE')}`);
  out.push(`Hinweis: Die Eldoria-App ist die verbindliche Quelle für alle Spielwerte. Bitte keine Werte erfinden, sondern die hier genannten verwenden.`);
  if (opts.includeDmSecrets) out.push(`⚠ Enthält Spielleiter-Geheimnisse – nicht vor den Spielern vorlesen.`);
  out.push('');
  out.push(`## Aufenthaltsort`);
  out.push(loc ? `${loc.mk.name} (${MARKER_LABELS[loc.mk.type]}, Karte „${loc.map.name}“)${loc.mk.description ? ` – ${loc.mk.description}` : ''}` : `Freie Position auf der Karte „${world.name}“ (x ${Math.round(c.party.x)}, y ${Math.round(c.party.y)})`);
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

  const npcs = c.npcs.filter((n) => opts.includeDmSecrets || n.known);
  out.push(`## Wichtige NPCs`);
  if (!npcs.length) out.push('Keine.');
  npcs.forEach((n) => {
    out.push(`- ${n.name}${!n.known ? ' [der Gruppe noch unbekannt]' : ''} – ${n.location || '?'} – ${NPC_RELATION_LABELS[n.relation]}, ${NPC_STATUS_LABELS[n.status]}. ${n.description}${n.personality ? ` Persönlichkeit: ${n.personality}` : ''}${n.knownInfo ? ` Bekannt: ${n.knownInfo}` : ''}`);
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
  if (c.combat?.started) {
    out.push('');
    out.push(`## Laufender Kampf: ${c.combat.name}, Runde ${c.combat.round}`);
    c.combat.units.forEach((u) => {
      const ch = u.characterId ? c.characters.find((x) => x.id === u.characterId) : undefined;
      out.push(`- ${u.name} (${u.side === 'enemy' ? 'Gegner' : u.side === 'ally' ? 'Verbündeter' : 'Spieler'}): TP ${ch ? ch.hp : u.hp}/${ch ? ch.maxHp : u.maxHp}, RK ${u.ac}, Initiative ${u.initiative ?? '–'}`);
    });
  }

  out.push('');
  out.push(`## Gegner (Werte für Kämpfe)`);
  allEnemyTemplates(c).forEach((e) => out.push(`- ${e.name}: TP ${e.maxHp}, RK ${e.ac}, Bewegung ${e.speed} m, Initiative ${fmtMod(e.initiativeBonus)}, Angriffe: ${e.attacks}${e.notes ? `. ${e.notes}` : ''}`));

  out.push('');
  out.push(`## Kampfarenen (für „startCombat“ – ID angeben)`);
  const byTheme = new Map<string, string[]>();
  ARENAS.forEach((a) => byTheme.set(a.theme, [...(byTheme.get(a.theme) ?? []), `${a.id} ${a.name} (${a.cols}×${a.rows})`]));
  byTheme.forEach((list, theme) => out.push(`- ${theme}: ${list.join('; ')}`));
  out.push(`Fertige Begegnungen: ${ENCOUNTERS.map((e) => `${e.name} [${e.arena}: ${e.enemies.map((x) => `${x.count}× ${x.name}`).join(', ')}]`).join('; ')}`);

  out.push('');
  out.push(`## Ausrüstungskatalog (diese Namen verwenden – Werte und Aussehen ergänzt die App automatisch)`);
  out.push(catalogForDm());
  out.push('Magische Varianten: Name mit „+1“, „+2“ oder „+3“ und dazu "magicBonus" angeben.');

  out.push('');
  out.push(`## So arbeitest du mit der Eldoria-App`);
  out.push(`- Die Spieler würfeln selbst in der App. Die App kennt alle Boni (Angriffe, Zauber, Fertigkeiten) – nenne nur, WAS gewürfelt werden soll und den Schwierigkeitsgrad (SG).`);
  out.push(`- Für einen Kampf: Gib im JSON „startCombat“ mit Arena-ID und Gegnern aus der Gegnerliste an. Die App stellt alles auf, die Spieler würfeln Initiative und die Gegner greifen über Knöpfe an.`);
  out.push(`- Gegenstände immer mit Namen aus dem Katalog vergeben.`);
  out.push(`- Wenn wir „Änderungen bitte“ sagen, fasse alle Änderungen seit der letzten Zusammenfassung als JSON in genau diesem Format zusammen (nur benötigte Einträge; Namen exakt wie oben; Ziel „Gruppe“ für das Gruppeninventar; delta negativ = Abzug):`);
  out.push('```json');
  out.push(CHANGE_FORMAT_HELP);
  out.push('```');
  out.push(`Gültige Kategorien für Gegenstände: ${Object.keys(CATEGORY_LABELS).join(', ')}. Ortstypen: kingdom, city, village, forest, mountain, river, lake, ruin, dungeon, special.`);
  return out.join('\n');
}
