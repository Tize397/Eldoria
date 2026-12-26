// Klang aus dem Browser selbst erzeugt (Web Audio): Geräuschkulissen und kurze Effekte, ganz ohne Audiodateien.
// Standardmäßig aus, damit nichts ins Gespräch mit Claude funkt.
import { create } from 'zustand';

export type Ambience = 'taverne' | 'dorf' | 'wald' | 'nachtwald' | 'hoehle' | 'regen' | 'gewitter' | 'berge' | 'friedhof' | 'lager' | 'kampf' | 'stille';
export const AMBIENCE_LABELS: Record<Ambience, string> = { taverne: 'Taverne', dorf: 'Dorf', wald: 'Wald', nachtwald: 'Nachtwald', hoehle: 'Höhle', regen: 'Regen', gewitter: 'Gewitter', berge: 'Berge', friedhof: 'Friedhof', lager: 'Lagerfeuer', kampf: 'Kampf', stille: 'Stille' };
export type Sfx = 'wurf' | 'treffer' | 'daneben' | 'kritisch' | 'heilung' | 'zauber' | 'aufstieg' | 'papier' | 'siegel' | 'uhr' | 'sieg' | 'fall';

const KEY = 'eldoria-klang';
interface Prefs { effects: boolean; ambience: boolean; volume: number }
function load(): Prefs { try { return { effects: false, ambience: false, volume: 0.5, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { effects: false, ambience: false, volume: 0.5 }; } }

export const useSound = create<Prefs & { set: (p: Partial<Prefs>) => void }>((set, get) => ({
  ...load(),
  set: (p) => {
    set(p);
    const { effects, ambience, volume } = get();
    try { localStorage.setItem(KEY, JSON.stringify({ effects, ambience, volume })); } catch { /* egal */ }
    if (master) master.gain.setTargetAtTime(volume, ctx!.currentTime, 0.05);
    if (!ambience) stopAmbience(); else if (wanted) playAmbience(wanted);
  },
}));

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let current: { name: Ambience; out: GainNode; stop: () => void } | null = null;
let wanted: Ambience | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = useSound.getState().volume;
    const lim = ctx.createDynamicsCompressor();
    master.connect(lim).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Gefiltertes Rauschen – Grundlage für Wind, Regen, Stimmengewirr und Feuer. */
function hiss(out: AudioNode, type: BiquadFilterType, freq: number, q: number, gain: number, wobble = 0, speed = 0.1) {
  const c = ctx!;
  const src = c.createBufferSource(); src.buffer = noise; src.loop = true; src.playbackRate.value = rnd(0.9, 1.1);
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(out); src.start(0, rnd(0, 3));
  const nodes: AudioScheduledSourceNode[] = [src];
  if (wobble) {
    const lfo = c.createOscillator(); lfo.frequency.value = speed;
    const lg = c.createGain(); lg.gain.value = gain * wobble;
    lfo.connect(lg).connect(g.gain); lfo.start(); nodes.push(lfo);
  }
  return () => nodes.forEach((n) => { try { n.stop(); } catch { /* schon beendet */ } });
}

function tone(out: AudioNode, o: { f: number; to?: number; t?: number; dur: number; gain: number; type?: OscillatorType; attack?: number }) {
  const c = ctx!;
  const t0 = c.currentTime + (o.t ?? 0);
  const osc = c.createOscillator(); osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(o.f, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.gain, t0 + (o.attack ?? 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g).connect(out); osc.start(t0); osc.stop(t0 + o.dur + 0.05);
}

function burst(out: AudioNode, o: { f: number; q?: number; t?: number; dur: number; gain: number; type?: BiquadFilterType; to?: number }) {
  const c = ctx!;
  const t0 = c.currentTime + (o.t ?? 0);
  const src = c.createBufferSource(); src.buffer = noise;
  const f = c.createBiquadFilter(); f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(o.f, t0); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur); f.Q.value = o.q ?? 1;
  const g = c.createGain(); g.gain.setValueAtTime(o.gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(f).connect(g).connect(out); src.start(t0, rnd(0, 3)); src.stop(t0 + o.dur + 0.05);
}

/** Wiederholt ein Einzelgeräusch in zufälligen Abständen. */
function every(min: number, max: number, fn: () => void) {
  let id = 0;
  const loop = () => { id = window.setTimeout(() => { if (document.visibilityState === 'visible') fn(); loop(); }, rnd(min, max) * 1000); };
  loop();
  return () => window.clearTimeout(id);
}

const crackle = (o: AudioNode, g = 0.05) => every(0.08, 0.5, () => burst(o, { f: rnd(1500, 4500), q: 3, dur: rnd(0.02, 0.06), gain: g * rnd(0.3, 1) }));

const SCENES: Record<Ambience, (o: GainNode) => (() => void)[]> = {
  stille: () => [],
  taverne: (o) => [hiss(o, 'bandpass', 480, 0.8, 0.09, 0.5, 0.17), hiss(o, 'bandpass', 900, 1.4, 0.035, 0.7, 0.31), crackle(o, 0.04), every(2, 7, () => { tone(o, { f: rnd(1800, 2600), dur: 0.35, gain: 0.02 }); tone(o, { f: rnd(2700, 3400), dur: 0.25, gain: 0.012 }); }), every(4, 11, () => burst(o, { f: rnd(150, 260), q: 2, dur: 0.12, gain: 0.12 }))],
  dorf: (o) => [hiss(o, 'lowpass', 500, 0.5, 0.05, 0.6, 0.07), every(5, 13, () => { for (let i = 0; i < 3; i++) tone(o, { f: rnd(2400, 3400), to: rnd(2800, 4200), t: i * 0.14, dur: 0.1, gain: 0.018 }); }), every(9, 22, () => { tone(o, { f: 1250, dur: 0.3, gain: 0.03, type: 'triangle' }); burst(o, { f: 3000, dur: 0.05, gain: 0.05 }); })],
  wald: (o) => [hiss(o, 'lowpass', 700, 0.4, 0.07, 0.8, 0.06), hiss(o, 'bandpass', 2600, 0.6, 0.014, 0.9, 0.13), every(2, 8, () => { const f = rnd(2200, 4200), n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) tone(o, { f: f * rnd(0.95, 1.1), to: f * rnd(1.05, 1.35), t: i * rnd(0.11, 0.18), dur: 0.09, gain: 0.02 }); }), every(12, 28, () => { for (let i = 0; i < 7; i++) burst(o, { f: 1100, q: 6, t: i * 0.07, dur: 0.04, gain: 0.09 }); })],
  nachtwald: (o) => [hiss(o, 'lowpass', 400, 0.4, 0.06, 0.8, 0.05), every(0.7, 1.1, () => { for (let i = 0; i < 3; i++) tone(o, { f: 4300, t: i * 0.05, dur: 0.035, gain: 0.009, type: 'triangle' }); }), every(11, 26, () => { tone(o, { f: 420, to: 370, dur: 0.5, gain: 0.05, attack: 0.08 }); tone(o, { f: 430, to: 330, t: 0.75, dur: 1.1, gain: 0.05, attack: 0.1 }); })],
  hoehle: (o) => [hiss(o, 'lowpass', 160, 0.8, 0.2, 0.5, 0.04), every(1.5, 6, () => { const f = rnd(900, 1700); [0, 0.22, 0.44].forEach((t, i) => tone(o, { f, to: f * 1.5, t, dur: 0.12, gain: 0.04 / (i * 2 + 1) })); }), every(14, 32, () => burst(o, { f: 120, q: 1, type: 'lowpass', dur: 1.4, gain: 0.25 }))],
  regen: (o) => [hiss(o, 'highpass', 1400, 0.4, 0.07, 0.25, 0.09), hiss(o, 'bandpass', 500, 0.5, 0.05, 0.3, 0.05), every(0.05, 0.25, () => tone(o, { f: rnd(1500, 4000), to: rnd(800, 1500), dur: 0.03, gain: 0.008 }))],
  gewitter: (o) => [hiss(o, 'highpass', 1200, 0.4, 0.1, 0.4, 0.11), hiss(o, 'lowpass', 300, 0.6, 0.12, 0.8, 0.08), every(9, 24, () => { burst(o, { f: 2200, dur: 0.18, gain: 0.12, type: 'lowpass' }); burst(o, { f: 180, to: 50, t: 0.12, dur: 3.2, gain: 0.7, type: 'lowpass' }); })],
  berge: (o) => [hiss(o, 'bandpass', 420, 1.6, 0.16, 0.9, 0.09), hiss(o, 'bandpass', 800, 3, 0.05, 1, 0.05), every(16, 36, () => tone(o, { f: 2100, to: 1300, dur: 0.9, gain: 0.025, attack: 0.1 }))],
  friedhof: (o) => [hiss(o, 'bandpass', 300, 1.5, 0.12, 0.9, 0.06), every(10, 22, () => { tone(o, { f: 220, dur: 4, gain: 0.03, attack: 1 }); tone(o, { f: 233, dur: 4, gain: 0.018, attack: 1.4 }); }), every(13, 30, () => { for (let i = 0; i < 2; i++) burst(o, { f: 900, to: 600, q: 5, t: i * 0.35, dur: 0.22, gain: 0.14 }); })],
  lager: (o) => [hiss(o, 'lowpass', 350, 0.5, 0.05, 0.6, 0.06), hiss(o, 'bandpass', 700, 0.7, 0.03, 0.8, 0.6), crackle(o, 0.1), every(0.9, 1.4, () => { for (let i = 0; i < 3; i++) tone(o, { f: 4100, t: i * 0.05, dur: 0.03, gain: 0.006, type: 'triangle' }); })],
  kampf: (o) => {
    let n = 0;
    const beat = () => { const hit = [1, 0, 0.5, 0, 0.8, 0.5, 0, 0.6][n++ % 8]; if (hit) { tone(o, { f: 95, to: 42, dur: 0.34, gain: 0.34 * hit }); burst(o, { f: 180, dur: 0.05, gain: 0.12 * hit, type: 'lowpass' }); } if (n % 32 === 1) { tone(o, { f: 73.4, dur: 7, gain: 0.05, attack: 1.2, type: 'sawtooth' }); tone(o, { f: 110, dur: 7, gain: 0.025, attack: 1.6, type: 'sawtooth' }); } };
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') beat(); }, 320);
    return [() => window.clearInterval(id), hiss(o, 'lowpass', 220, 0.6, 0.07, 0.4, 0.1)];
  },
};

/** Blendet zur gewünschten Kulisse über. Merkt sie sich, falls der Klang noch aus ist. */
export function playAmbience(name: Ambience) {
  wanted = name;
  if (!useSound.getState().ambience || current?.name === name) return;
  const c = audio();
  if (!c || !master) return;
  fadeOut();
  const out = c.createGain();
  out.gain.value = 0.0001; out.gain.exponentialRampToValueAtTime(1, c.currentTime + 2);
  out.connect(master);
  const stops = SCENES[name](out);
  current = { name, out, stop: () => stops.forEach((s) => s()) };
}

function fadeOut() {
  if (!current || !ctx) return;
  const old = current; current = null;
  old.out.gain.cancelScheduledValues(ctx.currentTime);
  old.out.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
  window.setTimeout(() => { old.stop(); old.out.disconnect(); }, 2200);
}
export function stopAmbience() { fadeOut(); }

export function sfx(name: Sfx) {
  if (!useSound.getState().effects) return;
  if (!audio() || !master) return;
  const o = master;
  switch (name) {
    case 'wurf': for (let i = 0; i < 6; i++) burst(o, { f: rnd(1800, 3400), q: 5, t: i * rnd(0.05, 0.09), dur: 0.035, gain: 0.35 * (1 - i * 0.1) }); break;
    case 'treffer': burst(o, { f: 300, dur: 0.16, gain: 0.6, type: 'lowpass' }); tone(o, { f: 150, to: 60, dur: 0.18, gain: 0.35 }); break;
    case 'daneben': burst(o, { f: 900, to: 2600, q: 1.5, dur: 0.22, gain: 0.16 }); break;
    case 'kritisch': burst(o, { f: 2600, dur: 0.12, gain: 0.45 }); tone(o, { f: 180, to: 45, dur: 0.5, gain: 0.5 }); [523, 784, 1047].forEach((f, i) => tone(o, { f, t: 0.08 + i * 0.06, dur: 0.5, gain: 0.1, type: 'triangle' })); break;
    case 'heilung': [523, 659, 784, 1047].forEach((f, i) => tone(o, { f, t: i * 0.08, dur: 0.6, gain: 0.09 })); break;
    case 'zauber': tone(o, { f: 300, to: 1400, dur: 0.4, gain: 0.1, type: 'triangle' }); burst(o, { f: 1200, to: 5000, dur: 0.45, gain: 0.12 }); break;
    case 'aufstieg': [392, 523, 659, 784, 1047].forEach((f, i) => { tone(o, { f, t: i * 0.12, dur: 0.8, gain: 0.12, type: 'triangle' }); tone(o, { f: f / 2, t: i * 0.12, dur: 0.8, gain: 0.06 }); }); break;
    case 'papier': for (let i = 0; i < 4; i++) burst(o, { f: rnd(3000, 6000), q: 0.8, t: i * 0.06, dur: 0.09, gain: 0.12 }); break;
    case 'siegel': burst(o, { f: 1500, q: 2, dur: 0.05, gain: 0.5 }); burst(o, { f: 400, dur: 0.09, gain: 0.35, type: 'lowpass' }); break;
    case 'uhr': tone(o, { f: 98, dur: 3, gain: 0.3 }); tone(o, { f: 196.5, dur: 2.4, gain: 0.12 }); tone(o, { f: 294, dur: 1.6, gain: 0.06 }); break;
    case 'sieg': [523, 659, 784].forEach((f) => tone(o, { f, dur: 1.4, gain: 0.1, type: 'triangle' })); break;
    case 'fall': tone(o, { f: 220, to: 55, dur: 0.9, gain: 0.25 }); break;
  }
}
