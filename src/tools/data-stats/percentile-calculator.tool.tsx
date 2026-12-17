import { useEffect, useMemo, useRef, useState } from 'react';
import TextTool, { CopyBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { TextField } from '../../ui/fields.tsx';
import { usePageDark } from '../../ui/data/useDark.ts';
import { seriesColor } from '../../lib/data/chart.ts';
import { cellNumber } from '../../lib/data/types.ts';
import { percentile, percentRank, readNumbers, show, type Method } from '../../lib/data/stats.ts';
import { ColumnField, NUM_KEY, NUM_PLACEHOLDER, Skipped, useNumbers } from './shared.tsx';

interface S {
  column: number;
  ps: string;
  method: Method;
  value: string;
}

const listOf = (ps: string) => [...new Set(ps.split(/[\s,;]+/).map((x) => Number(x.replace(/(st|nd|rd|th|%)$/i, ''))).filter((n) => Number.isFinite(n) && n >= 0 && n <= 100))];
const ord = (n: number) => {
  const r = Math.round(n * 10) / 10;
  if (!Number.isInteger(r)) return `${r}th`;
  const t = r % 100;
  return `${r}${t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][r % 10] ?? 'th'}`;
};

/** A box plot: lowest, quartiles, median and highest on one line. */
function BoxPlot({ s: sorted }: { s: number[] }) {
  const dark = usePageDark();
  const ink2 = dark ? '#9c9c9c' : '#666666';
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(500);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(240, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const lo = sorted[0];
  const hi = sorted[sorted.length - 1];
  const x = (v: number) => 8 + ((v - lo) / (hi - lo || 1)) * (W - 16);
  const [q1, md, q3] = [25, 50, 75].map((p) => percentile(sorted, p)!);
  const c = seriesColor(0, dark);
  const label = (v: number, l: string) => `${l} ${show(v, 2)}`;
  // The median label only when it has room between the two ends.
  const room = x(md) - 8 > 90 && W - 8 - x(md) > 90;
  return (
    <div ref={box}>
      <svg width={W} height={70} className="block" role="img" aria-label={`Box plot: lowest ${show(lo)}, quartiles ${show(q1)} and ${show(q3)}, median ${show(md)}, highest ${show(hi)}`} data-boxplot>
        <line x1={x(lo)} x2={x(hi)} y1={24} y2={24} stroke={ink2} strokeWidth={1} />
        <line x1={x(lo)} x2={x(lo)} y1={16} y2={32} stroke={ink2} strokeWidth={1} />
        <line x1={x(hi)} x2={x(hi)} y1={16} y2={32} stroke={ink2} strokeWidth={1} />
        <rect x={x(q1)} y={10} width={Math.max(2, x(q3) - x(q1))} height={28} rx={4} fill={c} fillOpacity={0.18} stroke={c} strokeWidth={2} />
        <line x1={x(md)} x2={x(md)} y1={10} y2={38} stroke={c} strokeWidth={2} />
        <text x={x(lo)} y={58} fontSize={11} fill={ink2} style={{ fontVariantNumeric: 'tabular-nums' }}>{label(lo, 'lowest')}</text>
        {room && <text x={x(md)} y={58} fontSize={11} fill={ink2} textAnchor="middle" style={{ fontVariantNumeric: 'tabular-nums' }}>{label(md, 'median')}</text>}
        <text x={x(hi)} y={58} fontSize={11} fill={ink2} textAnchor="end" style={{ fontVariantNumeric: 'tabular-nums' }}>{label(hi, 'highest')}</text>
      </svg>
    </div>
  );
}

function View({ text, s }: { text: string; s: S }) {
  const nums = useNumbers(text, s.column);
  const sorted = useMemo(() => [...nums.values].sort((a, b) => a - b), [nums]);
  if (!sorted.length) return <p className="m-0 p-3 text-sm text-muted">{text.trim() ? 'No numbers found in this text.' : 'The percentiles show here.'}</p>;
  const ps = listOf(s.ps);
  const v = cellNumber(s.value);
  const rank = v === null ? null : percentRank(sorted, v);
  return (
    <>
      <Skipped nums={nums} />
      {v !== null && rank !== null && (
        <p className="m-0 rounded-lg bg-accent-soft px-3 py-2.5 text-sm text-accent-strong" data-rank>
          <b>{show(v, 4)}</b> is at the <b>{ord(rank)} percentile</b>: {show(rank, 1)}% of the {sorted.length.toLocaleString()} values are below it{sorted.includes(v) ? ' (counting equal values as half)' : ''}.
        </p>
      )}
      <div className="card overflow-hidden">
        <table className="w-full border-collapse text-[13px]" aria-label="Percentiles">
          <thead className="bg-bg text-left text-xs text-muted">
            <tr><th className="border-b border-line px-3 py-2 font-semibold">Percentile</th><th className="border-b border-line px-3 py-2 text-right font-semibold">Value</th><th className="border-b border-line px-3 py-2 text-right font-semibold">Values at or below</th></tr>
          </thead>
          <tbody>
            {ps.map((p) => {
              const val = percentile(sorted, p, s.method);
              const at = val === null ? 0 : sorted.filter((x) => x <= val).length;
              return (
                <tr key={p} className="border-b border-line/60 last:border-0" data-p={p}>
                  <td className="px-3 py-1.5">{ord(p)}{p === 50 ? ' (median)' : p === 25 ? ' (Q1)' : p === 75 ? ' (Q3)' : ''}</td>
                  <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{val === null ? <span className="font-normal text-muted">too few values</span> : show(val, 4)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink2">{val === null ? '' : `${at.toLocaleString()} of ${sorted.length.toLocaleString()}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sorted.length > 1 && sorted[0] !== sorted[sorted.length - 1] && <div className="card p-3"><BoxPlot s={sorted} /></div>}
    </>
  );
}

export default function PercentileCalculator() {
  return (
    <TextTool<S>
      mono
      storageKey={NUM_KEY}
      inputLabel="Numbers"
      placeholder={NUM_PLACEHOLDER}
      initial={{ column: -1, ps: '10, 25, 50, 75, 90, 95, 99', method: 'inclusive', value: '' }}
      view={({ deferred, s }) => <View text={deferred} s={s} />}
      primary={({ text, s }) => {
        const sorted = readNumbers(text, s.column).values.sort((a, b) => a - b);
        return <CopyBtn primary label="Copy results" disabled={!sorted.length} text={() => listOf(s.ps).map((p) => `${ord(p)}\t${show(percentile(sorted, p, s.method), 'all')}`).join('\n')} />;
      }}
      panel={({ s, set, deferred }) => (
        <>
          <ColumnField nums={readNumbers(deferred, s.column)} onChange={(column) => set({ column })} />
          <TextField label="Percentiles" value={s.ps} onChange={(ps) => set({ ps })} />
          <Segmented label="Method" name="method" columns={3} value={s.method} onChange={(method) => set({ method })} options={[{ value: 'inclusive', label: 'Inclusive' }, { value: 'exclusive', label: 'Exclusive' }, { value: 'nearest', label: 'Nearest' }]} />
          <p className="-mt-2 m-0 text-xs text-muted">{s.method === 'inclusive' ? 'Same as Excel PERCENTILE.INC and Google Sheets PERCENTILE.' : s.method === 'exclusive' ? 'Same as Excel PERCENTILE.EXC.' : 'Always one of your values (nearest rank).'}</p>
          <TextField label="Where does this value rank?" value={s.value} placeholder="e.g. 72" onChange={(value) => set({ value })} />
        </>
      )}
    />
  );
}
