import TextTool from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { parseCsv, delimiterName } from '../../lib/data/csv.ts';
import { asNumber } from '../../lib/data/types.ts';
import { csvToJson, type CsvJsonOpts } from '../../lib/data/jsontools.ts';
import { IndentField, indentOf, type Indent } from './shared.tsx';
import { fromValue, printJson } from '../../lib/data/jsonparse.ts';

interface S extends CsvJsonOpts {
  indent: Indent;
}

export default function CsvToJson() {
  return (
    <TextTool<S>
      mono
      storageKey="sarva:csv"
      inputLabel="CSV"
      resultLabel="JSON"
      placeholder="Paste CSV here, or drop a .csv or .tsv file…"
      initial={{ shape: 'objects', header: true, numbers: true, booleans: true, empty: 'null', nest: false, indent: '2' }}
      output={(t, s) => {
        if (!t.trim()) return '';
        const p = parseCsv(t.replace(/^﻿/, ''));
        const data = csvToJson(p.rows, s, asNumber);
        const out = s.shape === 'lines' ? (data as unknown[]).map((r) => JSON.stringify(r)).join('\n') + '\n' : printJson(fromValue(data), { indent: indentOf(s.indent) }) + (s.indent === '0' ? '' : '\n');
        const rows = Array.isArray(data) ? data.length - (s.shape === 'arrays' && s.header ? 1 : 0) : p.rows.length - (s.header ? 1 : 0);
        return { text: out, info: `${rows.toLocaleString()} rows · ${delimiterName(p.delimiter)}${p.problems.length ? ` · ${p.problems[0].text}` : ''}` };
      }}
      saveName={(s) => (s.shape === 'lines' ? 'data.jsonl' : 'data.json')}
      saveType="application/json"
      panel={({ s, set }) => (
        <>
          <Segmented label="Each row as" name="shape" columns={2} value={s.shape} onChange={(shape) => set({ shape })} options={[{ value: 'objects', label: 'Object' }, { value: 'arrays', label: 'List' }, { value: 'columns', label: 'By column' }, { value: 'lines', label: 'JSON Lines' }]} />
          <Check label="First row is headings" checked={s.header} onChange={(header) => set({ header })} />
          <Check label="Numbers as numbers" hint="Codes like 007 stay text" checked={s.numbers} onChange={(numbers) => set({ numbers })} />
          <Check label="true / false as true or false" checked={s.booleans} onChange={(booleans) => set({ booleans })} />
          <Segmented label="Empty cells" name="empty" columns={3} value={s.empty} onChange={(empty) => set({ empty })} options={[{ value: 'null', label: 'null' }, { value: 'text', label: '""' }, { value: 'omit', label: 'Leave out' }]} />
          {s.shape === 'objects' || s.shape === 'lines' ? <Check label="Nest dotted headings" hint="address.city becomes address → city" checked={s.nest} onChange={(nest) => set({ nest })} /> : null}
          {s.shape !== 'lines' && <IndentField value={s.indent} onChange={(indent) => set({ indent })} />}
        </>
      )}
    />
  );
}
