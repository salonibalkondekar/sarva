import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import CsvTool from '../../ui/data/CsvTool.tsx';
import { ColumnChips } from '../../ui/data/columns.tsx';
import { findDuplicates } from '../../lib/data/ops.ts';

interface S {
  cols: number[];
  ignoreCase: boolean;
  ignoreSpace: boolean;
  view: 'all' | 'dupes' | 'clean';
  keep: 'first' | 'last';
}

export default function CsvDuplicates() {
  return (
    <CsvTool<S>
      dropTitle="Drop a CSV to find repeated rows"
      initial={{ cols: [], ignoreCase: true, ignoreSpace: true, view: 'all', keep: 'first' }}
      suffix="no repeats"
      action={({ s }, r) => (r?.empty ? 'No repeats' : s.view === 'dupes' ? 'Save repeats' : s.view === 'clean' ? 'Save without repeats' : 'Save without repeats')}
      transform={({ table, s, header }) => {
        const groups = findDuplicates(table, s);
        const groupOf = new Map<number, number>();
        groups.forEach((g, gi) => g.forEach((i) => groupOf.set(i, gi)));
        const extra = new Set(groups.flatMap((g) => (s.keep === 'first' ? g.slice(1) : g.slice(0, -1))));
        const n = extra.size;
        const line = (i: number) => i + (header ? 2 : 1);
        if (s.view === 'dupes') {
          const idx = groups.flat().sort((a, b) => (groupOf.get(a)! - groupOf.get(b)!) || a - b);
          return {
            table: { headers: table.headers, rows: idx.map((i) => table.rows[i]) },
            rowLabel: (r) => line(idx[r]),
            cellClass: (r) => (groupOf.get(idx[r])! % 2 ? 'bg-warn-soft' : 'bg-accent-soft'),
            note: groups.length ? `${groups.length.toLocaleString()} group${groups.length === 1 ? '' : 's'} of repeated rows, ${n.toLocaleString()} extra cop${n === 1 ? 'y' : 'ies'}.` : 'No repeated rows.',
            empty: !groups.length,
          };
        }
        const keepIdx = table.rows.map((_, i) => i).filter((i) => !extra.has(i));
        if (s.view === 'clean') return { table: { headers: table.headers, rows: keepIdx.map((i) => table.rows[i]) }, rowLabel: (r) => line(keepIdx[r]), note: n ? `${n.toLocaleString()} repeated row${n === 1 ? '' : 's'} removed.` : 'No repeated rows.', empty: !n };
        return {
          table: { headers: table.headers, rows: keepIdx.map((i) => table.rows[i]) },
          rowLabel: (r) => line(keepIdx[r]),
          cellClass: (r) => (groupOf.has(keepIdx[r]) ? 'bg-warn-soft' : undefined),
          note: n ? `${groups.length.toLocaleString()} row${groups.length === 1 ? ' appears' : 's appear'} more than once (marked); ${n.toLocaleString()} extra cop${n === 1 ? 'y is' : 'ies are'} left out.` : 'No repeated rows.',
          empty: !n,
        };
      }}
      panel={({ s, set, table }) => (
        <>
          <ColumnChips label="Compare on" headers={table.headers} value={s.cols} onChange={(cols) => set({ cols })} hint={s.cols.length ? 'Rows count as repeats when these columns match.' : 'All columns. Pick some to compare on those only.'} />
          <Check label="Ignore upper and lower case" checked={s.ignoreCase} onChange={(ignoreCase) => set({ ignoreCase })} />
          <Check label="Ignore extra spaces" checked={s.ignoreSpace} onChange={(ignoreSpace) => set({ ignoreSpace })} />
          <Segmented label="Show" name="view" value={s.view} onChange={(view) => set({ view })} options={[{ value: 'all', label: 'Marked' }, { value: 'dupes', label: 'Repeats' }, { value: 'clean', label: 'Cleaned' }]} />
          <Segmented label="Keep" name="keep" value={s.keep} onChange={(keep) => set({ keep })} options={[{ value: 'first', label: 'First copy' }, { value: 'last', label: 'Last copy' }]} />
        </>
      )}
    />
  );
}
