import { useEffect, useMemo, useState } from 'react';
import { Shuffle, Sparkles } from 'lucide-react';
import type { Appearance, Character, Npc } from '../core/types';
import { npcFigure } from '../core/avatar/npc';
import { renderCharacter } from '../core/avatar';
import { cn, Field, Tabs } from './components';

const cache = new Map<string, string>();

export function figureKey(ch: Character, crop: string) {
  return JSON.stringify([crop, ch.appearance, ch.race, ch.hp <= 0, ch.conditions, ch.inventory.map((i) => [i.gearId, i.equipped, i.slotUsed, i.condition, i.magicBonus, i.rarity, i.color, i.category, i.quantity, i.name])]);
}

/** Daten-URL der Figur, zwischengespeichert. Neu berechnet nur bei Änderung von Aussehen, Inventar oder Zustand. */
export function figureUrl(ch: Character, crop: 'full' | 'bust' | 'head' = 'full') {
  const key = figureKey(ch, crop);
  const hit = cache.get(key);
  if (hit) return hit;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderCharacter(ch, { crop }))}`;
  if (cache.size > 200) cache.clear();
  cache.set(key, url);
  return url;
}

const rasters = new Map<string, string>();
/** Figur einmalig als Pixelbild – für bewegte Ansichten wie das Kampfraster, damit das Handy flüssig bleibt. */
export function useFigureRaster(ch: Character | undefined, crop: 'full' | 'bust' | 'head', px = 192): string | undefined {
  const url = ch ? figureUrl(ch, crop) : undefined;
  const [, bump] = useState(0);
  useEffect(() => {
    if (!url || rasters.has(url)) return;
    let live = true;
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = px;
      cv.getContext('2d')?.drawImage(img, 0, 0, px, px);
      if (rasters.size > 40) rasters.clear();
      try { rasters.set(url, cv.toDataURL('image/png')); } catch { rasters.set(url, url); }
      if (live) bump((n) => n + 1);
    };
    img.src = url;
    return () => { live = false; };
  }, [url, px]);
  return url && (rasters.get(url) ?? url);
}

/** Figur als Bild (isoliertes SVG). */
export function CharacterFigure({ ch, crop = 'full', className, style, title }: { ch: Character; crop?: 'full' | 'bust' | 'head'; className?: string; style?: React.CSSProperties; title?: string }) {
  const key = figureKey(ch, crop);
  const src = useMemo(() => figureUrl(ch, crop), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <img src={src} alt={title ?? `Darstellung von ${ch.name}`} className={className} style={style} draggable={false} data-testid={`figure-${crop}`} data-figure={encodeURIComponent(key).length} />;
}

/** Brustbild-Porträt im Rahmen (ersetzt das frühere Foto-Porträt). */
export function HeroPortrait({ ch, size = 64, className }: { ch: Character; size?: number; className?: string }) {
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-b from-ink-700 to-ink-950 ring-2 ring-gold-600/50', className)} style={{ width: size, height: size }}>
      <CharacterFigure ch={ch} crop="bust" className="h-full w-full" />
    </div>
  );
}

/** Porträt einer Person: hochgeladenes Bild oder gezeichnetes Brustbild. Tote sind entsättigt. */
export function NpcPortrait({ n, size = 64, className }: { n: Npc; size?: number; className?: string }) {
  const fig = useMemo(() => npcFigure(n), [n]);
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-b from-ink-600 to-ink-950 ring-2 ring-gold-600/50', n.status === 'tot' && 'grayscale', className)} style={{ width: size, height: size }}>
      {n.image ? <img src={n.image} alt={`Porträt von ${n.name}`} className="h-full w-full object-cover" /> : <CharacterFigure ch={fig} crop="bust" className="h-full w-full" title={`Porträt von ${n.name}`} />}
    </div>
  );
}

const SKIN = ['#f1d2b6', '#e8b98f', '#d9a77e', '#c08a63', '#9a6a4a', '#6e4a34', '#4a3226', '#a4585e', '#8c9a6a', '#7f9fb5'];
const HAIR = ['#1f1a14', '#3b2a1c', '#5a3a22', '#8a5a2b', '#b5562a', '#c9a24a', '#e2d2a0', '#d9d4c7', '#7a7f87', '#3f4a7a', '#7d2b1f', '#2f5d4a'];
const EYES = ['#4a6b8a', '#3f8a6b', '#5a3a22', '#7a5a2a', '#6f7a82', '#d4a640', '#8a2b2b', '#6b4a9a'];
const CLOTH = ['#7a6a4f', '#4a4238', '#6b2a22', '#2f4a6b', '#3f5527', '#5b3e28', '#8c7a5a', '#3d4770', '#2b2a2e', '#a89474', '#6e5a7a', '#a3703a'];

function Swatches({ value, colors, onChange, label }: { value: string; colors: string[]; onChange: (c: string) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={label}>
      {colors.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={`${label} ${c}`} onClick={() => onChange(c)} className={cn('h-8 w-8 rounded-full border-2 transition', value === c ? 'scale-110 border-gold-300' : 'border-ink-600')} style={{ background: c }} />
      ))}
      <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-ink-500 text-xs text-parchment-200/60" title="Eigene Farbe">
        +
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${label} frei wählen`} />
      </label>
    </div>
  );
}

function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={cn('chip min-h-[36px] px-3', value === v ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-gold-700/30 text-parchment-200/75')}>{l}</button>
      ))}
    </div>
  );
}

type Tab = 'koerper' | 'gesicht' | 'haare' | 'kleidung';

/** Editor für das Grundaussehen. Ausrüstung kommt ausschließlich aus dem Inventar. */
export function AppearanceEditor({ value, onChange }: { value: Appearance; onChange: (a: Appearance) => void }) {
  const [tab, setTab] = useState<Tab>('koerper');
  const set = <K extends keyof Appearance>(k: K, v: Appearance[K]) => onChange({ ...value, [k]: v });
  const random = () => {
    const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
    onChange({
      ...value,
      skin: pick(SKIN.slice(0, 7)), hairColor: pick(HAIR), eyes: pick(EYES),
      hair: pick(['kurz', 'lang', 'zopf', 'glatze', 'wild', 'dutt', 'locken', 'irokese'] as const),
      beard: pick(['keiner', 'keiner', 'stoppeln', 'kinnbart', 'vollbart', 'schnurrbart'] as const),
      expression: pick(['neutral', 'laecheln', 'grimmig'] as const), scar: Math.random() < 0.25,
      shirtColor: pick(CLOTH), pantsColor: pick(CLOTH), shirt: pick(['hemd', 'tunika'] as const),
    });
  };
  return (
    <div>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">{/* min-w-0: Reiterleiste darf scrollen statt die Seite zu verbreitern */}
          <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'koerper', label: 'Körper' }, { id: 'gesicht', label: 'Gesicht' }, { id: 'haare', label: 'Haare' }, { id: 'kleidung', label: 'Kleidung' }]} />
        </div>
        <button type="button" className="btn-secondary !min-h-[38px] shrink-0 !px-3" onClick={random} title="Zufälliges Aussehen"><Shuffle size={15} /> Zufall</button>
      </div>
      <div className="space-y-4">
        {tab === 'koerper' && (
          <>
            <Field group label="Statur"><Choice value={value.build} onChange={(v) => set('build', v)} label="Statur" options={[['auto', 'Nach Volk'], ['mensch', 'Mittel'], ['elf', 'Schlank'], ['zwerg', 'Stämmig'], ['halbling', 'Klein'], ['ork', 'Massig']]} /></Field>
            <Field group label="Hautfarbe"><Swatches value={value.skin} colors={SKIN} onChange={(c) => set('skin', c)} label="Hautfarbe" /></Field>
            <Field group label="Ohren"><Choice value={value.ears} onChange={(v) => set('ears', v)} label="Ohren" options={[['auto', 'Nach Volk'], ['mensch', 'Rund'], ['spitz', 'Spitz']]} /></Field>
            <Field group label="Hörner"><Choice value={value.horns} onChange={(v) => set('horns', v)} label="Hörner" options={[['keine', 'Keine'], ['widder', 'Widderhörner'], ['spitz', 'Spitze Hörner']]} /></Field>
          </>
        )}
        {tab === 'gesicht' && (
          <>
            <Field group label="Augenfarbe"><Swatches value={value.eyes} colors={EYES} onChange={(c) => set('eyes', c)} label="Augenfarbe" /></Field>
            <Field group label="Ausdruck"><Choice value={value.expression} onChange={(v) => set('expression', v)} label="Ausdruck" options={[['neutral', 'Neutral'], ['laecheln', 'Lächelnd'], ['grimmig', 'Grimmig']]} /></Field>
            <Field group label="Merkmale">
              <div className="flex flex-wrap gap-3 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={value.scar} onChange={(e) => set('scar', e.target.checked)} /> Narbe</label>
                <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={value.warpaint} onChange={(e) => set('warpaint', e.target.checked)} /> Kriegsbemalung</label>
              </div>
            </Field>
          </>
        )}
        {tab === 'haare' && (
          <>
            <Field group label="Frisur"><Choice value={value.hair} onChange={(v) => set('hair', v)} label="Frisur" options={[['kurz', 'Kurz'], ['lang', 'Lang'], ['zopf', 'Zopf'], ['dutt', 'Dutt'], ['locken', 'Locken'], ['wild', 'Wild'], ['irokese', 'Irokese'], ['glatze', 'Glatze']]} /></Field>
            <Field group label="Haarfarbe"><Swatches value={value.hairColor} colors={HAIR} onChange={(c) => set('hairColor', c)} label="Haarfarbe" /></Field>
            <Field group label="Bart"><Choice value={value.beard} onChange={(v) => set('beard', v)} label="Bart" options={[['keiner', 'Keiner'], ['stoppeln', 'Stoppeln'], ['schnurrbart', 'Schnurrbart'], ['kinnbart', 'Kinnbart'], ['vollbart', 'Vollbart'], ['zwergenbart', 'Zwergenbart']]} /></Field>
          </>
        )}
        {tab === 'kleidung' && (
          <>
            <p className="text-xs text-parchment-200/55">Grundkleidung unter der Ausrüstung. Rüstung, Waffen, Umhänge und Accessoires kommen aus dem Inventar.</p>
            <Field group label="Oberteil"><Choice value={value.shirt} onChange={(v) => set('shirt', v)} label="Oberteil" options={[['hemd', 'Hemd'], ['tunika', 'Tunika'], ['keins', 'Keins']]} /></Field>
            <Field group label="Farbe Oberteil"><Swatches value={value.shirtColor} colors={CLOTH} onChange={(c) => set('shirtColor', c)} label="Farbe Oberteil" /></Field>
            <Field group label="Unterteil"><Choice value={value.pants} onChange={(v) => set('pants', v)} label="Unterteil" options={[['hose', 'Hose'], ['rock', 'Rock']]} /></Field>
            <Field group label="Farbe Unterteil"><Swatches value={value.pantsColor} colors={CLOTH} onChange={(c) => set('pantsColor', c)} label="Farbe Unterteil" /></Field>
            <Field group label="Schuhe"><Choice value={value.boots} onChange={(v) => set('boots', v)} label="Schuhe" options={[['stiefel', 'Stiefel'], ['sandalen', 'Sandalen'], ['barfuss', 'Barfuß']]} /></Field>
            <Field group label="Farbe Schuhe"><Swatches value={value.bootsColor} colors={CLOTH} onChange={(c) => set('bootsColor', c)} label="Farbe Schuhe" /></Field>
          </>
        )}
        <label className="flex items-center gap-2 border-t border-gold-700/20 pt-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-gold-500" checked={value.showMagic} onChange={(e) => set('showMagic', e.target.checked)} /> <Sparkles size={15} className="text-arcane-400" /> Magische Effekte anzeigen (Leuchten magischer Gegenstände)</label>
      </div>
    </div>
  );
}
