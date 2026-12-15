// Startwelt „Eldoria“. Die meisten Orte sind zu Beginn unentdeckt und werden vom Spielleiter freigeschaltet.
import type { Campaign, GameMap, MapArea, MapMarker, MarkerType, Npc, Quest, EnemyTemplate, Item } from './types';
import { SCHEMA_VERSION } from './types';
import { uid } from './id';

export const WORLD_W = 1600;
export const WORLD_H = 1100;

function m(type: MarkerType, name: string, x: number, y: number, discovered: boolean, description: string, knownInfo = '', dmNotes = ''): MapMarker {
  return { id: uid(), type, name, x, y, discovered, description, knownInfo, dmNotes };
}

function area(name: string, x: number, y: number, w: number, h: number, discovered: boolean, description: string, dmNotes = '', kind: MapArea['kind'] = 'room'): MapArea {
  return { id: uid(), name, x, y, w, h, discovered, description, dmNotes, kind };
}

export function item(name: string, category: Item['category'], opts: Partial<Item> = {}): Item {
  const icons: Record<Item['category'], string> = { waffe: 'sword', ruestung: 'shield', trank: 'flask', nahrung: 'food', quest: 'scroll', magisch: 'sparkles', sonstiges: 'package' };
  return { id: uid(), name, description: '', category, quantity: 1, value: 0, rarity: 'gewoehnlich', icon: icons[category], ...opts };
}

export function createSeedCampaign(): Campaign {
  const now = new Date().toISOString();
  const worldId = uid();
  const tavernId = uid();
  const caveId = uid();

  const dornhain = m('village', 'Dornhain', 690, 615, true,
    'Ein kleines Bauerndorf am Rand des Raunwalds. Fachwerkhäuser, eine Mühle und die Taverne „Zum Goldenen Krug“.',
    'Seit einigen Wochen verschwinden Schafe. Die Bauern sprechen von Lichtern im Wald.',
    'Goblins aus den Höhlen im Norden stehlen das Vieh – und auf Befehl Morvans auch Knochen vom alten Friedhof.');
  dornhain.linkedMapId = tavernId;

  const caves = m('dungeon', 'Goblinhöhlen', 640, 430, false,
    'Ein feuchtes Höhlensystem am Nordrand des Raunwalds.', '',
    'Unterschlupf von Skrabb Zahnlos und etwa acht Goblins. Im hinteren Teil: Brief von Morvan mit dem Siegel einer Schlange.');
  caves.linkedMapId = caveId;

  const markers: MapMarker[] = [
    m('kingdom', 'Königreich Aurelheim', 400, 668, true, 'Fruchtbares Kernland mit Feldern, Flüssen und der Königsstadt Aurelion.', 'Regiert von Königin Ilsabeth II.'),
    m('kingdom', 'Kaltmark', 700, 240, true, 'Raues Nordland mit langen Wintern. Treu dem Bündnis mit Aurelheim.'),
    m('kingdom', 'Sonnenreich Saphar', 905, 1050, true, 'Handelsreich jenseits der Südberge, berühmt für Gewürze und Seide.'),
    m('kingdom', 'Die Grenzlande', 1300, 640, true, 'Wildes, kaum besiedeltes Land im Osten. Kein König herrscht hier.', 'Gefährlich – wer dorthin reist, kommt nicht immer zurück.'),
    dornhain,
    m('city', 'Aurelion', 430, 560, true, 'Die Königsstadt mit weißen Mauern und dem Sonnenpalast.', 'Sitz von Königin Ilsabeth und der Stadtwache.', 'Hauptmann Elric Falkenstein ahnt etwas von Morvans Rückkehr, hat aber keine Beweise.'),
    m('city', 'Weidenfurt', 555, 725, true, 'Flusshafen am Silberlauf. Hier kreuzen sich die Handelswege.', 'Gute Märkte, zwielichtige Hafenkneipen.'),
    m('village', 'Mühlbach', 830, 700, true, 'Ein Müllerdorf an einem Seitenarm des Silberlaufs.'),
    m('village', 'Graufurt', 985, 625, false, 'Ein ärmliches Dorf an der Grenze zu den Grenzlanden.', '', 'Die Bewohner sind von Morvans Kultisten eingeschüchtert.'),
    m('village', 'Frostheim', 600, 175, false, 'Fischerdorf an einem eisigen Fjord.'),
    m('city', 'Nordwacht', 830, 225, false, 'Festungsstadt der Kaltmark am Fuß des Eisenzahn-Gebirges.'),
    m('city', 'Sandhafen', 720, 965, false, 'Bunte Hafenstadt Saphars voller Händler aus aller Welt.'),
    m('forest', 'Der Raunwald', 600, 500, true, 'Ein alter, dichter Wald. Man sagt, die Bäume flüstern.', 'Jäger meiden den nördlichen Teil.'),
    m('mountain', 'Eisenzahn-Gebirge', 1060, 330, true, 'Zerklüftete Gipfel, deren Spitzen das ganze Jahr Schnee tragen.'),
    m('river', 'Silberlauf', 870, 430, true, 'Der große Fluss Aurelheims, von den Bergen bis ins Westmeer.'),
    m('lake', 'Spiegelsee', 785, 560, true, 'Ein stiller See, dessen Wasser an windstillen Tagen wie Glas wirkt.', 'Fischer erzählen von einem versunkenen Turm.', 'Auf dem Grund liegt der Eingang zu einem alten Elfenheiligtum.'),
    caves,
    m('ruin', 'Ruinen von Kael-Thorn', 1090, 560, false, 'Die Reste einer Festung aus einem vergessenen Krieg.', '', 'Hauptquartier von Morvan dem Bleichen. Hier sammelt er die Knochen für das Ritual.'),
    m('dungeon', 'Grabmal des Wurmkönigs', 1190, 385, false, 'Ein in den Fels gehauenes Grab hinter einem Wasserfall.', '', 'Ruhestätte des Wurmkönigs Vharoth. Ziel von Morvans Ritual – Finale von Akt 1.'),
    m('dungeon', 'Grimmfels-Binge', 1000, 290, false, 'Eine verlassene Zwergenmine.', '', 'Bewohnt von Riesenspinnen. Enthält eine runenverzierte Axt (+1).'),
    m('ruin', 'Wüstentempel', 1010, 985, false, 'Ein halb im Sand versunkener Tempel.'),
    m('special', 'Die Hohle Eiche', 545, 455, false, 'Ein uralter, innen hohler Baum mitten im Raunwald.', '', 'Heimat der Dryade Lysara. Sie weiß, wo die Goblinhöhlen liegen, und verlangt dafür einen Gefallen.'),
    m('special', 'Turm des Sternsehers', 300, 385, false, 'Ein schlanker Turm auf einer Klippe über dem Westmeer.', '', 'Der Astronom Quillon kann die Schlangensiegel deuten.'),
    m('special', 'Steinkreis der Alten', 905, 470, false, 'Mannshohe Steine auf einem kahlen Hügel.', '', 'Bei Vollmond öffnet sich hier ein Pfad ins Feenreich.'),
    m('special', 'Schwarzmoor', 1210, 735, false, 'Ein nebliges Moor voller Irrlichter.'),
    m('special', 'Leuchtturm am Sturmkap', 175, 875, false, 'Ein verlassener Leuchtturm an der Südwestküste.'),
    m('special', 'Kloster Morgenrot', 1050, 805, false, 'Ein Bergkloster, in dem Mönche alte Schriften hüten.', '', 'Bruder Anselm besitzt eine Chronik über Vharoth.'),
    m('mountain', 'Drachenzahn', 1255, 250, false, 'Ein einzelner, schwarzer Gipfel.', '', 'Hier schläft ein junger Schwarzdrache.'),
  ];

  const world: GameMap = {
    id: worldId, name: 'Eldoria', kind: 'world', background: 'eldoria-world', width: WORLD_W, height: WORLD_H,
    description: 'Die bekannte Welt.', markers, areas: [], createdAt: now,
  };

  const tavern: GameMap = {
    id: tavernId, name: 'Taverne „Zum Goldenen Krug“', kind: 'local', background: 'parchment', width: 1200, height: 800,
    description: 'Die einzige Taverne in Dornhain.', parentLocationId: dornhain.id, createdAt: now,
    areas: [
      area('Schankraum', 80, 80, 620, 420, true, 'Lange Holztische, ein großer Kamin, der Geruch von Eintopf.'),
      area('Küche', 700, 80, 300, 240, true, 'Martas Reich. Kupfertöpfe und Kräuterbündel.'),
      area('Gästezimmer', 700, 320, 300, 180, true, 'Drei kleine Zimmer mit Strohbetten.'),
      area('Keller', 80, 520, 420, 200, false, 'Fässer, Kisten und ein feuchter Geruch.', 'Hinter einem Weinfass liegt ein alter Schmugglergang Richtung Wald.'),
    ],
    markers: [
      { ...m('door', 'Eingangstür', 380, 80, true, 'Schwere Eichentür.') },
      { ...m('npc', 'Marta Krugfeld', 820, 180, true, 'Die Wirtin.') },
      { ...m('npc', 'Ysolde die Graue', 200, 200, true, 'Eine Fremde in grauem Mantel sitzt allein am Fenster.') },
      { ...m('door', 'Kellerluke', 300, 500, true, 'Eine Falltür hinter dem Tresen.') },
      { ...m('secret', 'Schmugglergang', 110, 680, false, 'Ein enger Gang hinter einem Weinfass.', '', 'Führt nach 300 m in den Raunwald.') },
    ],
  };

  const cave: GameMap = {
    id: caveId, name: 'Goblinhöhlen', kind: 'dungeon', background: 'grid', width: 1200, height: 800,
    description: 'Höhlensystem der Goblins am Rand des Raunwalds.', parentLocationId: caves.id, createdAt: now,
    areas: [
      area('Höhleneingang', 40, 320, 200, 160, false, 'Ein dunkler Spalt im Fels, Knochen am Boden.', 'Zwei Goblin-Wachen dösen hier.'),
      area('Gang', 240, 370, 200, 60, false, 'Ein enger, feuchter Gang.', '', 'corridor'),
      area('Wachraum', 440, 280, 240, 240, false, 'Ein Lagerfeuer, Schlafstellen aus Fellen.', 'Vier Goblins würfeln hier.'),
      area('Pferch', 440, 560, 240, 180, false, 'Ein Gatter mit verängstigten Schafen.'),
      area('Skrabbs Thronsaal', 760, 240, 320, 300, false, 'Ein grob gezimmerter Thron aus Knochen und Holz.', 'Skrabb Zahnlos + zwei Leibwächter. Brief von Morvan in der Truhe.'),
      area('Geheime Schatzkammer', 860, 580, 220, 160, false, 'Eine kleine Kammer.', 'Truhe: 45 Gold, Heiltrank, Ring des Schutzes (+1 RK).', 'secret'),
    ],
    markers: [
      { ...m('trap', 'Stolperdraht', 300, 400, false, 'Ein Draht mit Glöckchen.', '', 'Wahrnehmung SG 12. Löst Alarm aus.') },
      { ...m('door', 'Holzgatter', 640, 560, false, 'Gatter zum Pferch.') },
      { ...m('secret', 'Lose Felsplatte', 960, 545, false, 'Eine Felsplatte, die hohl klingt.', '', 'Nachforschungen SG 14 → Schatzkammer.') },
      { ...m('treasure', 'Truhe', 1000, 300, false, 'Eine beschlagene Truhe.', '', 'Brief von Morvan, 20 Gold.') },
    ],
  };

  const quests: Quest[] = [
    { id: uid(), title: 'Der Schatten über Dornhain', description: 'In Dornhain geschehen seltsame Dinge. Findet heraus, was hinter den Vorfällen steckt.', giver: 'Bertolt Ährenfeld', status: 'aktiv', reward: 'Die Dankbarkeit des Dorfes – und vielleicht mehr', locationId: dornhain.id, locationName: 'Dornhain', hints: 'Lichter im Raunwald. Aufgewühlte Gräber auf dem Friedhof?', receivedAt: now, isMain: true, dmNotes: 'Führt über die Goblinhöhlen nach Kael-Thorn und schließlich zum Grabmal des Wurmkönigs.' },
    { id: uid(), title: 'Die verschwundenen Schafe', description: 'Bauer Hennig vermisst sieben Schafe. Findet sie oder den Dieb.', giver: 'Bauer Hennig', status: 'aktiv', reward: '25 Gold', locationId: dornhain.id, locationName: 'Dornhain', hints: 'Spuren führen nach Norden in den Wald.', receivedAt: now, isMain: false, dmNotes: 'Die Schafe sind im Pferch der Goblinhöhlen.' },
    { id: uid(), title: 'Ein Brief nach Aurelion', description: 'Ein versiegelter Brief soll Hauptmann Falkenstein erreichen.', giver: 'Ysolde die Graue', status: 'unbekannt', reward: '50 Gold', locationName: 'Aurelion', hints: '', receivedAt: now, isMain: false, dmNotes: 'Ysolde bietet die Quest an, wenn die Gruppe ihr Vertrauen gewinnt.' },
  ];

  const npcs: Npc[] = [
    { id: uid(), name: 'Marta Krugfeld', description: 'Rundliche Wirtin mit Mehl an den Händen und einem lauten Lachen.', personality: 'Herzlich, neugierig, kennt jeden Klatsch.', location: 'Dornhain – Goldener Krug', relation: 'freundlich', knownInfo: 'Hat die Lichter im Wald selbst gesehen.', secrets: 'Ihr verstorbener Mann war Schmuggler – sie kennt den Gang im Keller.', status: 'lebendig', known: true, important: true },
    { id: uid(), name: 'Bertolt Ährenfeld', description: 'Weißhaariger Dorfältester mit Gehstock.', personality: 'Besorgt, bedächtig, stur.', location: 'Dornhain', relation: 'freundlich', knownInfo: 'Hat die Gruppe gebeten, den Vorfällen nachzugehen.', secrets: 'Hat Angst, dass der alte Fluch des Wurmkönigs zurückkehrt – sein Großvater kämpfte gegen ihn.', status: 'lebendig', known: true, important: true },
    { id: uid(), name: 'Ysolde die Graue', description: 'Hochgewachsene Frau in grauem Reisemantel, eine Narbe über dem linken Auge.', personality: 'Wortkarg, wachsam, prüfend.', location: 'Dornhain – Goldener Krug', relation: 'neutral', knownInfo: 'Eine Reisende, die seit drei Tagen in der Taverne wohnt.', secrets: 'Agentin des Ordens der Wachenden Flamme. Jagt Morvan seit Jahren.', status: 'lebendig', known: true, important: true },
    { id: uid(), name: 'Skrabb Zahnlos', description: 'Ein feister Goblinhäuptling mit Krone aus Blech.', personality: 'Feige, gierig, prahlerisch.', location: 'Goblinhöhlen', relation: 'feindlich', knownInfo: '', secrets: 'Arbeitet für Morvan, weil er ihm Gold versprochen hat. Verrät ihn sofort, wenn sein Leben bedroht ist.', status: 'lebendig', known: false, important: false },
    { id: uid(), name: 'Morvan der Bleiche', description: 'Ein hagerer Nekromant mit pergamentfarbener Haut.', personality: 'Kalt, geduldig, besessen.', location: 'Ruinen von Kael-Thorn', relation: 'feindlich', knownInfo: '', secrets: 'Will den Wurmkönig Vharoth erwecken. Braucht dafür die Knochen von sieben Helden vom Friedhof in Dornhain.', status: 'lebendig', known: false, important: true },
    { id: uid(), name: 'Hauptmann Elric Falkenstein', description: 'Kommandant der Stadtwache von Aurelion.', personality: 'Pflichtbewusst, misstrauisch gegenüber Abenteurern.', location: 'Aurelion', relation: 'unbekannt', knownInfo: '', secrets: 'Hat Berichte über Kultisten in Graufurt, die der Hof ignoriert.', status: 'lebendig', known: false, important: false },
  ];

  const enemies: EnemyTemplate[] = [
    { id: uid(), name: 'Goblin', maxHp: 7, ac: 15, speed: 9, initiativeBonus: 2, attacks: 'Krummsäbel +4 (1W6+2), Kurzbogen +4 (1W6+2)', notes: 'Flinke Flucht: Rückzug oder Verstecken als Bonusaktion.' },
    { id: uid(), name: 'Goblin-Boss', maxHp: 21, ac: 17, speed: 9, initiativeBonus: 2, attacks: '2× Krummsäbel +4 (1W6+2)', notes: 'Kann einen Treffer auf einen benachbarten Goblin umlenken.' },
    { id: uid(), name: 'Wolf', maxHp: 11, ac: 13, speed: 12, initiativeBonus: 2, attacks: 'Biss +4 (2W4+2), Ziel kann umgeworfen werden', notes: 'Rudeltaktik: Vorteil, wenn ein Verbündeter neben dem Ziel steht.' },
    { id: uid(), name: 'Skelett', maxHp: 13, ac: 13, speed: 9, initiativeBonus: 2, attacks: 'Kurzschwert +4 (1W6+2), Kurzbogen +4 (1W6+2)', notes: 'Anfällig für Wuchtschaden.' },
    { id: uid(), name: 'Zombie', maxHp: 22, ac: 8, speed: 6, initiativeBonus: -2, attacks: 'Hieb +3 (1W6+1)', notes: 'Untote Zähigkeit: Bei 0 TP KON-Rettungswurf, um bei 1 TP zu bleiben.' },
    { id: uid(), name: 'Bandit', maxHp: 11, ac: 12, speed: 9, initiativeBonus: 1, attacks: 'Krummsäbel +3 (1W6+1), Leichte Armbrust +3 (1W8+1)', notes: '' },
    { id: uid(), name: 'Ork', maxHp: 15, ac: 13, speed: 9, initiativeBonus: 1, attacks: 'Zweihandaxt +5 (1W12+3)', notes: 'Aggressiv: Bonusaktion Bewegung auf einen Feind zu.' },
    { id: uid(), name: 'Riesenspinne', maxHp: 26, ac: 14, speed: 9, initiativeBonus: 3, attacks: 'Biss +5 (1W8+3 plus 2W8 Gift)', notes: 'Netz: Ziel wird festgesetzt.' },
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    id: uid(),
    name: 'Die Chroniken von Eldoria',
    createdAt: now,
    updatedAt: now,
    revision: 0,
    chapter: 'Kapitel 1 – Ankunft in Dornhain',
    ingameDate: '3. Tag des Erntemonds',
    partyGold: 20,
    partyResources: [
      { id: uid(), name: 'Rationen', current: 10, max: 20 },
      { id: uid(), name: 'Fackeln', current: 6, max: 10 },
      { id: uid(), name: 'Seil (Meter)', current: 15 },
    ],
    partyInventory: [
      item('Heiltrank', 'trank', { quantity: 2, value: 50, description: 'Heilt 2W4 + 2 Trefferpunkte.', rarity: 'gewoehnlich', weight: 0.25 }),
      item('Zelt für zwei Personen', 'sonstiges', { value: 2, weight: 10 }),
      item('Karte der Umgebung', 'quest', { description: 'Eine grobe Karte von Dornhain und dem Raunwald, gezeichnet von Bertolt.' }),
    ],
    characters: [],
    maps: [world, tavern, cave],
    activeWorldMapId: worldId,
    party: { mapId: worldId, x: dornhain.x, y: dornhain.y, locationId: dornhain.id },
    quests,
    journal: [
      { id: uid(), date: now, ingameDate: '3. Tag des Erntemonds', title: 'Ankunft in Dornhain', text: 'Unsere Reise führt uns nach Dornhain, einem kleinen Dorf am Rand des Raunwalds. In der Taverne „Zum Goldenen Krug“ hören wir von verschwundenen Schafen und seltsamen Lichtern im Wald.', important: true, tags: ['Beginn'] },
    ],
    npcs,
    enemies,
    combat: null,
    diceLog: [],
    tasks: [
      { id: uid(), text: 'Mit Marta über die Lichter im Wald sprechen', done: false },
      { id: uid(), text: 'Die Spuren bei Hennigs Weide untersuchen', done: false },
    ],
    dmBriefing:
      'Hintergrund: Vor 300 Jahren wurde der Wurmkönig Vharoth von sieben Helden besiegt und im Eisenzahn-Gebirge begraben. Die Helden ruhen auf dem Friedhof von Dornhain. ' +
      'Der Nekromant Morvan der Bleiche will Vharoth erwecken und braucht dafür ihre Knochen. Er hat den Goblinhäuptling Skrabb Zahnlos angeheuert, die Gräber zu plündern – die Goblins stehlen nebenbei Schafe. ' +
      'Akt 1: Dornhain → Goblinhöhlen (Brief mit Schlangensiegel) → Ruinen von Kael-Thorn → Grabmal des Wurmkönigs. ' +
      'Verbündete: Ysolde die Graue (Orden der Wachenden Flamme), die Dryade Lysara (Hohle Eiche), der Sterndeuter Quillon (Turm des Sternsehers). ' +
      'Ton: Abenteuerlich, für Einsteiger – Kämpfe eher leicht, Rätsel und Gespräche wichtig.',
  };
}
