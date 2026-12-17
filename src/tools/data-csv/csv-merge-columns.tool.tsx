import Segmented from '../../ui/Segmented.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import CsvTool from '../../ui/data/CsvTool.tsx';
import { ColumnChips } from '../../ui/data/columns.tsx';
import { mergeColumns, type MergeOpts } from '../../lib/data/ops.ts';

type Sep = ' ' | ', ' | '-' | '' | 'custom';
interface S extends Omit<MergeOpts, 'sep'> {
  sepKind: Sep;
  custom: string;
}

export default function CsvMergeColumns() {
  return (
    <CsvTool<S>
      dropTitle="Drop a CSV to merge columns"
      suffix="merged"
      initial={(t) => ({ cols: t.headers.length > 1 ? [0, 1] : [0], sepKind: ' ', custom: ' / ', name: t.headers.length > 1 ? `${t.headers[0]} ${t.headers[1]}` : 'Merged', keep: false, skipEmpty: true })}
      transform={({ table, s }) => {
        const sep = s.sepKind === 'custom' ? s.custom : s.sepKind;
        const t = mergeColumns(table, { ...s, sep });
        const at = t.headers.indexOf(s.name);
        return { table: t, note: s.cols.length < 2 ? 'Pick two or more columns.' : `${s.cols.length} columns joined into “${s.name}”.`, cellClass: (_r, c) => (c === at ? 'bg-accent-soft' : undefined), empty: s.cols.length < 2 };
      }}
      panel={({ s, set, table }) => (
        <>
          <ColumnChips label="Columns, in order" headers={table.headers} value={s.cols} onChange={(cols) => set({ cols, name: cols.length > 1 ? cols.map((c) => table.headers[c]).join(' ') : s.name })} hint="Click them in the order they should be joined." />
          <Segmented label="Join with" name="sep" columns={3} value={s.sepKind} onChange={(sepKind) => set({ sepKind })} options={[{ value: ' ', label: 'Space' }, { value: ', ', label: 'Comma' }, { value: '-', label: 'Dash' }, { value: '', label: 'None' }, { value: 'custom', label: 'Other' }]} />
          {s.sepKind === 'custom' && <TextField label="Join with this text" value={s.custom} onChange={(custom) => set({ custom })} />}
          <TextField label="New column name" value={s.name} onChange={(name) => set({ name })} />
          <Check label="Keep the original columns" checked={s.keep} onChange={(keep) => set({ keep })} />
          <Check label="Skip empty values" hint="No double spaces when a part is blank" checked={s.skipEmpty} onChange={(skipEmpty) => set({ skipEmpty })} />
        </>
      )}
    />
  );
}
