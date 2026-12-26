import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X, EyeOff, AlertTriangle } from 'lucide-react';
import { hpState } from '../core/rules';
import { useDm } from '../state/store';

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Card({ title, actions, children, className, bodyClass }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn('card', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-gold-700/15 px-4 py-3">
          <h2 className="card-title">{title}</h2>
          <div className="flex items-center gap-1">{actions}</div>
        </header>
      )}
      <div className={cn('p-4', bodyClass)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-parchment-200/60">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', h);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn('relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-gold-700/30 bg-ink-850 shadow-2xl animate-fadein sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-gold-700/20 px-5 py-3">
          <h2 className="font-display text-lg text-gold-300">{title}</h2>
          <button className="btn-ghost !min-h-[40px] !px-2" onClick={onClose} aria-label="Schließen">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gold-700/20 px-5 py-3 safe-bottom">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Beschriftetes Feld. `group` für Gruppen aus mehreren Schaltflächen (kein <label>, damit Knöpfe ihren eigenen Namen behalten). */
export function Field({ label, children, hint, className, group }: { label: string; children: ReactNode; hint?: ReactNode; className?: string; group?: boolean }) {
  const inner = (
    <>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-parchment-200/50">{hint}</span>}
    </>
  );
  // Zahlenfelder enthalten Knöpfe – ein umschließendes <label> würde Klicks auf den Text an den Minus-Knopf weiterleiten
  const asGroup = group || (isValidElement(children) && children.type === NumberInput);
  return asGroup ? <div role="group" aria-label={label} className={cn('block', className)}>{inner}</div> : <label className={cn('block', className)}>{inner}</label>;
}

/** Zahleneingabe mit Plus/Minus-Tasten, die lokale Eingaben erst beim Verlassen übernimmt. */
export function NumberInput({ value, onChange, min, max, step = 1, className, ariaLabel, compact }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string; ariaLabel?: string; compact?: boolean }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const commit = () => {
    const n = parseFloat(txt.replace(',', '.'));
    if (Number.isFinite(n)) onChange(clamp(n));
    else setTxt(String(value));
  };
  return (
    <div className={cn('flex items-stretch', className)}>
      <button type="button" className={cn('btn-icon rounded-r-none', compact && '!h-10 !w-9')} aria-label={`${ariaLabel ?? 'Wert'} verringern`} onClick={() => onChange(clamp(value - step))} disabled={min !== undefined && value <= min}>
        <Minus size={16} />
      </button>
      <input
        aria-label={ariaLabel}
        inputMode="decimal"
        className={cn('input rounded-none border-x-0 text-center tabular-nums', compact ? '!min-h-[40px] w-14 px-1' : 'w-16')}
        value={txt}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <button type="button" className={cn('btn-icon rounded-l-none', compact && '!h-10 !w-9')} aria-label={`${ariaLabel ?? 'Wert'} erhöhen`} onClick={() => onChange(clamp(value + step))} disabled={max !== undefined && value >= max}>
        <Plus size={16} />
      </button>
    </div>
  );
}

/** Textfeld, das bei jeder Eingabe speichert (lokaler Zustand verhindert Cursor-Sprünge). */
export function TextInput({ value, onChange, placeholder, className, multiline, rows = 3, ariaLabel }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; multiline?: boolean; rows?: number; ariaLabel?: string }) {
  const [v, setV] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(value);
  }, [value]);
  const props = {
    value: v,
    placeholder,
    'aria-label': ariaLabel,
    className: cn('input', className),
    onFocus: () => (focused.current = true),
    onBlur: () => {
      focused.current = false;
      if (v !== value) onChange(v);
    },
    onChange: (e: { target: { value: string } }) => {
      setV(e.target.value);
      onChange(e.target.value);
    },
  };
  return multiline ? <textarea rows={rows} {...props} /> : <input {...props} />;
}

export function HpBar({ hp, maxHp, tempHp = 0, size = 'md' }: { hp: number; maxHp: number; tempHp?: number; size?: 'sm' | 'md' | 'lg' }) {
  const st = hpState(hp, maxHp);
  const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
  const tpct = maxHp > 0 ? Math.min(100 - pct, (tempHp / maxHp) * 100) : 0;
  const color = st === 'ok' ? 'from-moss-400 to-moss-500' : st === 'angeschlagen' ? 'from-gold-400 to-gold-600' : 'from-blood-400 to-blood-600';
  const h = size === 'sm' ? 'h-2' : size === 'lg' ? 'h-4' : 'h-3';
  return (
    <div className={cn('relative w-full overflow-hidden rounded-full bg-ink-950 ring-1 ring-gold-700/30', h)} role="progressbar" aria-valuenow={hp} aria-valuemin={0} aria-valuemax={maxHp} aria-label="Lebenspunkte">
      <div className={cn('absolute inset-y-0 left-0 rounded-full bg-gradient-to-r transition-all duration-500', color, (st === 'kritisch' || st === 'bewusstlos') && 'animate-pulse')} style={{ width: `${pct}%` }} />
      {tempHp > 0 && <div className="absolute inset-y-0 bg-arcane-400/70 transition-all" style={{ left: `${pct}%`, width: `${tpct}%` }} />}
    </div>
  );
}

export function HpWarning({ hp, maxHp }: { hp: number; maxHp: number }) {
  const st = hpState(hp, maxHp);
  if (st !== 'kritisch' && st !== 'bewusstlos') return null;
  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-blood-500/50 bg-blood-600/20 px-2.5 py-1.5 text-xs font-medium text-blood-400" role="alert">
      <AlertTriangle size={14} />
      {st === 'bewusstlos' ? 'Bewusstlos – Todesrettungswürfe!' : 'Kritische Lebenspunkte!'}
    </div>
  );
}

export function Badge({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'red' | 'green' | 'blue' | 'gray' }) {
  const tones = {
    gold: 'border-gold-600/40 text-gold-300 bg-gold-600/10',
    red: 'border-blood-500/40 text-blood-400 bg-blood-600/10',
    green: 'border-moss-500/40 text-moss-400 bg-moss-500/10',
    blue: 'border-arcane-500/40 text-arcane-400 bg-arcane-500/10',
    gray: 'border-parchment-200/20 text-parchment-200/70 bg-ink-700/40',
  };
  return <span className={cn('chip', tones[tone])}>{children}</span>;
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-gold-700/30 px-6 py-10 text-center">
      {icon && <div className="text-gold-600">{icon}</div>}
      <p className="font-display text-gold-300">{title}</p>
      {text && <p className="max-w-sm text-sm text-parchment-200/60">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Zeigt Inhalte nur im Spielleiter-Modus. Im Spielermodus wird nichts gerendert. */
export function DmOnly({ children, label = 'Nur für den Spielleiter' }: { children: ReactNode; label?: string }) {
  const dm = useDm();
  if (!dm) return null;
  return (
    <div className="dm-box">
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-arcane-400">
        <EyeOff size={13} /> {label}
      </div>
      {children}
    </div>
  );
}

export function ConfirmButton({ onConfirm, children, className, confirmText = 'Wirklich?', title }: { onConfirm: () => void; children: ReactNode; className?: string; confirmText?: string; title?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={cn(className, armed && '!border-blood-500 !bg-blood-600/40 !text-parchment-50')}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {armed ? confirmText : children}
    </button>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="no-scrollbar -mx-1 mb-4 flex gap-1 overflow-x-auto px-1" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn('whitespace-nowrap rounded-xl px-3.5 py-2 text-sm transition min-h-[40px]', value === t.id ? 'bg-gold-500/15 text-gold-300 ring-1 ring-gold-500/40' : 'text-parchment-200/70 hover:bg-ink-700')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Portrait({ src, name, size = 64, className }: { src?: string; name: string; size?: number; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-2xl ring-2 ring-gold-600/50 bg-gradient-to-br from-ink-700 to-ink-950', className)} style={{ width: size, height: size }}>
      {src ? <img src={src} alt={`Porträt von ${name}`} className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center font-display text-gold-400" style={{ fontSize: size * 0.36 }}>{initials || '?'}</div>}
    </div>
  );
}

/** Lädt ein Bild, verkleinert es auf max. `max` px und liefert eine JPEG-Data-URL. */
export function readImageFile(file: File, max = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('Bild konnte nicht gelesen werden'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ungültiges Bildformat'));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * scale);
        cv.height = Math.round(img.height * scale);
        cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/jpeg', 0.85));
      };
      img.src = fr.result as string;
    };
    fr.readAsDataURL(file);
  });
}

export function ImagePicker({ onPick, children, className, max }: { onPick: (dataUrl: string) => void; children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.click()}>
        {children}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) onPick(await readImageFile(f, max));
          e.target.value = '';
        }}
      />
    </>
  );
}

export function downloadText(filename: string, text: string, mime = 'application/json') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function formatDate(iso: string, withTime = false) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('de-DE', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
}
