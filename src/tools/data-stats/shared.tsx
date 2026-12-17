import { useEffect, useMemo, useRef, useState } from 'react';
import { SelectField } from '../../ui/fields.tsx';
import { usePageDark } from '../../ui/data/useDark.ts';
import { seriesColor } from '../../lib/data/chart.ts';
import { histogram, readNumbers, show, type Numbers } from '../../lib/data/stats.ts';

export const NUM_KEY = 'sarva:numbers';
export const NUM_PLACEHOLDER = 'Paste numbers: one per line, or separated by commas or spaces. A CSV or cells copied from a spreadsheet work too.';

export function useNumbers(text: string, column: number): Numbers {
  return useMemo(() => readNumbers(text, column), [text, column]);
}

/** Column choice when the pasted text is a table. */
export function ColumnField({ nums, onChange }: { nums: Numbers; onChange: (c: number) => void }) {
  if (!nums.columns) return null;
  return <SelectField label="Column" value={String(nums.column)} onChange={(v) => onChange(Number(v))} options={nums.columns.map((c, i) => ({ value: String(i), label: c }))} />;
}

export function Skipped({ nums }: { nums: Numbers }) {
  if (!nums.skipped.length) return null;
  const list = nums.skipped.slice(0, 5).map((s) => `“${s.length > 20 ? `${s.slice(0, 20)}…` : s}”`).join(', ');
  return (
    <p className="m-0 text-xs text-muted" data-skipped>
      {nums.skipped.length} entr{nums.skipped.length === 1 ? 'y is' : 'ies are'} not {nums.skipped.length === 1 ? 'a number' : 'numbers'} and {nums.skipped.length === 1 ? 'was' : 'were'} left out: {list}
      {nums.skipped.length > 5 ? '…' : ''}
    </p>
  );
}

export type Digits = '2' | '4' | '6' | 'all';
export const digitsOf = (d: Digits): number | 'all' => (d === 'all' ? 'all' : Number(d));

/** A stat tile: label above, value below. */
export function Tile({ label, value, sub, big }: { label: string; value: string; sub?: string; big?: boolean }) {
  return (
    <div className="card flex min-w-0 flex-col gap-0.5 px-3 py-2" data-stat={label}>
      <span className="truncate text-xs text-muted">{label}</span>
      <span className={`h-display truncate font-semibold tabular-nums ${big ? 'text-3xl' : 'text-lg'}`} title={value}>{value}</span>
      {sub && <span className="truncate text-xs text-muted">{sub}</span>}
    </div>
  );
}

const INK = { light: { ink2: '#666666', grid: '#e7e7e7', axis: '#c2c2c2' }, dark: { ink2: '#9c9c9c', grid: '#303030', axis: '#474747' } };

/** How the values spread: one column per range, with the average marked. */
export function Histogram({ values, iqr, mean, digits }: { values: number[]; iqr: number; mean: number; digits: number | 'all' }) {
  const dark = usePageDark();
  const c = INK[dark ? 'dark' : 'light'];
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const bins = useMemo(() => histogram(values, iqr), [values, iqr]);
  const H = 180;
  const top = 12;
  const max = Math.max(...bins.map((b) => b.count));
  const step = max <= 5 ? 1 : Math.ceil(max / 4 / (10 ** Math.floor(Math.log10(max / 4)))) * 10 ** Math.floor(Math.log10(max / 4));
  const ticks: number[] = [];
  for (let t = 0; t <= max; t += step) ticks.push(t);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  const ymax = ticks[ticks.length - 1];
  const left = 12 + String(ymax).length * 7 + 8;
  const right = w - 12;
  const lo = bins[0].from;
  const hi = bins[bins.length - 1].to;
  const sx = (v: number) => left + ((v - lo) / (hi - lo || 1)) * (right - left);
  const sy = (v: number) => top + H - (v / ymax) * H;
  const bw = (right - left) / bins.length;
  const fmt = (v: number) => show(v, typeof digits === 'number' ? Math.min(digits, 2) : 2);
  const every = Math.max(1, Math.ceil(bins.length / Math.floor((right - left) / 70)));
  const color = seriesColor(0, dark);
  return (
    <div ref={box} className="card relative p-3" onMouseLeave={() => setTip(null)}>
      <p className="m-0 mb-1 text-[13px] font-semibold">How the values spread</p>
      <svg width={w - 24} height={top + H + 28} role="img" aria-label="Histogram of the values" className="block max-w-full overflow-visible" data-histogram>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={right} y1={sy(t)} y2={sy(t)} stroke={t === 0 ? c.axis : c.grid} strokeWidth={1} />
            <text x={left - 6} y={sy(t) + 4} fontSize={11} fill={c.ink2} textAnchor="end" style={{ fontVariantNumeric: 'tabular-nums' }}>{t}</text>
          </g>
        ))}
        {bins.map((b, i) => {
          const x = left + i * bw + 1;
          const h = sy(0) - sy(b.count);
          const ww = Math.max(1, bw - 2);
          const r = Math.min(4, ww / 2, h);
          const y = sy(b.count);
          return (
            <g key={i} data-bin={b.count} onMouseMove={(e) => { const rr = box.current!.getBoundingClientRect(); setTip({ x: e.clientX - rr.left, y: e.clientY - rr.top, text: `${fmt(b.from)} to under ${fmt(b.to)}\n${b.count} value${b.count === 1 ? '' : 's'}` }); }}>
              <rect x={x - 1} y={top} width={bw} height={H} fill="transparent" />
              {b.count > 0 && <path d={`M${x} ${sy(0)}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + ww - r}A${r} ${r} 0 0 1 ${x + ww} ${y + r}V${sy(0)}Z`} fill={color} />}
            </g>
          );
        })}
        {bins.map((b, i) => (i % every === 0 ? <text key={`l${i}`} x={left + i * bw} y={top + H + 16} fontSize={11} fill={c.ink2} textAnchor={i === 0 ? 'start' : 'middle'} style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(b.from)}</text> : null))}
        <line x1={sx(mean)} x2={sx(mean)} y1={top - 4} y2={top + H} stroke={c.ink2} strokeWidth={1} pointerEvents="none" />
        <text x={Math.min(sx(mean) + 4, right - 60)} y={top + 6} fontSize={11} fill={c.ink2} pointerEvents="none">average</text>
      </svg>
      {tip && (
        <div role="tooltip" className="pointer-events-none absolute z-10 whitespace-pre-line rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs leading-snug shadow-md" style={{ left: Math.min(tip.x + 12, w - 170), top: tip.y + 12 }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
