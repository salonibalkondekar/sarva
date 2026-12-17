import { useEffect, useMemo, useRef, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import CsvTool, { type CsvCtx, type Table } from '../../ui/data/CsvTool.tsx';
import { ColumnChips, ColumnSelect } from '../../ui/data/columns.tsx';
import { AGG_NAME, MAX_SERIES, chartData, drawChart, fmtValue, xTypeOf, type Agg, type ChartData, type Kind, type Order } from '../../lib/data/chart.ts';
import { columnType } from '../../lib/data/types.ts';
import { baseName } from '../../lib/format.ts';
import { usePageDark } from '../../ui/data/useDark.ts';

interface S {
  kind: Kind;
  x: number;
  ys: number[];
  agg: Agg;
  order: Order;
  title: string;
  titleSet: boolean;
  out: 'png' | 'svg';
  look: 'day' | 'night';
  transparent: boolean;
  table: boolean;
}

/** A first guess: a text or date column across, the first number column up. */
function guess(t: Table): S {
  const kinds = t.headers.map((_, c) => columnType(t.rows.slice(0, 2000).map((r) => r[c] ?? '')));
  const nums = kinds.map((k, c) => (k === 'integer' || k === 'number' ? c : -1)).filter((c) => c >= 0);
  const date = kinds.indexOf('date');
  const text = kinds.findIndex((k, c) => k === 'text' && new Set(t.rows.slice(0, 2000).map((r) => r[c])).size <= 60);
  const x = date >= 0 ? date : text >= 0 ? text : 0;
  const ys = nums.filter((c) => c !== x).slice(0, 1);
  return { kind: date >= 0 ? 'line' : 'bar', x, ys: ys.length ? ys : [], agg: ys.length ? 'sum' : 'count', order: 'value', title: '', titleSet: false, out: 'png', look: document.documentElement.dataset.theme === 'dark' ? 'night' : 'day', transparent: false, table: false };
}

const autoTitle = (d: ChartData, agg: Agg) => (d.kind === 'scatter' ? `${d.yName} against ${d.xName}` : agg === 'count' ? `Rows by ${d.xName}` : `${AGG_NAME[agg]} ${d.yName} by ${d.xName}`);

function Chart({ ctx }: { ctx: CsvCtx<S> }) {
  const { s, table } = ctx;
  const dark = usePageDark();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(760);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(320, Math.floor(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const d = useMemo(() => chartData(table, s), [table, s.kind, s.x, s.ys, s.agg, s.order]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = s.titleSet ? s.title : autoTitle(d, s.agg);
  const empty = d.kind === 'scatter' ? !d.points.some((p) => p.pts.length) : !d.labels.length || d.series.every((x) => x.values.every((v) => v === null));
  const svg = useMemo(() => (empty ? '' : drawChart(d, { width: w, dark, transparent: true, title }).svg), [d, w, dark, title, empty]);
  const move = (e: React.MouseEvent) => {
    const el = (e.target as Element).closest('[data-tip]');
    const r = box.current!.getBoundingClientRect();
    setTip(el ? { x: e.clientX - r.left, y: e.clientY - r.top, text: el.getAttribute('data-tip') ?? '' } : null);
  };
  const needNumbers = s.kind === 'scatter' ? !s.ys.length : s.agg !== 'count' && !s.ys.length;
  return (
    <>
      <div ref={box} className="card relative overflow-hidden" onMouseMove={move} onMouseLeave={() => setTip(null)}>
        {empty ? (
          <p className="m-0 p-10 text-center text-sm text-muted" data-empty>{needNumbers ? 'Pick a number column to plot.' : s.kind === 'scatter' ? 'No rows have numbers in both columns.' : 'No numbers to plot in these columns.'}</p>
        ) : (
          <div className="leading-none" dangerouslySetInnerHTML={{ __html: svg }} data-chart />
        )}
        {tip && (
          <div role="tooltip" className="pointer-events-none absolute z-10 max-w-64 whitespace-pre-line rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs leading-snug text-ink shadow-md" style={{ left: Math.min(tip.x + 14, w - 180), top: tip.y + 14 }}>
            <span className="font-semibold">{tip.text.split('\n')[0]}</span>
            {'\n'}
            {tip.text.split('\n').slice(1).join('\n')}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="m-0 mr-auto text-[13px] text-ink2" data-note>
          {d.kind === 'scatter' ? `${d.total.toLocaleString()} points` : `${d.labels.length.toLocaleString()} ${d.kind === 'pie' ? 'slices' : 'groups'}`}
          {d.dropped ? `, the top ${d.labels.length} of ${d.total.toLocaleString()} shown` : ''}
          {d.kind === 'pie' && d.total > d.labels.length ? `, smallest ${d.total - d.labels.length + 1} folded into Other` : ''}
          {d.kind === 'scatter' && d.total > 4000 ? ', drawn from an even sample' : ''}.
        </p>
        {!empty && d.kind !== 'scatter' && <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" aria-pressed={s.table} onClick={() => ctx.set({ table: !s.table })}>{s.table ? 'Hide numbers' : 'Show numbers'}</button>}
      </div>
      {s.table && d.kind !== 'scatter' && (
        <div className="card max-h-72 overflow-auto">
          <table className="w-full border-collapse text-[13px]" aria-label="Chart numbers">
            <thead className="sticky top-0 bg-bg text-left text-xs text-muted">
              <tr><th className="border-b border-line px-3 py-1.5 font-semibold">{d.xName}</th>{d.series.map((x) => <th key={x.name} className="border-b border-line px-3 py-1.5 text-right font-semibold">{x.name}</th>)}</tr>
            </thead>
            <tbody>
              {d.labels.map((l, i) => (
                <tr key={i} className="border-b border-line/60"><td className="px-3 py-1">{l}</td>{d.series.map((x) => <td key={x.name} className="px-3 py-1 text-right tabular-nums">{fmtValue(x.values[i])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

async function toPng(svg: string, w: number, h: number): Promise<Blob> {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await img.decode();
  const scale = 2;
  const cv = document.createElement('canvas');
  cv.width = w * scale;
  cv.height = h * scale;
  const g = cv.getContext('2d')!;
  g.scale(scale, scale);
  g.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(img.src);
  return new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('The picture could not be made.'))), 'image/png'));
}

export default function CsvCharts() {
  return (
    <CsvTool<S>
      dropTitle="Drop a CSV to chart it"
      noFormat
      wide
      initial={guess}
      action={({ s }) => `Save ${s.out.toUpperCase()}`}
      run={async ({ src, table, s }) => {
        const d = chartData(table, s);
        const title = s.titleSet ? s.title : autoTitle(d, s.agg);
        const { svg, height } = drawChart(d, { width: 960, dark: s.look === 'night', transparent: s.transparent, title });
        const name = `${baseName(src.file.name)} chart.${s.out}`;
        return { name, blob: s.out === 'svg' ? new Blob([svg], { type: 'image/svg+xml' }) : await toPng(svg, 960, height) };
      }}
      main={(ctx) => <Chart ctx={ctx} />}
      panel={({ s, set, table }) => {
        const xType = xTypeOf(table, s.x);
        const max = MAX_SERIES[s.kind];
        return (
          <>
            <Segmented label="Chart" name="kind" columns={4} value={s.kind} onChange={(kind) => set({ kind, ys: s.ys.slice(0, MAX_SERIES[kind]), agg: kind === 'pie' && s.agg !== 'count' ? 'sum' : s.agg })} options={[{ value: 'bar', label: 'Bar' }, { value: 'line', label: 'Line' }, { value: 'pie', label: 'Pie' }, { value: 'scatter', label: 'Scatter' }]} />
            <ColumnSelect label={s.kind === 'scatter' ? 'Across (x)' : s.kind === 'pie' ? 'Slices' : s.kind === 'line' ? 'Along the bottom' : 'Groups'} headers={table.headers} value={s.x} onChange={(x) => set({ x, ys: s.ys.filter((c) => c !== x) })} />
            {s.kind !== 'scatter' && (
              <Segmented label="Value" name="agg" columns={s.kind === 'pie' ? 2 : 3} value={s.agg} onChange={(agg) => set({ agg })} options={s.kind === 'pie' ? [{ value: 'sum', label: 'Total' }, { value: 'count', label: 'Count rows' }] : [{ value: 'sum', label: 'Total' }, { value: 'avg', label: 'Average' }, { value: 'count', label: 'Count' }, { value: 'min', label: 'Lowest' }, { value: 'max', label: 'Highest' }]} />
            )}
            {(s.kind === 'scatter' || s.agg !== 'count') && (
              <ColumnChips label={s.kind === 'scatter' ? `Up (y)${max > 1 ? `, up to ${max}` : ''}` : max > 1 ? `Numbers, up to ${max}` : 'Numbers'} headers={table.headers} value={s.ys} onChange={(ys) => set({ ys: max === 1 ? ys.slice(-1) : ys.slice(0, max) })} disabled={(c) => c === s.x} />
            )}
            {(s.kind === 'bar' || s.kind === 'pie') && <Segmented label="Order" name="order" value={s.order} onChange={(order) => set({ order })} options={[{ value: 'value', label: 'Largest first' }, { value: 'label', label: xType === 'text' ? 'A → Z' : 'Lowest first' }, { value: 'file', label: 'As in file' }]} />}
            <TextField label="Title" value={s.titleSet ? s.title : ''} placeholder="Automatic" onChange={(title) => set({ title, titleSet: title !== '' })} />
            <Segmented label="Save as" name="out" value={s.out} onChange={(out) => set({ out })} options={[{ value: 'png', label: 'PNG' }, { value: 'svg', label: 'SVG' }]} />
            <Segmented label="Colours" name="look" value={s.look} onChange={(look) => set({ look })} options={[{ value: 'day', label: 'Day' }, { value: 'night', label: 'Night' }]} />
            <Check label="Clear background" checked={s.transparent} onChange={(transparent) => set({ transparent })} />
          </>
        );
      }}
    />
  );
}
