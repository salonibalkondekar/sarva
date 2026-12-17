import { useEffect, useState } from 'react';
import { CalcLayout, NumInput, PickGrid, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon } from '../../ui/fields.tsx';
import { copyText } from '../../ui/text/kit.tsx';
import { makeRng, type Rng } from '../../lib/calc/random.ts';
import { contrast } from '../../lib/qrdraw.ts';
import { GoBtn, useKeys } from './common.tsx';

type Mode = 'any' | 'pastel' | 'vivid' | 'dark' | 'grey' | 'harmony';
interface S {
  mode: Mode;
  count: number;
  format: 'hex' | 'rgb' | 'hsl';
}
interface Swatch {
  h: number;
  s: number;
  l: number;
  locked?: boolean;
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
}
const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function make(mode: Mode, rng: Rng, i: number, base: number, n: number): Swatch {
  const r = (a: number, b: number) => a + rng.next() * (b - a);
  switch (mode) {
    case 'pastel': return { h: r(0, 360), s: r(55, 85), l: r(78, 88) };
    case 'vivid': return { h: r(0, 360), s: r(80, 100), l: r(45, 58) };
    case 'dark': return { h: r(0, 360), s: r(30, 70), l: r(14, 28) };
    case 'grey': return { h: base, s: r(0, 8), l: r(12, 92) };
    case 'harmony': return { h: (base + (360 / n) * i + r(-6, 6) + 360) % 360, s: r(55, 75), l: r(45, 65) };
    default: return { h: r(0, 360), s: r(25, 95), l: r(20, 85) };
  }
}

export default function RandomColorGenerator() {
  const [s, set, reset] = useSaved<S>('randcolor', { mode: 'any', count: 5, format: 'hex' });
  const [list, setList] = useState<Swatch[]>([]);
  const [copied, setCopied] = useState<number | null>(null);
  const n = Number.isFinite(s.count) ? Math.max(1, Math.min(24, Math.round(s.count))) : 5;
  const go = () => {
    const rng = makeRng();
    const base = rng.next() * 360;
    setList((old) => Array.from({ length: n }, (_, i) => (old[i]?.locked ? old[i] : make(s.mode, rng, i, base, n))));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(go, [s.mode, n]);
  useKeys({ Space: go });
  const hex = (c: Swatch) => hslToHex(c.h, c.s, c.l);
  const fmt = (c: Swatch) => {
    const x = hex(c);
    if (s.format === 'hex') return x;
    if (s.format === 'rgb') return `rgb(${hexToRgb(x).join(', ')})`;
    return `hsl(${Math.round(c.h)} ${Math.round(c.s)}% ${Math.round(c.l)}%)`;
  };
  const css = () => `:root {\n${list.map((c, i) => `  --colour-${i + 1}: ${fmt(c)};`).join('\n')}\n}`;
  return (
    <CalcLayout
      onReset={() => (reset(), setList([]))}
      copy={() => list.map(fmt).join('\n')}
      copyLabel="Copy colours"
      actions={
        <button type="button" className="btn btn-ghost" onClick={() => copyText(css())}>
          Copy as CSS
        </button>
      }
      panel={
        <>
          <PickGrid label="Kind" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'any', label: 'Any' }, { value: 'pastel', label: 'Pastel' }, { value: 'vivid', label: 'Vivid' }, { value: 'dark', label: 'Dark' }, { value: 'grey', label: 'Greys' }, { value: 'harmony', label: 'Matching set' }]} />
          <NumInput label="How many" value={s.count} onChange={(count) => set({ count })} integer min={1} max={24} />
          <Segmented label="Show as" name="rc-fmt" value={s.format} onChange={(format) => set({ format })} options={[{ value: 'hex', label: 'HEX' }, { value: 'rgb', label: 'RGB' }, { value: 'hsl', label: 'HSL' }]} />
        </>
      }
    >
      <section className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${n > 8 ? 120 : 150}px, 1fr))` }} data-swatches>
        {list.map((c, i) => {
          const x = hex(c);
          const ink = contrast(x, '#ffffff') >= contrast(x, '#111111') ? '#ffffff' : '#111111';
          return (
            <div key={i} className="card flex min-w-0 flex-col overflow-hidden" data-swatch={x}>
              <button
                type="button"
                className="flex h-28 items-end justify-between p-2 text-left"
                style={{ background: x, color: ink }}
                onClick={async () => {
                  if (await copyText(fmt(c))) {
                    setCopied(i);
                    setTimeout(() => setCopied(null), 1100);
                  }
                }}
                aria-label={`Copy ${fmt(c)}`}
              >
                <span className="text-[12px] font-medium opacity-80">{copied === i ? 'Copied' : ''}</span>
              </button>
              <div className="flex items-center gap-1 px-2.5 py-1.5">
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]" data-value>{fmt(c)}</span>
                <button type="button" className="icon-quiet h-7 w-7 flex-none" aria-pressed={!!c.locked} aria-label={c.locked ? `Unlock ${x}` : `Keep ${x}`} title={c.locked ? 'Kept: click to let it change' : 'Keep this one'} onClick={() => setList((l) => l.map((v, j) => (j === i ? { ...v, locked: !v.locked } : v)))}>
                  <Icon d={c.locked ? 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3' : 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2'} size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </section>
      <GoBtn onClick={go}>New colours</GoBtn>
    </CalcLayout>
  );
}
