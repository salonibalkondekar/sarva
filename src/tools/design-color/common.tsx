import { useEffect, useId, useState, type ReactNode } from 'react';
import { css, parse, toHex, textOn, tryParse, ColorError, type Rgb } from '../../lib/design/color.ts';
import { copyText } from '../../ui/text/kit.tsx';

const labelCls = 'flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink2';

interface EyeDropperCtor {
  new (): { open(): Promise<{ sRGBHex: string }> };
}
export const eyeDropper = () => (typeof window !== 'undefined' ? ((window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper ?? null) : null);

export async function pickFromScreen(): Promise<string | null> {
  const E = eyeDropper();
  if (!E) return null;
  try {
    return (await new E().open()).sRGBHex;
  } catch {
    return null; // the person pressed Escape
  }
}

const dropIcon = 'M14.5 4.5l5 5M17 7l-9.5 9.5L5 19l-1 1M7.5 16.5L4 20M12 7l5 5';

/** Text box for any CSS colour, with a swatch that opens the system picker and an eyedropper. */
export function ColorIn({ label, value, onChange, compact, hideLabel }: { label: ReactNode; value: string; onChange: (v: string) => void; compact?: boolean; hideLabel?: boolean }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [error, setError] = useState('');
  // follow changes made elsewhere (sliders, swatches) unless the box is being typed in
  useEffect(() => {
    const a = tryParse(text);
    const b = tryParse(value);
    if (a && b && toHex(a) === toHex(b)) return;
    setText(value);
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const c = tryParse(value);
  const type = (t: string) => {
    setText(t);
    try {
      parse(t);
      setError('');
      onChange(t.trim());
    } catch (e) {
      setError(e instanceof ColorError ? e.message : 'That isn’t a colour.');
    }
  };
  return (
    <div className={labelCls}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : ''}>
        {label}
      </label>
      <span className="flex items-center gap-1.5">
        <span className={`checker relative flex-none overflow-hidden rounded-lg border border-line-strong ${compact ? 'h-9 w-9' : 'h-10 w-11'}`}>
          <span className="absolute inset-0" style={{ background: c ? css(c) : 'transparent' }} />
          <input type="color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={c ? toHex({ ...c, a: 1 }) : '#000000'} onChange={(e) => type(e.target.value)} aria-label={`${typeof label === 'string' ? label : 'Colour'}: pick`} />
        </span>
        <input id={id} className={`field w-full min-w-0 font-mono ${compact ? 'text-[13px]' : 'h-10 text-[14px]'} ${error ? 'border-danger' : ''}`} value={text} spellCheck={false} autoComplete="off" onChange={(e) => type(e.target.value)} aria-invalid={error ? true : undefined} />
        {eyeDropper() && (
          <button type="button" className={`icon-btn flex-none ${compact ? 'h-9 w-9' : 'h-10 w-10'}`} aria-label="Pick from the screen" title="Pick from the screen" onClick={async () => {
            const h = await pickFromScreen();
            if (h) type(h);
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dropIcon} /></svg>
          </button>
        )}
      </span>
      {error && <span className="text-xs font-normal text-danger" role="alert">{error}</span>}
    </div>
  );
}

/** One colour chip. */
export function Swatch({ color, label, sub, onClick, selected, className = '', title }: { color: Rgb; label?: ReactNode; sub?: ReactNode; onClick?: () => void; selected?: boolean; className?: string; title?: string }) {
  const style = { background: css(color), color: textOn(color.a < 1 ? { ...color, a: 1 } : color) };
  const inner = (
    <>
      {label !== undefined && <span className="text-[12px] font-semibold">{label}</span>}
      {sub !== undefined && <span className="font-mono text-[11px] opacity-85">{sub}</span>}
    </>
  );
  const cls = `checker relative flex min-w-0 flex-col items-start justify-end overflow-hidden rounded-lg ${selected ? 'ring-2 ring-accent-strong ring-offset-2 ring-offset-surface' : ''} ${className}`;
  const fill = <span className="absolute inset-0" style={{ background: style.background }} />;
  const body = <span className="relative flex w-full flex-col items-start gap-0 px-2 py-1.5 text-left" style={{ color: style.color }}>{inner}</span>;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} title={title} aria-pressed={selected}>
      {fill}
      {body}
    </button>
  ) : (
    <div className={cls} title={title}>
      {fill}
      {body}
    </div>
  );
}

/** A slider whose track shows the colours it moves through. */
export function ColorSlider({ label, value, min, max, step = 1, onChange, track, format, alpha }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; track: string; format?: (v: number) => string; alpha?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex justify-between text-[13px] font-medium text-ink2">
        <label htmlFor={id}>{label}</label>
        <span className="tabular-nums text-ink">{format ? format(value) : value}</span>
      </span>
      <input
        id={id}
        type="range"
        className={`ctrack ${alpha ? 'checker' : ''}`}
        style={alpha ? { backgroundImage: `${track}, conic-gradient(#d4d4d8 25%, transparent 0 50%, #d4d4d8 0 75%, transparent 0)`, backgroundSize: '100% 100%, 12px 12px' } : { background: track }}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </div>
  );
}

/** A CSS gradient through n colours made by f(0..1). */
export function trackOf(f: (t: number) => Rgb, n = 12): string {
  return `linear-gradient(to right, ${Array.from({ length: n + 1 }, (_, i) => css(f(i / n))).join(', ')})`;
}

/** Save a canvas as a PNG file. */
export function canvasBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('The image couldn’t be made.'))), 'image/png'));
}

/** A hex code on a swatch that copies itself; it takes the swatch's text colour. */
export function HexCopy({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="-mx-1 self-start rounded px-1 font-mono text-[13px] font-semibold hover:bg-black/10"
      title="Copy"
      data-copy={text}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }
      }}
    >
      {done ? 'Copied' : (label ?? text)}
    </button>
  );
}
