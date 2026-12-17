import { useMemo } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import CsvTool, { type CsvCtx } from '../../ui/data/CsvTool.tsx';
import { toCsv } from '../../lib/data/csv.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  style: 'csv' | 'aligned' | 'markdown';
  delimiter: ',' | ';' | '\t' | '|';
  quote: 'needed' | 'all' | 'text';
  eol: '\n' | '\r\n';
  bom: boolean;
  trim: boolean;
}

const width = (s: string) => [...s].length;
/** The table as text: CSV, columns lined up with spaces, or a Markdown table. */
export function formatTable(headers: string[], rows: string[][], header: boolean, s: S): string {
  const all = (header ? [headers, ...rows] : rows).map((r) => r.map((v) => (s.trim ? v.trim() : v)));
  if (s.style === 'csv') return toCsv(all, { delimiter: s.delimiter, quote: s.quote, eol: s.eol, bom: s.bom });
  const flat = all.map((r) => r.map((v) => v.replace(/\r?\n/g, ' ')));
  const w = (flat[0] ?? []).map((_, c) => Math.max(3, ...flat.map((r) => width(r[c] ?? ''))));
  const num = w.map((_, c) => flat.slice(header ? 1 : 0).every((r) => !r[c] || /^-?[\d,.]+%?$/.test(r[c])));
  const pad = (v: string, c: number) => (num[c] ? ' '.repeat(w[c] - width(v)) + v : v + ' '.repeat(w[c] - width(v)));
  if (s.style === 'aligned') return flat.map((r, i) => r.map(pad).join('  ').trimEnd() + (i === 0 && header ? `${s.eol}${w.map((n) => '-'.repeat(n)).join('  ')}` : '')).join(s.eol) + s.eol;
  const md = flat.map((r) => r.map((v) => v.replace(/\|/g, '\\|')));
  const lines = md.map((r) => `| ${r.map(pad).join(' | ')} |`);
  const rule = `| ${w.map((n, c) => (num[c] ? `${'-'.repeat(n - 1)}:` : '-'.repeat(n))).join(' | ')} |`;
  if (!header) lines.unshift(`| ${w.map((n, c) => pad(`Column ${c + 1}`.slice(0, n), c)).join(' | ')} |`);
  lines.splice(1, 0, rule);
  return lines.join(s.eol) + s.eol;
}

function Preview({ ctx }: { ctx: CsvCtx<S> }) {
  const text = useMemo(() => formatTable(ctx.table.headers, ctx.table.rows.slice(0, 500), ctx.header, ctx.s), [ctx.table, ctx.header, ctx.s]);
  const shown = text.replace(/^﻿/, '').replace(/\t/g, '→   ').replace(/\r\n/g, '¶\n');
  return (
    <>
      <pre className="card m-0 max-h-[62vh] overflow-auto p-3 font-mono text-[12.5px] leading-relaxed" aria-label="Formatted text" data-preview>{shown}</pre>
      <p className="m-0 text-xs text-muted">{ctx.table.rows.length > 500 ? 'First 500 rows shown. ' : ''}{ctx.s.style === 'csv' ? `${ctx.s.delimiter === '\t' ? 'Tabs shown as →' : ''}${ctx.s.eol === '\r\n' ? `${ctx.s.delimiter === '\t' ? ', ' : ''}Windows line ends shown as ¶` : ''}` : ''}</p>
    </>
  );
}

export default function CsvFormatter() {
  return (
    <CsvTool<S>
      dropTitle="Drop a CSV to tidy its format"
      noFormat
      initial={{ style: 'csv', delimiter: ',', quote: 'needed', eol: '\n', bom: false, trim: true }}
      action={({ s }) => (s.style === 'csv' ? 'Save .csv' : s.style === 'markdown' ? 'Save .md' : 'Save .txt')}
      run={async ({ src, table, header, s }) => {
        const text = formatTable(table.headers, table.rows, header, s);
        const ext = s.style === 'csv' ? (s.delimiter === '\t' ? 'tsv' : 'csv') : s.style === 'markdown' ? 'md' : 'txt';
        return { name: `${baseName(src.file.name)} formatted.${ext}`, blob: new Blob([text], { type: s.style === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8' }) };
      }}
      main={(ctx) => <Preview ctx={ctx} />}
      panel={({ s, set }) => (
        <>
          <Segmented label="Style" name="style" value={s.style} onChange={(style) => set({ style })} options={[{ value: 'csv', label: 'CSV' }, { value: 'aligned', label: 'Lined up' }, { value: 'markdown', label: 'Markdown' }]} />
          {s.style === 'csv' && (
            <>
              <Segmented label="Separator" name="delimiter" value={s.delimiter} onChange={(delimiter) => set({ delimiter })} options={[{ value: ',', label: ',' }, { value: ';', label: ';' }, { value: '\t', label: 'Tab' }, { value: '|', label: '|' }]} />
              <Segmented label="Quotes" name="quote" value={s.quote} onChange={(quote) => set({ quote })} options={[{ value: 'needed', label: 'If needed' }, { value: 'text', label: 'Text only' }, { value: 'all', label: 'Everything' }]} />
              <Segmented label="Line ends" name="eol" value={s.eol} onChange={(eol) => set({ eol })} options={[{ value: '\n', label: 'Mac / Linux' }, { value: '\r\n', label: 'Windows' }]} />
              <Check label="Byte-order mark" hint="Helps Excel read accents correctly" checked={s.bom} onChange={(bom) => set({ bom })} />
            </>
          )}
          <Check label="Trim spaces in cells" checked={s.trim} onChange={(trim) => set({ trim })} />
        </>
      )}
    />
  );
}
