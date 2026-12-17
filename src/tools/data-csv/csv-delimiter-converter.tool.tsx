import type { ToolProps } from '../ToolHost.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, TextField } from '../../ui/fields.tsx';
import FileBatchTool from '../../ui/data/FileBatchTool.tsx';
import { decodeText, delimiterName, parseCsv, toCsv, type Delimiter } from '../../lib/data/csv.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  from: Delimiter | 'auto';
  to: ',' | ';' | '\t' | '|' | 'custom';
  custom: string;
  bom: boolean;
}
interface Data {
  text: string;
}

const PRESET: Record<string, Partial<S> & { title: string; action: string }> = {
  'tsv-to-csv': { from: '\t', to: ',', title: 'Drop TSV files to turn into CSV', action: 'Convert to CSV' },
  'csv-to-tsv': { from: 'auto', to: '\t', title: 'Drop CSV files to turn into TSV', action: 'Convert to TSV' },
};

export default function CsvDelimiterConverter({ slug }: ToolProps) {
  const p = PRESET[slug];
  return (
    <FileBatchTool<S, Data>
      dropTitle={p?.title ?? 'Drop CSV files to change the separator'}
      dropHint="Quotes, line breaks inside cells and accents are handled properly. Many files at once."
      accept=".csv,.tsv,.txt,.tab,.psv,text/csv,text/tab-separated-values,text/plain"
      initial={{ from: p?.from ?? 'auto', to: p?.to ?? ';', custom: '~', bom: false }}
      noun={['file', 'files']}
      zipName="Converted.zip"
      action={(s) => p?.action ?? `Convert to ${s.to === 'custom' ? `"${s.custom}"` : delimiterName(s.to)}`}
      read={async (file) => {
        const { text, encoding } = decodeText(new Uint8Array(await file.arrayBuffer()));
        const parsed = parseCsv(text, p?.from === '\t' ? '\t' : undefined);
        return { info: `${parsed.rows.length.toLocaleString()} rows · ${delimiterName(parsed.delimiter)} · ${encoding}`, data: { text } };
      }}
      convert={async (it, s) => {
        const parsed = parseCsv(it.probe.data.text, s.from === 'auto' ? undefined : s.from);
        const d = s.to === 'custom' ? s.custom || ',' : s.to;
        const ext = d === '\t' ? 'tsv' : 'csv';
        return { name: `${baseName(it.file.name)}.${ext}`, blob: new Blob([toCsv(parsed.rows, { delimiter: d, bom: s.bom })], { type: d === '\t' ? 'text/tab-separated-values' : 'text/csv;charset=utf-8' }), note: `${delimiterName(parsed.delimiter)} → ${delimiterName(d)}` };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="From" name="from" columns={5} value={s.from} onChange={(from) => set({ from })} options={[{ value: 'auto', label: 'Auto' }, { value: ',', label: ',' }, { value: ';', label: ';' }, { value: '\t', label: 'Tab' }, { value: '|', label: '|' }]} />
          <Segmented label="To" name="to" columns={5} value={s.to} onChange={(to) => set({ to })} options={[{ value: ',', label: ',' }, { value: ';', label: ';' }, { value: '\t', label: 'Tab' }, { value: '|', label: '|' }, { value: 'custom', label: 'Other' }]} />
          {s.to === 'custom' && <TextField label="Separator" value={s.custom} onChange={(custom) => set({ custom: custom.slice(0, 3) })} />}
          <Check label="Byte-order mark" hint="Helps Excel read accents correctly" checked={s.bom} onChange={(bom) => set({ bom })} />
        </>
      )}
    />
  );
}
