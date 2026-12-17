// Small charts for the file tools. Each is a real table with bars drawn in
// it, so the numbers are always readable without the picture.

export type Base = 1000 | 1024;

export function fmtSize(n: number, base: Base = 1024): string {
  if (n < base) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / base;
  let i = 0;
  while (v >= base && i < units.length - 1) {
    v /= base;
    i += 1;
  }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}

export interface Bar {
  label: string;
  value: number;
  count: number;
}

/** Rows of horizontal bars, biggest first: label, bar, size, share, count. */
export function BarList({ rows, format, label, max = 12 }: { rows: Bar[]; format: (n: number) => string; label: string; max?: number }) {
  const total = rows.reduce((n, r) => n + r.value, 0) || 1;
  const top = rows[0]?.value || 1;
  const shown = rows.length > max ? [...rows.slice(0, max - 1), rows.slice(max - 1).reduce((o, r) => ({ label: 'Everything else', value: o.value + r.value, count: o.count + r.count }), { label: 'Everything else', value: 0, count: 0 })] : rows;
  return (
    <table className="w-full border-collapse text-[13px]" aria-label={label} data-bars={label}>
      <tbody>
        {shown.map((r) => (
          <tr key={r.label} className="group" title={`${r.label}: ${format(r.value)} in ${r.count.toLocaleString()} ${r.count === 1 ? 'file' : 'files'}`} data-bar={r.label}>
            <td className="w-0 whitespace-nowrap py-1 pr-3 font-medium text-ink">{r.label}</td>
            <td className="w-full py-1">
              <div className="h-3 w-full rounded-[4px] bg-surface2">
                <div className="h-3 rounded-[4px] bg-accent-strong/80 transition-colors group-hover:bg-accent-strong" style={{ width: `${Math.max(0.6, (r.value / top) * 100)}%` }} />
              </div>
            </td>
            <td className="w-0 whitespace-nowrap py-1 pl-3 text-right tabular-nums text-ink">{format(r.value)}</td>
            <td className="w-0 whitespace-nowrap py-1 pl-2 text-right text-xs tabular-nums text-muted">{((r.value / total) * 100).toFixed(r.value / total < 0.1 ? 1 : 0)}%</td>
            <td className="w-0 whitespace-nowrap py-1 pl-2 text-right text-xs tabular-nums text-muted">{r.count.toLocaleString()} {r.count === 1 ? 'file' : 'files'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Vertical bars counting files in size bands. */
export function SizeBands({ sizes, base }: { sizes: number[]; base: Base }) {
  const k = base;
  const edges = [k, 10 * k, 100 * k, k * k, 10 * k * k, 100 * k * k, k * k * k];
  const names = ['Under 1 KB', '1–10 KB', '10–100 KB', '0.1–1 MB', '1–10 MB', '10–100 MB', '0.1–1 GB', 'Over 1 GB'];
  const counts = new Array(names.length).fill(0);
  for (const s of sizes) {
    let i = edges.findIndex((e) => s < e);
    if (i < 0) i = names.length - 1;
    counts[i] += 1;
  }
  let lo = counts.findIndex((c) => c > 0);
  let hi = counts.length - 1 - [...counts].reverse().findIndex((c) => c > 0);
  if (lo < 0) return null;
  lo = Math.max(0, Math.min(lo, hi - 3));
  hi = Math.min(names.length - 1, Math.max(hi, lo + 3));
  const top = Math.max(...counts);
  const cols = names.slice(lo, hi + 1).map((n, i) => ({ n, c: counts[lo + i] }));
  return (
    <table className="w-full table-fixed border-collapse" aria-label="Files by size" data-bands>
      <tbody>
        <tr>
          {cols.map(({ n, c }) => (
            <td key={n} className="h-28 px-1 align-bottom" title={`${n}: ${c.toLocaleString()} ${c === 1 ? 'file' : 'files'}`}>
              <div className="flex h-full flex-col items-center justify-end gap-1">
                <span className="text-xs tabular-nums text-ink2">{c ? c.toLocaleString() : ''}</span>
                <div className="w-full max-w-12 rounded-t-[4px] bg-accent-strong/80" style={{ height: c ? `${Math.max(3, (c / top) * 80)}%` : 0 }} />
              </div>
            </td>
          ))}
        </tr>
        <tr>
          {cols.map(({ n }) => (
            <th key={n} scope="col" className="border-t border-line px-1 pt-1.5 text-center text-[11px] font-medium leading-tight text-muted">{n}</th>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
