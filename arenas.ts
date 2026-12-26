// Vorgefertigte Kampfarenen. Jede Arena entsteht aus einem Themen-Generator mit festem Startwert:
// dieselbe Arena sieht also immer gleich aus, ohne dass 40 Karten von Hand gespeichert werden müssen.

export type Terrain =
  | 'baum' | 'busch' | 'fels' | 'wasser' | 'wand' | 'tisch' | 'fass' | 'kiste' | 'saeule' | 'grab'
  | 'feuer' | 'zelt' | 'stand' | 'brunnen' | 'altar' | 'gitter' | 'statue' | 'erz' | 'boot';

export interface TerrainInfo { label: string; blocks: boolean; hint: string }

export const TERRAIN: Record<Terrain, TerrainInfo> = {
  baum: { label: 'Baum', blocks: true, hint: 'Blockiert, gibt Deckung' },
  busch: { label: 'Gebüsch', blocks: false, hint: 'Begehbar, gut zum Verstecken' },
  fels: { label: 'Felsen', blocks: true, hint: 'Blockiert, gibt Deckung' },
  wasser: { label: 'Wasser', blocks: true, hint: 'Zu tief zum Durchqueren' },
  wand: { label: 'Wand', blocks: true, hint: 'Blockiert' },
  tisch: { label: 'Tisch', blocks: true, hint: 'Blockiert, halbe Deckung' },
  fass: { label: 'Fass', blocks: true, hint: 'Blockiert, Deckung' },
  kiste: { label: 'Kiste', blocks: true, hint: 'Blockiert, Deckung' },
  saeule: { label: 'Säule', blocks: true, hint: 'Blockiert, Deckung' },
  grab: { label: 'Grabstein', blocks: true, hint: 'Blockiert, halbe Deckung' },
  feuer: { label: 'Feuer', blocks: true, hint: 'Nicht betreten – brennt!' },
  zelt: { label: 'Zelt', blocks: true, hint: 'Blockiert' },
  stand: { label: 'Marktstand', blocks: true, hint: 'Blockiert, Deckung' },
  brunnen: { label: 'Brunnen', blocks: true, hint: 'Blockiert' },
  altar: { label: 'Altar', blocks: true, hint: 'Blockiert' },
  gitter: { label: 'Gitter', blocks: true, hint: 'Blockiert, aber durchsichtig' },
  statue: { label: 'Statue', blocks: true, hint: 'Blockiert, Deckung' },
  erz: { label: 'Erzhaufen', blocks: true, hint: 'Blockiert' },
  boot: { label: 'Boot', blocks: true, hint: 'Blockiert' },
};

export interface ArenaCell { x: number; y: number; t: Terrain }

export interface ArenaDef {
  id: string;
  name: string;
  theme: string;
  description: string;
  cols: number;
  rows: number;
  ground: string;
  cells: ArenaCell[];
  /** Startbereiche: Helden links, Gegner rechts (Spalten) */
  heroCols: [number, number];
  enemyCols: [number, number];
}

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Grid {
  cells = new Map<string, Terrain>();
  constructor(public cols: number, public rows: number) {}
  set(x: number, y: number, t: Terrain) { if (x >= 0 && y >= 0 && x < this.cols && y < this.rows) this.cells.set(`${x},${y}`, t); }
  get(x: number, y: number) { return this.cells.get(`${x},${y}`); }
  del(x: number, y: number) { this.cells.delete(`${x},${y}`); }
  rect(x0: number, y0: number, w: number, h: number, t: Terrain) { for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) this.set(x, y, t); }
  border(t: Terrain) { for (let x = 0; x < this.cols; x++) { this.set(x, 0, t); this.set(x, this.rows - 1, t); } for (let y = 0; y < this.rows; y++) { this.set(0, y, t); this.set(this.cols - 1, y, t); } }
  scatter(r: () => number, n: number, t: Terrain, x0 = 0, x1 = this.cols, y0 = 0, y1 = this.rows) {
    for (let i = 0, g = 0; i < n && g < n * 20; g++) {
      const x = x0 + Math.floor(r() * (x1 - x0)), y = y0 + Math.floor(r() * (y1 - y0));
      if (!this.get(x, y)) { this.set(x, y, t); i++; }
    }
  }
  /** Startspalten frei räumen und Durchgang zwischen den Seiten sicherstellen. */
  clearCols(c0: number, c1: number, y0 = 1, y1 = this.rows - 1) { for (let x = c0; x <= c1; x++) for (let y = y0; y < y1; y++) this.del(x, y); }
  list(): ArenaCell[] { return [...this.cells.entries()].map(([k, t]) => { const [x, y] = k.split(',').map(Number); return { x, y, t }; }); }
}

type Gen = (g: Grid, r: () => number, v: number) => void;

interface Theme { key: string; name: string; ground: string; description: string; gen: Gen; walled?: boolean; variants: [string, number, number][] }

const THEMES: Theme[] = [
  {
    key: 'wald', name: 'Waldlichtung', ground: '#2f3a24', description: 'Eine Lichtung, umringt von dichten Bäumen und Gebüsch.',
    variants: [['Kleine Lichtung', 12, 9], ['Lichtung am Bach', 16, 11], ['Dichter Wald', 18, 12]],
    gen: (g, r, v) => {
      for (let x = 0; x < g.cols; x++) for (const y of [0, g.rows - 1]) if (r() < 0.75) g.set(x, y, 'baum');
      g.scatter(r, Math.floor(g.cols * g.rows * (0.05 + v * 0.03)), 'baum', 2, g.cols - 2, 1, g.rows - 1);
      g.scatter(r, Math.floor(g.cols * g.rows * 0.06), 'busch', 1, g.cols - 1, 1, g.rows - 1);
      if (v === 1) { const bx = Math.floor(g.cols / 2); for (let y = 0; y < g.rows; y++) if (y !== Math.floor(g.rows / 2) && y !== Math.floor(g.rows / 2) - 1) g.set(bx + (y % 3 === 0 ? 1 : 0), y, 'wasser'); }
    },
  },
  {
    key: 'taverne', name: 'Taverne', ground: '#4a3524', walled: true, description: 'Schankraum mit Tischen, Fässern und einem Tresen.',
    variants: [['Kleine Schänke', 12, 9], ['Gasthaus „Goldener Krug“', 16, 11], ['Große Halle', 20, 12]],
    gen: (g, r, v) => {
      g.border('wand');
      g.set(0, Math.floor(g.rows / 2), 'wand');
      const tables = 3 + v * 2;
      for (let i = 0; i < tables; i++) { const x = 3 + Math.floor(r() * (g.cols - 6)), y = 2 + Math.floor(r() * (g.rows - 4)); g.rect(x, y, 2, 1, 'tisch'); }
      g.rect(g.cols - 4, 1, 1, g.rows - 5, 'tisch'); // Tresen
      g.scatter(r, 3 + v, 'fass', 1, g.cols - 1, 1, 3);
    },
  },
  {
    key: 'hoehle', name: 'Höhle', ground: '#2a2522', walled: true, description: 'Feuchte Höhle mit Felsen und unterirdischen Tümpeln.',
    variants: [['Schmaler Höhlengang', 14, 8], ['Goblinhöhle', 16, 11], ['Tropfsteinhalle', 18, 12]],
    gen: (g, r, v) => {
      for (let x = 0; x < g.cols; x++) {
        const top = 1 + Math.floor(r() * (v === 0 ? 2 : 2)), bot = 1 + Math.floor(r() * 2);
        for (let y = 0; y < top; y++) g.set(x, y, 'fels');
        for (let y = g.rows - bot; y < g.rows; y++) g.set(x, y, 'fels');
      }
      g.scatter(r, 4 + v * 3, 'fels', 3, g.cols - 3, 2, g.rows - 2);
      if (v > 0) g.rect(Math.floor(g.cols / 2) - 1, g.rows - 4, 3, 2, 'wasser');
      if (v === 2) g.scatter(r, 6, 'saeule', 3, g.cols - 3, 2, g.rows - 2);
    },
  },
  {
    key: 'bruecke', name: 'Brücke', ground: '#3a3a30', description: 'Eine Brücke über einen Fluss – nur ein schmaler Weg führt hinüber.',
    variants: [['Holzsteg', 14, 9], ['Steinbrücke', 16, 11], ['Furt im Fluss', 16, 11]],
    gen: (g, r, v) => {
      const x0 = Math.floor(g.cols / 2) - 2;
      g.rect(x0, 0, 4, g.rows, 'wasser');
      const w = v === 0 ? 1 : 2;
      const y0 = Math.floor(g.rows / 2) - Math.floor(w / 2);
      for (let x = x0; x < x0 + 4; x++) for (let y = y0; y < y0 + w + (v === 1 ? 1 : 0); y++) g.del(x, y);
      if (v === 2) { g.del(x0 + 1, 2); g.del(x0 + 2, 2); g.del(x0 + 1, g.rows - 3); g.del(x0 + 2, g.rows - 3); }
      g.scatter(r, 5, 'busch', 1, x0 - 1, 0, g.rows);
      g.scatter(r, 4, 'baum', x0 + 5, g.cols - 1, 0, g.rows);
    },
  },
  {
    key: 'friedhof', name: 'Friedhof', ground: '#2e3326', description: 'Reihen alter Grabsteine, dazwischen kahle Bäume.',
    variants: [['Dorffriedhof', 14, 10], ['Alter Gottesacker', 16, 11], ['Gruft-Vorplatz', 18, 12]],
    gen: (g, r, v) => {
      for (let x = 3; x < g.cols - 3; x += 2) for (let y = 2; y < g.rows - 2; y += 3) if (r() < 0.8) g.set(x, y, 'grab');
      g.scatter(r, 3 + v, 'baum', 1, g.cols - 1, 0, g.rows);
      if (v === 2) { g.rect(Math.floor(g.cols / 2) - 1, 0, 3, 2, 'wand'); g.set(Math.floor(g.cols / 2), g.rows - 1, 'statue'); }
    },
  },
  {
    key: 'ruine', name: 'Ruine', ground: '#3b372e', description: 'Eingestürzte Mauern und umgestürzte Säulen einer alten Festung.',
    variants: [['Verfallener Turm', 12, 10], ['Ruinen von Kael-Thorn', 18, 12], ['Säulenhalle', 16, 11]],
    gen: (g, r, v) => {
      for (let i = 0; i < 4 + v; i++) { const x = 2 + Math.floor(r() * (g.cols - 5)), y = 1 + Math.floor(r() * (g.rows - 3)); if (r() < 0.5) g.rect(x, y, 3 + Math.floor(r() * 2), 1, 'wand'); else g.rect(x, y, 1, 3, 'wand'); }
      if (v === 2) for (let x = 3; x < g.cols - 3; x += 3) { g.set(x, 2, 'saeule'); g.set(x, g.rows - 3, 'saeule'); }
      g.scatter(r, 4, 'fels', 1, g.cols - 1, 0, g.rows);
    },
  },
  {
    key: 'markt', name: 'Marktplatz', ground: '#4b4436', description: 'Ein Platz voller Marktstände rund um einen Brunnen.',
    variants: [['Dorfplatz', 14, 10], ['Markt von Weidenfurt', 18, 12], ['Hafenmarkt', 16, 11]],
    gen: (g, r, v) => {
      g.rect(Math.floor(g.cols / 2) - 1, Math.floor(g.rows / 2) - 1, 2, 2, 'brunnen');
      for (let i = 0; i < 4 + v * 2; i++) { const x = 2 + Math.floor(r() * (g.cols - 5)), y = 1 + Math.floor(r() * (g.rows - 2)); g.rect(x, y, 2, 1, 'stand'); }
      g.scatter(r, 4, 'kiste', 2, g.cols - 2, 0, g.rows);
      if (v === 2) { g.rect(0, g.rows - 2, g.cols, 2, 'wasser'); g.set(4, g.rows - 3, 'boot'); }
    },
  },
  {
    key: 'sumpf', name: 'Sumpf', ground: '#2c3325', description: 'Nebliges Moor mit Tümpeln, Schilf und toten Bäumen.',
    variants: [['Moorpfad', 14, 9], ['Schwarzmoor', 18, 12], ['Versunkene Hütte', 16, 11]],
    gen: (g, r, v) => {
      for (let i = 0; i < 5 + v * 2; i++) { const x = 3 + Math.floor(r() * (g.cols - 6)), y = Math.floor(r() * g.rows); g.rect(x, y, 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2), 'wasser'); }
      g.scatter(r, 10 + v * 3, 'busch', 1, g.cols - 1, 0, g.rows);
      g.scatter(r, 3, 'baum', 1, g.cols - 1, 0, g.rows);
      if (v === 2) g.rect(Math.floor(g.cols / 2) - 1, 1, 3, 2, 'wand');
    },
  },
  {
    key: 'lager', name: 'Lager', ground: '#3d3423', description: 'Ein Banditen- oder Goblinlager mit Zelten, Lagerfeuer und Palisade.',
    variants: [['Goblinlager', 14, 10], ['Banditenversteck', 16, 11], ['Orklager', 20, 12]],
    gen: (g, r, v) => {
      g.set(Math.floor(g.cols / 2), Math.floor(g.rows / 2), 'feuer');
      for (let i = 0; i < 3 + v; i++) { const x = 3 + Math.floor(r() * (g.cols - 7)), y = 1 + Math.floor(r() * (g.rows - 3)); g.rect(x, y, 2, 2, 'zelt'); }
      g.scatter(r, 3 + v, 'kiste', 2, g.cols - 2, 0, g.rows);
      for (let y = 0; y < g.rows; y++) if (y < Math.floor(g.rows / 2) - 1 || y > Math.floor(g.rows / 2) + 1) g.set(g.cols - 4, y, 'wand');
    },
  },
  {
    key: 'kerker', name: 'Kerker', ground: '#262321', walled: true, description: 'Enge Gänge, Zellen mit Gittern und schwere Steinmauern.',
    variants: [['Zellentrakt', 14, 10], ['Folterkammer', 14, 10], ['Verlies unter der Burg', 18, 12]],
    gen: (g, r, v) => {
      g.border('wand');
      const mid = Math.floor(g.rows / 2);
      for (let x = 3; x < g.cols - 3; x += 4) { g.rect(x, 1, 1, mid - 2, 'wand'); g.rect(x, mid + 2, 1, g.rows - mid - 3, 'wand'); g.set(x + 2, mid - 2, 'gitter'); g.set(x + 2, mid + 2, 'gitter'); }
      if (v === 1) { g.set(Math.floor(g.cols / 2), mid, 'altar'); g.scatter(r, 3, 'fass', 1, g.cols - 1, 1, g.rows - 1); }
      if (v === 2) g.scatter(r, 6, 'saeule', 2, g.cols - 2, 2, g.rows - 2);
    },
  },
  {
    key: 'burghof', name: 'Burghof', ground: '#45413a', walled: true, description: 'Gepflasterter Innenhof einer Burg mit Statuen und Fässern.',
    variants: [['Torhof', 14, 10], ['Burghof Nordwacht', 18, 12], ['Übungsplatz', 16, 11]],
    gen: (g, r, v) => {
      g.border('wand');
      g.del(0, Math.floor(g.rows / 2)); g.del(g.cols - 1, Math.floor(g.rows / 2));
      if (v !== 2) { g.set(4, 3, 'statue'); g.set(g.cols - 5, g.rows - 4, 'statue'); }
      g.scatter(r, 4 + v, 'fass', 1, g.cols - 1, 1, 3);
      g.scatter(r, 3, 'kiste', 1, g.cols - 1, g.rows - 3, g.rows - 1);
      if (v === 2) for (let x = 4; x < g.cols - 4; x += 4) g.set(x, Math.floor(g.rows / 2), 'saeule');
    },
  },
  {
    key: 'pass', name: 'Bergpass', ground: '#3d3a34', description: 'Ein schmaler Weg zwischen Felswänden.',
    variants: [['Hohlweg', 16, 9], ['Eisenzahn-Pass', 18, 11], ['Geröllfeld', 16, 11]],
    gen: (g, r, v) => {
      for (let x = 0; x < g.cols; x++) {
        const top = 1 + Math.floor(r() * (v === 0 ? 3 : 2)), bot = 1 + Math.floor(r() * 2);
        for (let y = 0; y < top; y++) g.set(x, y, 'fels');
        for (let y = g.rows - bot; y < g.rows; y++) g.set(x, y, 'fels');
      }
      g.scatter(r, v === 2 ? 14 : 5, 'fels', 2, g.cols - 2, 2, g.rows - 2);
    },
  },
  {
    key: 'tempel', name: 'Tempel', ground: '#3c3733', walled: true, description: 'Eine Halle mit Säulenreihen und einem Altar.',
    variants: [['Kapelle', 12, 10], ['Tempel der Morgenröte', 16, 12], ['Vergessener Schrein', 14, 11]],
    gen: (g, r, v) => {
      g.border('wand');
      for (let x = 3; x < g.cols - 3; x += 3) { g.set(x, 2, 'saeule'); g.set(x, g.rows - 3, 'saeule'); }
      g.rect(g.cols - 3, Math.floor(g.rows / 2) - 1, 1, 2, 'altar');
      if (v === 2) g.scatter(r, 4, 'statue', 2, g.cols - 2, 1, g.rows - 1);
      g.del(0, Math.floor(g.rows / 2));
    },
  },
  {
    key: 'mine', name: 'Mine', ground: '#2b2824', walled: true, description: 'Verlassene Zwergenmine mit Stützbalken und Erzhaufen.',
    variants: [['Stollen', 16, 9], ['Grimmfels-Binge', 18, 12], ['Erzkammer', 14, 11]],
    gen: (g, r, v) => {
      g.border('fels');
      for (let x = 3; x < g.cols - 3; x += 4) { g.set(x, 1, 'saeule'); g.set(x, g.rows - 2, 'saeule'); }
      g.scatter(r, 4 + v * 2, 'erz', 2, g.cols - 2, 1, g.rows - 1);
      g.scatter(r, 3, 'kiste', 2, g.cols - 2, 1, g.rows - 1);
      if (v === 1) g.rect(Math.floor(g.cols / 2), 1, 2, 3, 'fels');
    },
  },
];

function build(theme: Theme, vi: number): ArenaDef {
  const [name, cols, rows] = theme.variants[vi];
  const g = new Grid(cols, rows);
  const r = rng(theme.key.length * 1000 + vi * 97 + cols * rows);
  theme.gen(g, r, vi);
  const heroCols: [number, number] = [1, 2];
  const enemyCols: [number, number] = [cols - 3, cols - 2];
  // Startbereiche frei (bei ummauerten Arenen bleibt der Rand stehen)
  const y0 = theme.walled ? 1 : 1, y1 = theme.walled ? rows - 1 : rows - 1;
  g.clearCols(heroCols[0], heroCols[1], y0, y1);
  g.clearCols(enemyCols[0], enemyCols[1], y0, y1);
  // Mittelgang freihalten, damit sich beide Seiten erreichen können
  const mid = Math.floor(rows / 2);
  for (let x = 1; x < cols - 1; x++) if (g.get(x, mid) && g.get(x, mid) !== 'busch') g.del(x, mid);
  return { id: `${theme.key}-${vi + 1}`, name, theme: theme.name, description: theme.description, cols, rows, ground: theme.ground, cells: g.list(), heroCols, enemyCols };
}

export const ARENAS: ArenaDef[] = THEMES.flatMap((t) => t.variants.map((_, i) => build(t, i)));
export const ARENA_BY_ID: Record<string, ArenaDef> = Object.fromEntries(ARENAS.map((a) => [a.id, a]));
export const ARENA_THEMES = THEMES.map((t) => t.name);

/** Leeres Feld ohne Gelände. */
export function emptyArena(cols: number, rows: number): ArenaDef {
  return { id: 'leer', name: 'Leeres Feld', theme: 'Leer', description: 'Ein freies Raster ohne Hindernisse.', cols, rows, ground: '#1d1813', cells: [], heroCols: [1, 2], enemyCols: [cols - 3, cols - 2] };
}

export function findArena(ref: string): ArenaDef | undefined {
  const n = ref.trim().toLowerCase();
  return ARENA_BY_ID[ref] ?? ARENAS.find((a) => a.name.toLowerCase() === n) ?? ARENAS.find((a) => a.name.toLowerCase().includes(n) || a.theme.toLowerCase() === n);
}
