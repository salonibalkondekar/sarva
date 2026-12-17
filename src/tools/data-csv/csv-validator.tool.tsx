import { useMemo, useState } from 'react';
import { Check } from '../../ui/fields.tsx';
import CsvTool, { TableGrid, type CsvCtx } from '../../ui/data/CsvTool.tsx';
import { colLetter } from '../../ui/data/DataGrid.tsx';
import { validate, type ColumnRule, type Issue } from '../../lib/data/ops.ts';
import { toCsv } from '../../lib/data/csv.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  rules: ColumnRule[];
}
const TYPES: { value: ColumnRule['type']; label: string }[] = [
  { value: 'any', label: 'Anything' },
  { value: 'number', label: 'Number' },
  { value: 'integer', label: 'Whole number' },
  { value: 'date', label: 'Date' },
  { value: 'email', label: 'Email' },
  { value: 'url', label: 'Web address' },
];

const issuesOf = (ctx: CsvCtx<S>): Issue[] => {
  const widths = ctx.header ? ctx.src.widths.slice(1) : ctx.src.widths;
  const quote = ctx.src.problems.map((p) => ({ severity: 'error' as const, row: p.row - (ctx.header ? 2 : 1), text: `${p.text} (line ${p.row})` }));
  return [...quote, ...validate(ctx.table, widths, ctx.header, ctx.s.rules)];
};

function Report({ ctx }: { ctx: CsvCtx<S> }) {
  const issues = useMemo(() => issuesOf(ctx), [ctx.table, ctx.s, ctx.header]); // eslint-disable-line react-hooks/exhaustive-deps
  const [at, setAt] = useState<number | null>(null);
  const bad = useMemo(() => new Set(issues.filter((i) => i.row !== undefined).map((i) => (i.col !== undefined ? `${i.row}:${i.col}` : `${i.row}`))), [issues]);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const line = (r: number) => r + (ctx.header ? 2 : 1);
  return (
    <>
      <p className={`m-0 rounded-lg px-3 py-2 text-sm font-medium ${errors ? 'bg-danger-soft text-danger' : issues.length ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent-strong'}`} role="status" data-verdict>
        {errors ? `${errors.toLocaleString()} problem${errors === 1 ? '' : 's'} found` : issues.length ? 'Valid CSV, with some things worth a look' : `Valid CSV · ${ctx.table.rows.length.toLocaleString()} rows × ${ctx.table.headers.length} columns, every row the same width`}
        {errors > 0 && issues.length > errors ? `, plus ${issues.length - errors} thing${issues.length - errors === 1 ? '' : 's'} worth a look` : ''}
      </p>
      {issues.length > 0 && (
        <ol className="card m-0 max-h-56 list-none overflow-auto p-1" aria-label="Problems">
          {issues.slice(0, 1000).map((i, k) => (
            <li key={k}>
              <button type="button" data-issue={i.severity} className={`flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left text-[13px] hover:bg-surface2 ${at === k ? 'bg-surface2' : ''}`} onClick={() => setAt(k)}>
                <span className={`h-2 w-2 flex-none rounded-full ${i.severity === 'error' ? 'bg-danger' : 'bg-warn'}`} aria-label={i.severity === 'error' ? 'Problem' : 'Worth a look'} />
                <span className="w-24 flex-none text-xs tabular-nums text-muted">{i.row !== undefined ? `Line ${line(i.row)}` : ''}{i.col !== undefined ? `${i.row !== undefined ? ', ' : ''}${ctx.table.headers[i.col] ?? colLetter(i.col)}` : ''}</span>
                <span className="min-w-0">{i.text}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <TableGrid t={ctx.table} height="42vh" gridKey={`v-${ctx.header}`} scrollTo={at !== null && issues[at]?.row !== undefined ? { r: issues[at].row!, c: issues[at].col, n: at } : null} cellClass={(r, c) => (bad.has(`${r}:${c}`) || bad.has(`${r}`) ? 'bg-danger-soft' : undefined)} rowLabel={(r) => line(r)} />
    </>
  );
}
export default function CsvValidator() {
  return (
    <CsvTool<S>
      dropTitle="Drop a CSV to check it"
      noFormat
      initial={(t) => ({ rules: t.headers.map(() => ({ required: false, unique: false, type: 'any' })) })}
      action={() => 'Save report'}
      run={async (ctx) => {
        const line = (r?: number) => (r === undefined ? '' : String(r + (ctx.header ? 2 : 1)));
        const rows = [['Kind', 'Line', 'Column', 'Problem'], ...issuesOf(ctx).map((i) => [i.severity === 'error' ? 'Problem' : 'Worth a look', line(i.row), i.col !== undefined ? ctx.table.headers[i.col] : '', i.text])];
        return { name: `${baseName(ctx.src.file.name)} check.csv`, blob: new Blob([toCsv(rows)], { type: 'text/csv' }) };
      }}
      main={(ctx) => <Report ctx={ctx} />}
      panel={({ s, set, table }) => (
        <details className="group" open={table.headers.length <= 8}>
          <summary className="cursor-pointer text-[13px] font-medium text-ink2">Column rules <span className="font-normal text-muted">(optional)</span></summary>
          <div className="mt-2 flex flex-col gap-2.5">
            {table.headers.map((h, c) => (
              <div key={c} className="flex flex-col gap-1.5 border-b border-line pb-2.5 last:border-0" data-rules={h}>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold" title={h}>{h}</span>
                  <select aria-label={`${h} must be`} className="field h-8 w-[130px] flex-none py-0 text-xs" value={s.rules[c]?.type ?? 'any'} onChange={(e) => set({ rules: s.rules.map((x, j) => (j === c ? { ...x, type: e.target.value as ColumnRule['type'] } : x)) })}>
                    {TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="flex gap-3">
                  <Check label="Required" checked={!!s.rules[c]?.required} onChange={(required) => set({ rules: s.rules.map((x, j) => (j === c ? { ...x, required } : x)) })} />
                  <Check label="Unique" checked={!!s.rules[c]?.unique} onChange={(unique) => set({ rules: s.rules.map((x, j) => (j === c ? { ...x, unique } : x)) })} />
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    />
  );
}
