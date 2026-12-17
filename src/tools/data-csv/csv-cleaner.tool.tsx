import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import CsvTool from '../../ui/data/CsvTool.tsx';
import { clean, type CleanOpts } from '../../lib/data/ops.ts';

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export default function CsvCleaner() {
  return (
    <CsvTool<CleanOpts>
      dropTitle="Drop a CSV to clean up"
      suffix="clean"
      initial={{ trim: true, spaces: true, emptyRows: true, emptyCols: true, dupes: false, markers: false, invisible: true, numbers: false, dates: 'off', headers: 'keep' }}
      transform={({ table, s }) => {
        const { table: t, report: r } = clean(table, s);
        const parts = [
          r.trimmed && `trimmed ${plural(r.trimmed, 'cell')}`,
          r.spaces && `fixed spacing in ${plural(r.spaces, 'cell')}`,
          r.invisible && `removed hidden characters from ${plural(r.invisible, 'cell')}`,
          r.markers && `emptied ${plural(r.markers, '"N/A"-style value')}`,
          r.numbers && `tidied ${plural(r.numbers, 'number')}`,
          r.dates && `wrote ${plural(r.dates, 'date')} as YYYY-MM-DD`,
          r.emptyRows && `removed ${plural(r.emptyRows, 'empty row')}`,
          r.emptyCols && `removed ${plural(r.emptyCols, 'empty column')}`,
          r.dupes && `removed ${plural(r.dupes, 'repeated row')}`,
          r.headers && `renamed ${plural(r.headers, 'heading')}`,
        ].filter(Boolean);
        const note = parts.length ? `${parts.join(', ')}.`.replace(/^./, (c) => c.toUpperCase()) : 'Nothing to clean with these options.';
        return { table: t, note, cellClass: (row, col) => (r.changed.has(`${row}:${col}`) ? 'bg-accent-soft' : undefined) };
      }}
      panel={({ s, set }) => (
        <>
          <Check label="Trim spaces at the ends" checked={s.trim} onChange={(trim) => set({ trim })} />
          <Check label="Single spaces inside" hint="Tabs and runs of spaces become one space" checked={s.spaces} onChange={(spaces) => set({ spaces })} />
          <Check label="Remove hidden characters" hint="Zero-width spaces, stray control codes" checked={s.invisible} onChange={(invisible) => set({ invisible })} />
          <Check label="Remove empty rows" checked={s.emptyRows} onChange={(emptyRows) => set({ emptyRows })} />
          <Check label="Remove empty columns" checked={s.emptyCols} onChange={(emptyCols) => set({ emptyCols })} />
          <Check label="Remove repeated rows" checked={s.dupes} onChange={(dupes) => set({ dupes })} />
          <Check label="Empty out N/A, null, -" hint="Common ways of writing “no value”" checked={s.markers} onChange={(markers) => set({ markers })} />
          <Check label="Plain numbers" hint="1,234.50 becomes 1234.5" checked={s.numbers} onChange={(numbers) => set({ numbers })} />
          <Segmented label="Dates to YYYY-MM-DD" name="dates" columns={4} value={s.dates} onChange={(dates) => set({ dates })} options={[{ value: 'off', label: 'Off' }, { value: 'dmy', label: 'D/M/Y' }, { value: 'mdy', label: 'M/D/Y' }, { value: 'text', label: 'ISO' }]} />
          <Segmented label="Headings" name="headers" columns={4} value={s.headers} onChange={(headers) => set({ headers })} options={[{ value: 'keep', label: 'Keep' }, { value: 'title', label: 'Title' }, { value: 'snake', label: 'snake' }, { value: 'lower', label: 'lower' }]} />
        </>
      )}
    />
  );
}
