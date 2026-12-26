// Reisen auf der Weltkarte: Entfernung, Dauer, Proviant, Nachtlager und Ereignisse unterwegs.
import type { Campaign, MapMarker, MarkerType } from './types';
import { WEATHER, weather, dayPart } from './time';

/** 1 Kartenpunkt = 100 m. Die bekannte Welt misst damit rund 160 × 110 km. */
export const KM_PER_PX = 0.1;
/** Länger als acht Stunden am Tag marschiert niemand freiwillig. */
export const MARCH_HOURS = 8;

export type Pace = 'vorsichtig' | 'normal' | 'eilig';
export const PACES: Record<Pace, { label: string; speed: number; hint: string }> = {
  vorsichtig: { label: 'Vorsichtig', speed: 0.7, hint: 'Langsamer, aber ihr bemerkt Gefahren zuerst.' },
  normal: { label: 'Normal', speed: 1, hint: 'Gleichmäßiger Schritt.' },
  eilig: { label: 'Eilig', speed: 1.35, hint: 'Schneller, aber Hinterhalte treffen euch unvorbereitet.' },
};

export type Region = 'strasse' | 'wald' | 'berge' | 'wildnis' | 'sumpf';
const SPEED: Record<Region, number> = { strasse: 4, wald: 2.5, berge: 2, wildnis: 3, sumpf: 1.8 };
export const REGION_LABELS: Record<Region, string> = { strasse: 'über Straßen', wald: 'durch den Wald', berge: 'durch die Berge', wildnis: 'durch die Wildnis', sumpf: 'durchs Moor' };

const SETTLED = new Set<MarkerType>(['city', 'village']);

export function regionOf(from: { type?: MarkerType; name?: string } | undefined, to: MapMarker): Region {
  if (/moor|sumpf/i.test(to.name)) return 'sumpf';
  if (to.type === 'mountain' || /binge|grabmal|drachenzahn|kloster|pass/i.test(to.name)) return 'berge';
  if (to.type === 'forest' || /eiche|goblin|wald/i.test(to.name)) return 'wald';
  if (SETTLED.has(to.type) && (!from?.type || SETTLED.has(from.type))) return 'strasse';
  return 'wildnis';
}

export interface TripPlan { km: number; hours: number; region: Region; camps: number; rations: number; total: number; weather: string }

export function planTrip(c: Campaign, to: MapMarker, pace: Pace): TripPlan {
  const world = c.maps.find((m) => m.id === c.activeWorldMapId)!;
  const here = world.markers.find((m) => m.id === c.party.locationId);
  const p = partyOnWorld(c);
  const km = Math.hypot(to.x - p.x, to.y - p.y) * KM_PER_PX;
  const region = regionOf(here, to);
  const w = WEATHER[weather(c)];
  const hours = Math.max(0.5, Math.round((km / (SPEED[region] * PACES[pace].speed)) * w.slow * 2) / 2);
  const camps = Math.max(0, Math.ceil(hours / MARCH_HOURS) - 1);
  return { km: Math.round(km), hours, region, camps, rations: camps * Math.max(1, c.characters.length), total: hours + camps * 10, weather: w.label };
}

/** Position der Gruppe auf der Weltkarte, auch wenn sie gerade in einem Gebäude oder Gewölbe steckt. */
export function partyOnWorld(c: Campaign): { x: number; y: number } {
  if (c.party.mapId === c.activeWorldMapId) return { x: c.party.x, y: c.party.y };
  const world = c.maps.find((m) => m.id === c.activeWorldMapId)!;
  let cur = c.maps.find((m) => m.id === c.party.mapId);
  for (let i = 0; i < 6 && cur; i++) {
    const loc = cur.parentLocationId;
    const w = world.markers.find((m) => m.id === loc);
    if (w) return { x: w.x, y: w.y };
    cur = c.maps.find((m) => m.markers.some((x) => x.id === loc));
  }
  return { x: world.width / 2, y: world.height / 2 };
}

export interface TravelEvent { title: string; text: string; kind: 'fund' | 'begegnung' | 'gefahr' | 'stimmung'; encounter?: { arena: string; enemies: { name: string; count: number }[] }; dm: string }

const E = (kind: TravelEvent['kind'], title: string, text: string, dm: string, encounter?: TravelEvent['encounter']): TravelEvent => ({ kind, title, text, dm, encounter });

const EVENTS: Record<Region, TravelEvent[]> = {
  strasse: [
    E('begegnung', 'Der fahrende Händler', 'Ein Karren mit gebrochenem Rad blockiert die Straße. Daneben flucht ein Mann mit grünem Hut.', 'Hilfe (Athletik SG 11) bringt Rabatt und ein Gerücht über leere Gräber.'),
    E('begegnung', 'Pilger', 'Drei Pilger in weißen Kutten singen leise. Einer von ihnen weint.', 'Sie kommen vom Kloster Morgenrot. Bruder Anselm warnt vor einem Zeichen: der Schlange.'),
    E('gefahr', 'Wegelagerer', 'Ein Baumstamm liegt quer über dem Weg. Zu gerade, um Zufall zu sein.', 'Hinterhalt. Wahrnehmung SG 12, sonst überrascht.', { arena: 'bruecke-1', enemies: [{ name: 'Bandit', count: 2 }] }),
    E('stimmung', 'Verwehte Feuerstelle', 'Am Wegrand glimmt noch Asche. Wer hier gelagert hat, ist hastig aufgebrochen.', 'Spuren (Überlebenskunst SG 12) führen Richtung Dornhain: schwere Karren.'),
  ],
  wald: [
    E('gefahr', 'Gelbe Augen', 'Zwischen den Stämmen bewegt sich etwas mit euch. Lautlos. Seit einer ganzen Weile.', 'Wölfe. Feuer oder ein guter Wurf (Mit Tieren umgehen SG 13) vertreibt sie.', { arena: 'wald-3', enemies: [{ name: 'Wolf', count: 2 }] }),
    E('gefahr', 'Kichern im Unterholz', 'Ein Kichern, dann ein Zischen. Dann Stille, die viel zu still ist.', 'Goblin-Späher. Einer lässt sich gefangen nehmen und kennt den Weg zur Höhle.', { arena: 'wald-1', enemies: [{ name: 'Goblin', count: 2 }] }),
    E('fund', 'Der Ring aus Pilzen', 'Mitten im Wald steht ein vollkommener Kreis aus weißen Pilzen. In der Mitte liegt ein Silberlöffel.', 'Feengabe. Wer etwas hineinlegt, erhält am Morgen etwas zurück. Diebe träumen schlecht.'),
    E('stimmung', 'Die Bäume flüstern', 'Der Wind legt sich, doch die Blätter rascheln weiter. Für einen Moment klingt es wie ein Name.', 'Lysaras Gruß. Naturkunde SG 13: Der Wald weist nach Westen, zur Hohlen Eiche.'),
    E('begegnung', 'Der Köhler', 'Rußschwarz und schweigsam steht ein Köhler an seinem Meiler. Er bietet euch wortlos Brot an.', 'Hat nachts Goblins mit Säcken gesehen. In den Säcken klapperte es.'),
  ],
  berge: [
    E('gefahr', 'Steinschlag', 'Ein Knacken über euch. Dann kommt der Hang in Bewegung.', 'GES-Rettungswurf SG 12 für jeden Helden, sonst 1W6 Schaden (Wucht).'),
    E('gefahr', 'Fäden im Fels', 'Zwischen zwei Felsnadeln glitzert etwas im Licht. Fäden, dick wie Finger.', 'Riesenspinne. Umgehen kostet zwei Stunden.', { arena: 'pass-2', enemies: [{ name: 'Riesenspinne', count: 1 }] }),
    E('fund', 'Zwergenzeichen', 'Unter einer Moosschicht leuchten eingemeißelte Runen auf.', 'Geschichte SG 13: Wegweiser zur Grimmfels-Binge.'),
    E('stimmung', 'Adlerblick', 'Der Weg öffnet sich, und unter euch liegt das ganze Land. Im Osten steht eine dünne schwarze Rauchsäule.', 'Der Rauch steigt über Kael-Thorn auf.'),
  ],
  wildnis: [
    E('gefahr', 'Orkspäher', 'Auf einem Hügelkamm steht eine massige Gestalt und schaut euch an. Dann bläst sie ein Horn.', 'Ein Ork mit Goblin-Diener. Verhandeln ist möglich, wenn man Stärke zeigt.', { arena: 'lager-1', enemies: [{ name: 'Ork', count: 1 }, { name: 'Goblin', count: 1 }] }),
    E('gefahr', 'Vermummte am Feuer', 'Vor euch brennt ein Feuer ohne Rauch. Gestalten in Kutten stehen im Kreis darum.', 'Kultisten. Belauschen (Heimlichkeit SG 13) verrät, wie viele Gräber noch fehlen.', { arena: 'ruine-1', enemies: [{ name: 'Kultist', count: 2 }] }),
    E('fund', 'Das alte Schlachtfeld', 'Rostige Helme ragen aus dem Gras. Blumen wachsen durch leere Visiere.', 'Nachforschungen SG 13: 2W6 Gold in alten Münzen.'),
    E('stimmung', 'Krähen', 'Eine Krähe folgt euch. Am Mittag sind es fünf. Am Abend zählt ihr nicht mehr.', 'Morvans Augen. Arkane Kunde SG 14 erkennt den Zauber.'),
  ],
  sumpf: [
    E('gefahr', 'Irrlichter', 'Blaue Lichter tanzen über dem Wasser. Sie sehen aus wie Laternen von Freunden.', 'WEI-Rettungswurf SG 12, sonst verirrt: 3 Stunden verloren.'),
    E('gefahr', 'Hände im Schlamm', 'Der Boden greift nach euren Stiefeln. Es ist nicht der Boden.', 'Zombies.', { arena: 'sumpf-1', enemies: [{ name: 'Zombie', count: 2 }] }),
    E('stimmung', 'Glocke im Nebel', 'Irgendwo läutet eine Glocke, dabei steht hier seit hundert Jahren kein Dorf mehr.', 'Religion SG 13: eine Totenglocke. Sie läutet für jedes geplünderte Grab.'),
  ],
};

/** Ereignis für einen Reiseabschnitt. Eile und Nacht erhöhen die Gefahr, Vorsicht senkt sie. */
export function travelEvent(region: Region, pace: Pace, night: boolean, rnd: () => number, used: string[] = []): TravelEvent | null {
  const p = 0.42 + (pace === 'eilig' ? 0.12 : pace === 'vorsichtig' ? -0.08 : 0) + (night ? 0.12 : 0);
  if (rnd() > p) return null;
  let pool = EVENTS[region].filter((e) => !used.includes(e.title));
  if (pace === 'vorsichtig' && rnd() < 0.5) pool = pool.filter((e) => e.kind !== 'gefahr');
  return pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
}

/** Nächtliche Störung im Lager. Im Dorf schläft man sicher. */
export function campEvent(region: Region, watch: boolean, rnd: () => number): TravelEvent | null {
  if (rnd() > (watch ? 0.18 : 0.38)) return null;
  const pool = EVENTS[region].filter((e) => e.encounter);
  const e = pool[Math.floor(rnd() * pool.length)];
  return e ? { ...e, title: `Nachts im Lager: ${e.title}`, text: watch ? `Die Wache schlägt Alarm! ${e.text}` : `Ein Geräusch reißt euch aus dem Schlaf. ${e.text}`, dm: `${e.dm}${watch ? ' Die Gruppe ist vorgewarnt.' : ' Die Gruppe wird überrascht.'}` } : null;
}

/** Schläft die Gruppe sicher? In Dörfern, Städten und Gebäuden ja. */
export function safeHere(c: Campaign): boolean {
  const mk = c.maps.flatMap((m) => m.markers).find((m) => m.id === c.party.locationId);
  const map = c.maps.find((m) => m.id === c.party.mapId);
  return (!!mk && SETTLED.has(mk.type)) || map?.kind === 'local';
}

export const isNight = (c: Campaign) => dayPart(c.time) === 'nacht';
