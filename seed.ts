// Startwelt „Eldoria“. Die meisten Orte sind zu Beginn unentdeckt und werden vom Spielleiter freigeschaltet.
import type { Campaign, GameMap, MapArea, MapMarker, MarkerType, Quest, EnemyTemplate, Item } from './types';
import { SCHEMA_VERSION } from './types';
import { uid } from './id';
import { ENEMY_LIBRARY } from './monsters';
import { seedClocks, seedHandouts, seedNpcs } from './lore';
import { START_TIME, formatDate } from './time';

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
  const villageId = uid();
  const graveId = uid();
  const tavernId = uid();
  const caveId = uid();

  const dornhain = m('village', 'Dornhain', 690, 615, true,
    'Ein kleines Bauerndorf am Rand des Raunwalds. Fachwerkhäuser, eine Mühle und die Taverne „Zum Goldenen Krug“.',
    'Seit einigen Wochen verschwinden Schafe. Die Bauern sprechen von Lichtern im Wald.',
    'Goblins aus den Höhlen im Norden stehlen das Vieh – und auf Befehl Morvans die Knochen der sieben Helden vom alten Friedhof. Die grünlichen Lichter sind „Totenlichter“: verzauberte Laternen, die über den richtigen Gräbern aufleuchten.');
  dornhain.linkedMapId = villageId;

  const caves = m('dungeon', 'Goblinhöhlen', 640, 430, false,
    'Ein feuchtes Höhlensystem am Nordrand des Raunwalds.', '',
    'Unterschlupf von Skrabb Zahnlos und etwa sechs Goblins. Im hinteren Teil: Brief mit dem Schlangensiegel (Fundstück).');
  caves.linkedMapId = caveId;

  const markers: MapMarker[] = [
    m('kingdom', 'Königreich Aurelheim', 400, 668, true, 'Fruchtbares Kernland mit Feldern, Flüssen und der Königsstadt Aurelion.', 'Regiert von Königin Ilsabeth II.'),
    m('kingdom', 'Kaltmark', 700, 240, true, 'Raues Nordland mit langen Wintern. Treu dem Bündnis mit Aurelheim.'),
    m('kingdom', 'Sonnenreich Saphar', 905, 1050, true, 'Handelsreich jenseits der Südberge, berühmt für Gewürze und Seide.'),
    m('kingdom', 'Die Grenzlande', 1300, 640, true, 'Wildes, kaum besiedeltes Land im Osten. Kein König herrscht hier.', 'Gefährlich – wer dorthin reist, kommt nicht immer zurück.'),
    dornhain,
    m('city', 'Aurelion', 430, 560, true, 'Die Königsstadt mit weißen Mauern und dem Sonnenpalast.', 'Sitz von Königin Ilsabeth und der Stadtwache.', 'Hauptmann Elric Falkenstein sammelt Berichte über Kultisten, hat aber keine Beweise. Sein Ahne Rodrik führte die sieben Helden an.'),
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
    m('ruin', 'Ruinen von Kael-Thorn', 1090, 560, false, 'Die Reste einer Festung aus einem vergessenen Krieg.', '', 'Hauptquartier von Morvan dem Bleichen. Hier sammelt er die Knochen der sechs Helden für das Ritual, das nur bei Vollmond gelingt.'),
    m('dungeon', 'Grabmal des Wurmkönigs', 1190, 385, false, 'Ein in den Fels gehauenes Grab hinter einem Wasserfall.', '', 'Ruhestätte des Wurmkönigs Vharoth. Ziel von Morvans Ritual – Finale von Akt 1.'),
    m('dungeon', 'Grimmfels-Binge', 1000, 290, false, 'Eine verlassene Zwergenmine.', '', 'Bewohnt von Riesenspinnen. Heimat von Brann Grimmfels, einem der sieben Helden. Enthält seine runenverzierte Axt (+1).'),
    m('ruin', 'Wüstentempel', 1010, 985, false, 'Ein halb im Sand versunkener Tempel.'),
    m('special', 'Die Hohle Eiche', 545, 455, false, 'Ein uralter, innen hohler Baum mitten im Raunwald.', '', 'Heimat der Dryade Lysara. Sie weiß, wo die Goblinhöhlen liegen. Ihr Gefallen: das verlorene Totenlicht zwischen ihren Wurzeln beseitigen.'),
    m('special', 'Turm des Sternsehers', 300, 385, false, 'Ein schlanker Turm auf einer Klippe über dem Westmeer.', '', 'Der Astronom Quillon kann das Schlangensiegel deuten und den Tag des Rituals berechnen (nächster Vollmond, sobald alle sechs Gräber leer sind).'),
    m('special', 'Steinkreis der Alten', 905, 470, false, 'Mannshohe Steine auf einem kahlen Hügel.', '', 'Nur bei Vollmond (15. Tag des Monats) öffnet sich hier ein Pfad ins Feenreich. Zugleich der einzige Ort, an dem Morvan erlöst werden kann.'),
    m('special', 'Schwarzmoor', 1210, 735, false, 'Ein nebliges Moor voller Irrlichter.'),
    m('special', 'Leuchtturm am Sturmkap', 175, 875, false, 'Ein verlassener Leuchtturm an der Südwestküste.'),
    m('special', 'Kloster Morgenrot', 1050, 805, false, 'Ein Bergkloster, in dem Mönche alte Schriften hüten.', '', 'Bruder Anselm hütet die Chronik über Vharoth. Ein Blatt fehlt.'),
    m('mountain', 'Drachenzahn', 1255, 250, false, 'Ein einzelner, schwarzer Gipfel.', '', 'Hier schläft ein junger Schwarzdrache.'),
  ];

  const world: GameMap = {
    id: worldId, name: 'Eldoria', kind: 'world', background: 'eldoria-world', width: WORLD_W, height: WORLD_H,
    description: 'Die bekannte Welt.', markers, areas: [], createdAt: now,
  };

  const place = (name: string, x: number, y: number, description: string, dmNotes = '', knownInfo = '') => m('special', name, x, y, true, description, knownInfo, dmNotes);
  const inn = place('Goldener Krug', 520, 380, 'Die einzige Taverne im Dorf. Aus dem Schornstein steigt immer Rauch.');
  inn.linkedMapId = tavernId;
  const graveyard = place('Alter Friedhof', 960, 200, 'Eine Mauer aus Feldsteinen, dahinter schiefe Kreuze und ein großer Stein.', 'Herz der Handlung: Hier liegen die sieben Helden. Jeder Abschnitt der Ritual-Uhr ist ein Grab.', 'Zwei Gräber wurden aufgewühlt. Die Leute sagen, es seien Tiere gewesen.');
  graveyard.linkedMapId = graveId;
  const village: GameMap = {
    id: villageId, name: 'Dornhain', kind: 'local', background: 'parchment', width: 1200, height: 800,
    description: 'Ein Dorf aus zwanzig Häusern, einer Mühle und zu vielen verschlossenen Fensterläden.', parentLocationId: dornhain.id, createdAt: now, areas: [],
    markers: [
      inn, graveyard,
      place('Haus des Ältesten', 640, 560, 'Bertolts Fachwerkhaus. Über der Tür hängt ein altes, stumpfes Schwert.', 'Das Schwert gehörte Odo Ährenfeld, einem der Sieben.'),
      place('Die Mühle', 260, 600, 'Das Rad dreht sich, aber der Müller lässt niemanden herein.', 'Er hat Angst um seinen Sohn Jost.'),
      place('Hennigs Weide', 900, 640, 'Zertrampeltes Gras, ein umgerissener Zaun und Wolle im Stacheldorn.', 'Überlebenskunst SG 10: kleine, nackte Füße, sechs oder sieben Paar. Spuren nach Norden. Nachforschungen SG 13: frisch vergrabener Menschenknochen.'),
      place('Dorfbrunnen', 580, 460, 'Hier erfährt man alles, was man wissen will, und vieles, was nicht stimmt.'),
      place('Weg in den Raunwald', 700, 90, 'Ein Trampelpfad verschwindet zwischen den ersten Bäumen.'),
    ],
  };

  const cemetery: GameMap = {
    id: graveId, name: 'Alter Friedhof', kind: 'local', background: 'parchment', width: 1200, height: 800,
    description: 'Sieben Gräber stehen im Kreis um einen großen Stein.', parentLocationId: graveyard.id, createdAt: now,
    areas: [area('Der Kreis der Sieben', 380, 200, 460, 400, true, 'Sieben alte Gräber um einen Stein. Zwei sind aufgewühlt, eines hat nie einen Namen getragen.')],
    markers: [
      { ...m('special', 'Der große Stein', 610, 400, true, 'Verwitterte Buchstaben, von Moos bedeckt. Die unterste Zeile ist zerstört.', '', 'Fundstück „Die Inschrift der Sieben“ geben. Nachforschungen SG 12: Die siebte Zeile wurde absichtlich herausgemeißelt.') },
      { ...m('note', 'Aufgewühltes Grab', 470, 290, true, 'Frische Erde, Spatenstiche. Tiere graben keine geraden Kanten.', '', 'Rodrik Falkenstein. Nachforschungen SG 11: grünliches Wachs am Rand.') },
      { ...m('note', 'Zweites offenes Grab', 740, 290, true, 'Der Sarg ist leer. Der Schmuck liegt noch darin.', '', 'Odo Ährenfeld. Wer Gold liegen lässt, sucht etwas anderes.') },
      { ...m('secret', 'Das namenlose Grab', 610, 560, false, 'Ein Grabstein ohne Inschrift. Hier wächst kein Gras.', '', 'Das siebte Grab ist und war immer leer. Es gehört Morvan.') },
      { ...m('door', 'Rostiges Tor', 600, 740, true, 'Es quietscht. Immer.') },
    ],
  };

  const tavern: GameMap = {
    id: tavernId, name: 'Taverne „Zum Goldenen Krug“', kind: 'local', background: 'parchment', width: 1200, height: 800,
    description: 'Die einzige Taverne in Dornhain.', parentLocationId: inn.id, createdAt: now,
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
      area('Höhleneingang', 40, 320, 200, 160, false, 'Ein dunkler Spalt im Fels, Knochen am Boden.', 'Ein Goblin döst hier, einer hält Wache.'),
      area('Gang', 240, 370, 200, 60, false, 'Ein enger, feuchter Gang.', '', 'corridor'),
      area('Wachraum', 440, 280, 240, 240, false, 'Ein Lagerfeuer, Schlafstellen aus Fellen.', 'Zwei Goblins würfeln um einen Stiefel. Ab Abschnitt 3 der Uhr „Angst in Dornhain“: Jost, der Müllerssohn, gefesselt in der Ecke.'),
      area('Pferch', 440, 560, 240, 180, false, 'Ein Gatter mit verängstigten Schafen.'),
      area('Skrabbs Thronsaal', 760, 240, 320, 300, false, 'Ein grob gezimmerter Thron aus Knochen und Holz.', 'Skrabb Zahnlos (Goblin-Boss) + Leibwache. Brief mit dem Schlangensiegel in der Truhe. Drei Totenlichter hängen an der Wand.'),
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
    { id: uid(), title: 'Der Schatten über Dornhain', description: 'In Dornhain geschehen seltsame Dinge. Findet heraus, was hinter den Vorfällen steckt.', giver: 'Bertolt Ährenfeld', status: 'aktiv', reward: 'Die Dankbarkeit des Dorfes – und vielleicht mehr', locationId: dornhain.id, locationName: 'Dornhain', hints: 'Grünliche Lichter im Raunwald.\nAufgewühlte Gräber auf dem alten Friedhof.', receivedAt: now, isMain: true, dmNotes: 'Friedhof → Goblinhöhlen (Brief) → Kael-Thorn → Grabmal des Wurmkönigs. Die Ritual-Uhr bestimmt, wie viel Zeit bleibt.' },
    { id: uid(), title: 'Die verschwundenen Schafe', description: 'Bauer Hennig vermisst sieben Schafe. Findet sie oder den Dieb.', giver: 'Bauer Hennig', status: 'aktiv', reward: '25 Gold', locationId: dornhain.id, locationName: 'Dornhain', hints: 'Spuren führen nach Norden in den Wald.', receivedAt: now, isMain: false, dmNotes: 'Die Schafe sind im Pferch der Goblinhöhlen.' },
    { id: uid(), title: 'Ein Brief nach Aurelion', description: 'Ein versiegelter Brief soll Hauptmann Falkenstein erreichen.', giver: 'Ysolde die Graue', status: 'unbekannt', reward: '50 Gold', locationName: 'Aurelion', hints: '', receivedAt: now, isMain: false, dmNotes: 'Ysolde bietet die Quest an, wenn die Uhr „Das Vertrauen der Grauen“ voll ist.' },
  ];

  const enemies: EnemyTemplate[] = ENEMY_LIBRARY.map((e) => ({ id: uid(), ...e }));

  return {
    schemaVersion: SCHEMA_VERSION,
    id: uid(),
    name: 'Die Chroniken von Eldoria',
    createdAt: now,
    updatedAt: now,
    revision: 0,
    chapter: 'Kapitel 1 – Ankunft in Dornhain',
    ingameDate: formatDate(START_TIME),
    time: { ...START_TIME },
    weatherSeed: Math.floor(Math.random() * 100000) + 1,
    clocks: seedClocks(),
    handouts: seedHandouts(),
    light: null,
    lastLongRest: START_TIME.day * 24 + START_TIME.hour - 11,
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
    maps: [world, village, cemetery, tavern, cave],
    activeWorldMapId: worldId,
    party: { mapId: worldId, x: dornhain.x, y: dornhain.y, locationId: dornhain.id },
    quests,
    journal: [
      { id: uid(), date: now, ingameDate: '3. Tag des Erntemonds', title: 'Ankunft in Dornhain', text: 'Unsere Reise führt uns nach Dornhain, einem kleinen Dorf am Rand des Raunwalds. In der Taverne „Zum Goldenen Krug“ hören wir von verschwundenen Schafen, grünlichen Lichtern im Wald und zwei aufgewühlten Gräbern.', important: true, tags: ['Beginn'] },
    ],
    npcs: seedNpcs(),
    enemies,
    combat: null,
    diceLog: [],
    tasks: [
      { id: uid(), text: 'Mit Marta über die Lichter im Wald sprechen', done: false },
      { id: uid(), text: 'Die Spuren bei Hennigs Weide untersuchen', done: false },
      { id: uid(), text: 'Sich den alten Friedhof ansehen', done: false },
    ],
    dmBriefing:
      'HINTERGRUND: Vor 300 Jahren (im Jahr 742) bezwangen sieben Helden den Wurmkönig Vharoth. Den letzten Stoß führte der Jüngste, Morvan. Das Blut des Wurms verfluchte ihn: Er kann nicht sterben. Aus Angst verstießen ihn die anderen, meldeten ihn als gefallen und meißelten später seinen Namen vom Stein. Sechs ruhen auf dem Friedhof von Dornhain, das siebte Grab ist leer. ' +
      'PLAN DES GEGNERS: Morvan der Bleiche will Vharoth wecken, damit sein Fluch endet. Dafür braucht er die Knochen der sechs und sich selbst als siebten, bei Vollmond, am Grabmal des Wurmkönigs. Der Goblinhäuptling Skrabb plündert für ihn die Gräber. Grüne Totenlichter zeigen den Goblins, unter welchem Stein sie graben müssen – das sind die „Lichter im Wald“. Die Schafe stehlen sie nebenbei. ' +
      'AKT 1: Dornhain und Friedhof → Goblinhöhlen (Brief mit Schlangensiegel) → Turm des Sternsehers oder Kloster Morgenrot (Wahrheit über den Siebten) → Ruinen von Kael-Thorn → Grabmal des Wurmkönigs. ' +
      'ZWEI ENDEN: Morvan besiegen, oder ihm bei Vollmond am Steinkreis der Alten seinen Namen zurückgeben. Beides ist gültig. Verrate die Wahrheit über den siebten Helden nur Stück für Stück. ' +
      'VERBÜNDETE: Ysolde die Graue (Orden der Wachenden Flamme), die Dryade Lysara, der Sterndeuter Quillon, Bruder Anselm, Hauptmann Falkenstein. ' +
      'TON: abenteuerlich, warm, manchmal unheimlich. Für Einsteiger: Kämpfe eher leicht, Rätsel und Gespräche wichtig. Jeder Hinweis soll auf mindestens zwei Wegen zu finden sein.',
  };
}
