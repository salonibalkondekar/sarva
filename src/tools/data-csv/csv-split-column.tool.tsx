import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField, TextField } from '../../ui/fields.tsx';
import CsvTool from '../../ui/data/CsvTool.tsx';
import { ColumnSelect } from '../../ui/data/columns.tsx';
import { splitColumn, type SplitOpts } from '../../lib/data/ops.ts';

export default function CsvSplitColumn() {
  return (
    <CsvTool<SplitOpts>
      dropTitle="Drop a CSV to split a column"
      suffix="split"
      initial={(t) => {
        // Start on the first column that looks splittable: spaces or commas first, then @, - or /.
        const sample = (i: number) => t.rows.slice(0, 50).map((r) => (r[i] ?? '').trim());
        const find = (re: RegExp) => t.headers.findIndex((_, i) => sample(i).some((x) => re.test(x)));
        let c = find(/[ ,;|]/);
        let custom = '-';
        if (c < 0) {
          c = Math.max(0, find(/[@\-/]/));
          custom = ['@', '-', '/'].find((ch) => sample(c).some((x) => x.includes(ch))) ?? '-';
        }
        const v = sample(c);
        const by = v.some((x) => x.includes(';')) ? 'semicolon' : v.some((x) => x.includes(',')) ? 'comma' : v.some((x) => x.includes('|')) ? 'pipe' : v.some((x) => x.includes(' ')) ? 'space' : 'custom';
        return { col: c, by, custom, width: 3, max: 0, keep: false, trim: true };
      }}
      transform={({ table, s }) => {
        const t = splitColumn(table, s);
        const n = t.headers.length - table.headers.length + (s.keep ? 0 : 1);
        const first = s.col + (s.keep ? 1 : 0);
        return { table: t, note: n > 1 ? `“${table.headers[s.col]}” split into ${n} columns.` : `Nothing to split: no value in “${table.headers[s.col]}” has that separator.`, cellClass: (_r, c) => (c >= first && c < first + n ? 'bg-accent-soft' : undefined) };
      }}
      panel={({ s, set, table }) => (
        <>
          <ColumnSelect label="Column to split" headers={table.headers} value={s.col} onChange={(col) => set({ col })} />
          <Segmented label="Split at" name="by" columns={3} value={s.by} onChange={(by) => set({ by })} options={[{ value: 'comma', label: 'Comma' }, { value: 'space', label: 'Space' }, { value: 'semicolon', label: 'Semicolon' }, { value: 'pipe', label: 'Pipe' }, { value: 'custom', label: 'Other' }, { value: 'width', label: 'Every N' }]} />
          {s.by === 'custom' && <TextField label="Split at this text" value={s.custom} onChange={(custom) => set({ custom })} />}
          {s.by === 'width' && <NumberField label="Characters per part" min={1} value={s.width} onChange={(width) => set({ width: Math.max(1, width) })} />}
          <NumberField label="At most" unit="parts" min={0} value={s.max} onChange={(max) => set({ max: Math.max(0, Math.round(max)) })} hint={s.max ? 'The rest stays together in the last part' : '0 means as many as needed'} />
          <Check label="Keep the original column" checked={s.keep} onChange={(keep) => set({ keep })} />
          <Check label="Trim spaces around parts" checked={s.trim} onChange={(trim) => set({ trim })} />
        </>
      )}
    />
  );
}
