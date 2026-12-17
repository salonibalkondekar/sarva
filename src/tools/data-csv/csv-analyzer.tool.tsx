import { useMemo } from 'react';
import CsvTool, { type CsvCtx } from '../../ui/data/CsvTool.tsx';
import TypeBadge from '../../ui/data/TypeBadge.tsx';
import { findDuplicates, profile, type ColumnProfile } from '../../lib/data/ops.ts';
import { toCsv } from '../../lib/data/csv.ts';
import { baseName } from '../../lib/format.ts';

const fmt = (n?: number) => (n === undefined ? '' : Math.abs(n) >= 1e6 || (Math.abs(n) < 0.01 && n !== 0) ? n.toPrecision(4) : n.toLocaleString(undefined, { maximumFractionDigits: 2 }));
const TYPE: Record<string, string> = { empty: 'Empty', integer: 'Whole numbers', number: 'Numbers', date: 'Dates', boolean: 'Yes / no', text: 'Text' };

export function reportRows(ps: ColumnProfile[]): string[][] {
  return [['Column', 'Kind', 'Filled', 'Missing', 'Unique', 'Min', 'Max', 'Average', 'Median', 'Sum', 'Std dev', 'Most common'], ...ps.map((p) => [p.name, TYPE[p.type], String(p.filled), String(p.missing), String(p.unique), p.min !== undefined ? String(p.min) : p.first ?? '', p.max !== undefined ? String(p.max) : p.last ?? '', p.mean !== undefined ? String(+p.mean.toFixed(6)) : '', p.median !== undefined ? String(p.median) : '', p.sum !== undefined ? String(+p.sum.toFixed(6)) : '', p.sd !== undefined ? String(+p.sd.toFixed(6)) : '', p.top.map(([v, n]) => `${v} (${n})`).join('; ')])];
}

function Report({ ctx }: { ctx: CsvCtx<Record<string, never>> }) {
  const ps = useMemo(() => profile(ctx.table), [ctx.table]);
  const dupes = useMemo(() => findDuplicates(ctx.table, { cols: [], ignoreCase: false, ignoreSpace: false }).reduce((n, g) => n + g.length - 1, 0), [ctx.table]);
  const cells = ctx.table.rows.length * ctx.table.headers.length;
  const missing = ps.reduce((n, p) => n + p.missing, 0);
  const stat = (label: string, value: string, warn = false) => (
    <div className="card flex flex-col gap-0.5 px-3 py-2" data-stat={label}>
      <span className="text-xs text-muted">{label}</span>
      <span className={`h-display text-xl font-semibold tabular-nums ${warn ? 'text-warn' : ''}`}>{value}</span>
    </div>
  );
  return (
    <>
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
        {stat('Rows', ctx.table.rows.length.toLocaleString())}
        {stat('Columns', String(ctx.table.headers.length))}
        {stat('Missing cells', cells ? `${missing.toLocaleString()} · ${((missing / cells) * 100).toFixed(1)}%` : '0', missing > 0)}
        {stat('Repeated rows', dupes.toLocaleString(), dupes > 0)}
      </div>
      <div className="card overflow-auto">
        <table className="w-full border-collapse text-[13px]" aria-label="Columns">
          <thead className="sticky top-0 bg-bg text-left text-xs text-muted">
            <tr>{['Column', 'Filled', 'Unique', 'Range', 'Average, median', 'Most common'].map((h) => <th key={h} className="border-b border-line px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {ps.map((p) => (
              <tr key={p.name} className="border-b border-line/60 align-top" data-profile={p.name}>
                <td className="px-3 py-2"><span className="flex items-center gap-1.5 font-medium">{p.name}<TypeBadge type={p.type} /></span></td>
                <td className="px-3 py-2 tabular-nums">
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-14 overflow-hidden rounded-full bg-surface2"><span className={`block h-full ${p.missing ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${(p.filled / Math.max(1, p.filled + p.missing)) * 100}%` }} /></span>
                    {Math.round((p.filled / Math.max(1, p.filled + p.missing)) * 100)}%
                  </span>
                </td>
                <td className="px-3 py-2 tabular-nums">{p.unique.toLocaleString()}</td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{p.min !== undefined ? `${fmt(p.min)} – ${fmt(p.max)}` : p.first ? `${p.first} – ${p.last}` : p.filled ? `${p.minLen}–${p.maxLen} characters` : ''}</td>
                <td className="px-3 py-2 tabular-nums">{p.mean !== undefined ? `${fmt(p.mean)} · ${fmt(p.median)}` : ''}</td>
                <td className="max-w-[260px] px-3 py-2 text-xs text-ink2">{p.top.slice(0, 3).map(([v, n]) => <span key={v} className="mr-2 inline-block max-w-full truncate align-bottom" title={v}>{v} <span className="text-muted">×{n}</span></span>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function CsvAnalyzer() {
  return (
    <CsvTool<Record<string, never>>
      dropTitle="Drop a CSV to see what's in it"
      noFormat
      initial={{}}
      action={() => 'Save report'}
      run={async ({ src, table }) => ({ name: `${baseName(src.file.name)} report.csv`, blob: new Blob([toCsv(reportRows(profile(table)))], { type: 'text/csv' }) })}
      main={(ctx) => <Report ctx={ctx} />}
    />
  );
}
