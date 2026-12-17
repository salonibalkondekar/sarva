import Segmented from '../../ui/Segmented.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import CsvTool, { TableGrid, type CsvCtx, type Result, type Table } from '../../ui/data/CsvTool.tsx';
import { isMissing } from '../../lib/data/ops.ts';
import { asNumber } from '../../lib/data/types.ts';

interface S {
  markers: boolean;
  show: 'all' | 'gaps';
  fill: 'none' | 'value' | 'down' | 'mean' | 'median' | 'drop';
  value: string;
}

function Bars({ ctx }: { ctx: CsvCtx<S> }) {
  const { table, s } = ctx;
  const n = table.rows.length || 1;
  const cols = table.headers.map((h, c) => ({ h, miss: table.rows.reduce((k, r) => k + (isMissing(r[c], s.markers) ? 1 : 0), 0) }));
  return (
    <ul className="card m-0 grid list-none gap-x-4 gap-y-1.5 p-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }} aria-label="Missing values per column">
      {cols.map((x) => (
        <li key={x.h} className="flex items-center gap-2 text-xs" data-col={x.h}>
          <span className="w-24 flex-none truncate font-medium" title={x.h}>{x.h}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface2"><span className={`block h-full rounded-full ${x.miss ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${x.miss ? Math.max(3, (x.miss / n) * 100) : 100}%`, opacity: x.miss ? 1 : 0.35 }} /></span>
          <span className="w-16 flex-none text-right tabular-nums text-muted" data-miss={x.miss}>{x.miss ? `${x.miss.toLocaleString()} · ${Math.round((x.miss / n) * 100)}%` : 'none'}</span>
        </li>
      ))}
    </ul>
  );
}

function filled(t: Table, s: S): { table: Table; touched: Set<string>; dropped: number } {
  const touched = new Set<string>();
  if (s.fill === 'none') return { table: t, touched, dropped: 0 };
  if (s.fill === 'drop') {
    const rows = t.rows.filter((r) => !t.headers.some((_, c) => isMissing(r[c], s.markers)));
    return { table: { headers: t.headers, rows }, touched, dropped: t.rows.length - rows.length };
  }
  const stat = t.headers.map((_, c) => {
    const nums = t.rows.map((r) => asNumber(r[c] ?? '')).filter((x): x is number => x !== null).sort((a, b) => a - b);
    if (!nums.length) return null;
    if (s.fill === 'mean') return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 1e6) / 1e6;
    return nums.length % 2 ? nums[(nums.length - 1) / 2] : (nums[nums.length / 2 - 1] + nums[nums.length / 2]) / 2;
  });
  const last: string[] = [];
  const rows = t.rows.map((r, ri) =>
    t.headers.map((_, c) => {
      const v = r[c] ?? '';
      if (!isMissing(v, s.markers)) {
        last[c] = v;
        return v;
      }
      const nv = s.fill === 'value' ? s.value : s.fill === 'down' ? last[c] ?? '' : stat[c] !== null ? String(stat[c]) : v;
      if (nv !== v) touched.add(`${ri}:${c}`);
      return nv;
    }),
  );
  return { table: { headers: t.headers, rows }, touched, dropped: 0 };
}

export default function CsvMissing() {
  return (
    <CsvTool<S>
      dropTitle="Drop a CSV to find missing values"
      suffix="filled"
      initial={{ markers: true, show: 'all', fill: 'none', value: '0' }}
      transform={({ table, s, header }) => {
        const f = filled(table, s);
        const gaps = (r: string[]) => table.headers.some((_, c) => isMissing(r[c], s.markers));
        const miss = table.rows.reduce((k, r) => k + table.headers.filter((_, c) => isMissing(r[c], s.markers)).length, 0);
        const rowsWith = table.rows.filter(gaps).length;
        const idx = f.table.rows.map((_, i) => i).filter((i) => s.show === 'all' || s.fill === 'drop' || gaps(table.rows[i]));
        const t = { headers: f.table.headers, rows: idx.map((i) => f.table.rows[i]) };
        return {
          table: t,
          rowLabel: s.fill === 'drop' ? undefined : (r) => idx[r] + (header ? 2 : 1),
          cellClass: (r, c) => (s.fill !== 'drop' && f.touched.has(`${idx[r]}:${c}`) ? 'bg-accent-soft' : isMissing(t.rows[r]?.[c], s.markers) ? 'bg-warn-soft' : undefined),
          note: `${miss.toLocaleString()} missing value${miss === 1 ? '' : 's'} in ${rowsWith.toLocaleString()} of ${table.rows.length.toLocaleString()} rows.${f.touched.size ? ` ${f.touched.size.toLocaleString()} filled in.` : ''}${f.dropped ? ` ${f.dropped.toLocaleString()} rows removed.` : ''}`,
        };
      }}
      main={(ctx, r) => (
        <>
          <Bars ctx={ctx} />
          {r && <TableGridLazy ctx={ctx} r={r} />}
        </>
      )}
      panel={({ s, set }) => (
        <>
          <Check label="Count N/A, null, - as missing" checked={s.markers} onChange={(markers) => set({ markers })} />
          <Segmented label="Show" name="show" value={s.show} onChange={(show) => set({ show })} options={[{ value: 'all', label: 'All rows' }, { value: 'gaps', label: 'Rows with gaps' }]} />
          <Segmented label="Fill gaps with" name="fill" columns={3} value={s.fill} onChange={(fill) => set({ fill })} options={[{ value: 'none', label: 'Nothing' }, { value: 'value', label: 'A value' }, { value: 'down', label: 'Value above' }, { value: 'mean', label: 'Average' }, { value: 'median', label: 'Median' }, { value: 'drop', label: 'Drop row' }]} />
          {s.fill === 'value' && <TextField label="Value" value={s.value} onChange={(value) => set({ value })} />}
          {(s.fill === 'mean' || s.fill === 'median') && <p className="m-0 text-xs text-muted">Only number columns are filled.</p>}
        </>
      )}
    />
  );
}

function TableGridLazy({ ctx, r }: { ctx: CsvCtx<S>; r: Result }) {
  return (
    <>
      <TableGrid t={r.table} cellClass={r.cellClass} rowLabel={r.rowLabel} height="48vh" gridKey={JSON.stringify(ctx.s) + ctx.header} />
      {r.note && <p className="m-0 text-[13px] text-ink2" data-note>{r.note}</p>}
    </>
  );
}
