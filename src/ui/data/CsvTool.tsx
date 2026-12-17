import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Dropzone from '../Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../ToolLayout.tsx';
import Segmented from '../Segmented.tsx';
import { Check } from '../fields.tsx';
import { useRunner, useResetOn, type OutFile } from '../run.tsx';
import DataGrid from './DataGrid.tsx';
import TypeBadge from './TypeBadge.tsx';
import { decodeText, delimiterName, parseCsv, square, toCsv, type Delimiter, type Problem } from '../../lib/data/csv.ts';
import { columnType, type ColType } from '../../lib/data/types.ts';
import { readBook, trimEmpty, writeBook } from '../../lib/data/sheets.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName } from '../../lib/format.ts';

export interface Table {
  headers: string[];
  rows: string[][];
}
export interface Source {
  file: File;
  /** Every row of the file, headings included. */
  all: string[][];
  delimiter: Delimiter;
  encoding: string;
  problems: Problem[];
  kind: string;
  /** Fields in each row as written, before short rows were padded. */
  widths: number[];
}

export const DATA_ACCEPT = '.csv,.tsv,.txt,.tab,.psv,.xlsx,.xlsm,.xls,.ods,.numbers,text/csv,text/tab-separated-values';

/** Opens CSV/TSV text, or the first sheet of a spreadsheet, as rows of text. */
export async function openSource(file: File): Promise<Source> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['xlsx', 'xlsm', 'xls', 'ods', 'numbers', 'xlsb'].includes(ext)) {
    const b = await readBook(file);
    const sh = b.sheets.find((s) => !s.hidden) ?? b.sheets[0];
    const all = square(trimEmpty(sh.shown).map((r) => r.map((v) => String(v ?? ''))));
    return { file, all, delimiter: ',', encoding: b.kind, problems: [], kind: `${b.kind}, sheet ${sh.name}`, widths: all.map((r) => r.length) };
  }
  if (file.size > 300 * 1024 * 1024) throw new Error('This file is over 300 MB, too big to open in a browser tab.');
  const { text, encoding } = decodeText(new Uint8Array(await file.arrayBuffer()));
  const p = parseCsv(text, ext === 'tsv' || ext === 'tab' ? '\t' : undefined);
  return { file, all: square(p.rows), delimiter: p.delimiter, encoding, problems: p.problems, kind: delimiterName(p.delimiter), widths: p.rows.map((r) => r.length) };
}

/** Column names: from the first row, or "Column 1, 2…" when there is no heading row. Blank and repeated names fixed. */
export function toTable(all: string[][], header: boolean): Table {
  const w = all[0]?.length ?? 0;
  if (!header) return { headers: Array.from({ length: w }, (_, i) => `Column ${i + 1}`), rows: all };
  const seen = new Map<string, number>();
  const headers = (all[0] ?? []).map((h, i) => {
    const base = h.trim() || `Column ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n > 1 ? `${base} ${n}` : base;
  });
  return { headers, rows: all.slice(1) };
}

export function useTypes(t: Table): ColType[] {
  return useMemo(() => t.headers.map((_, c) => columnType(t.rows.slice(0, 3000).map((r) => r[c] ?? ''))), [t]);
}

export type OutFmt = 'csv' | 'tsv' | 'xlsx';
export async function saveTable(t: Table, fmt: OutFmt, name: string, delimiter: string = ',', header = true): Promise<OutFile> {
  const rows = header ? [t.headers, ...t.rows] : t.rows;
  if (fmt === 'xlsx') {
    const { typeRows } = await import('../../lib/data/types.ts');
    const typed = typeRows(rows, { numbers: true, dates: 'text', header });
    return { name: `${name}.xlsx`, blob: await writeBook([{ name: 'Data', rows: typed.rows, dates: typed.dates, header }], 'xlsx') };
  }
  const d = fmt === 'tsv' ? '\t' : delimiter === '\t' ? ',' : delimiter;
  return { name: `${name}.${fmt}`, blob: new Blob([toCsv(rows, { delimiter: d })], { type: fmt === 'tsv' ? 'text/tab-separated-values' : 'text/csv;charset=utf-8' }) };
}

export function TableGrid({ t, types, cellClass, rowLabel, onEdit, onSelect, scrollTo, height, label = 'Data', gridKey }: { t: Table; types?: ColType[]; cellClass?: (r: number, c: number) => string | undefined; rowLabel?: (r: number) => string | number; onEdit?: (r: number, c: number, v: string) => void; onSelect?: (r: number, c: number) => void; scrollTo?: { r: number; c?: number; n: number } | null; height?: string; label?: string; gridKey?: string }) {
  return (
    <DataGrid
      key={gridKey ?? `${t.headers.join('\u0001')}-${t.rows.length}`}
      label={label}
      rowCount={Math.max(t.rows.length, 1)}
      colCount={Math.max(t.headers.length, 1)}
      cell={(r, c) => t.rows[r]?.[c] ?? ''}
      headerText={(c) => t.headers[c] ?? ''}
      header={(c) => (
        <>
          <span className="min-w-0 truncate">{t.headers[c]}</span>
          {types?.[c] && <TypeBadge type={types[c]} />}
        </>
      )}
      numeric={(c) => types?.[c] === 'integer' || types?.[c] === 'number'}
      cellClass={cellClass}
      rowLabel={rowLabel}
      onEdit={onEdit}
      onSelect={onSelect}
      scrollTo={scrollTo}
      height={height}
    />
  );
}

export interface Result {
  table: Table;
  /** One line saying what changed, shown under the preview. */
  note?: ReactNode;
  cellClass?: (r: number, c: number) => string | undefined;
  rowLabel?: (r: number) => string | number;
  /** Nothing to save (e.g. no duplicates found). */
  empty?: boolean;
}

export interface CsvCtx<S> {
  src: Source;
  table: Table;
  header: boolean;
  s: S;
  set: (p: Partial<S>) => void;
  types: ColType[];
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  initial: S | ((t: Table) => S);
  panel?: (c: CsvCtx<S>, r: Result | null) => ReactNode;
  /** Changes the table; the preview shows the result. */
  transform?: (c: CsvCtx<S>) => Result;
  /** Replaces the preview (analysers, charts). */
  main?: (c: CsvCtx<S>, r: Result | null) => ReactNode;
  action?: (c: CsvCtx<S>, r: Result | null) => string;
  /** Custom save; by default the result table is saved in the chosen format. */
  run?: (c: CsvCtx<S>, r: Result | null, fmt: OutFmt) => Promise<OutFile | OutFile[]>;
  suffix?: string;
  /** Hide the CSV / Excel choice. */
  noFormat?: boolean;
  wide?: boolean;
}

/** One table open; options on the right; a live preview of the result; save as CSV, TSV or Excel. */
export default function CsvTool<S extends object>(p: Props<S>) {
  const [src, setSrc] = useState<Source | null>(null);
  const [error, setError] = useState('');
  const [header, setHeader] = useState(true);
  const [fmt, setFmt] = useState<OutFmt>('csv');
  const [s, setS] = useState<S | null>(typeof p.initial === 'function' ? null : p.initial);
  const runner = useRunner();
  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    try {
      const x = await openSource(f);
      if (!x.all.length) throw new Error('This file is empty.');
      setSrc(x);
      setFmt(/\.tsv$|\.tab$/i.test(f.name) ? 'tsv' : 'csv');
      if (typeof p.initial === 'function') setS((p.initial as (t: Table) => S)(toTable(x.all, header)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be read.');
    }
  };
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) void open(f);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const table = useMemo(() => (src ? toTable(src.all, header) : { headers: [], rows: [] }), [src, header]);
  const types = useTypes(table);
  const set = (patch: Partial<S>) => setS((x) => ({ ...(x as S), ...patch }));
  const ctx = src && s ? { src, table, header, s, set, types } : null;
  const result = useMemo(() => (ctx && p.transform ? p.transform(ctx) : null), [table, s, header]); // eslint-disable-line react-hooks/exhaustive-deps
  useResetOn(runner, [s, header, fmt, src]);

  if (!src || !ctx) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint ?? 'CSV or TSV, or the first sheet of an Excel, ODS or Numbers file.'} accept={DATA_ACCEPT} multiple={false} onFiles={open} />
        {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
      </div>
    );
  }
  const out = result?.table ?? table;
  const name = `${baseName(src.file.name)}${p.suffix ? ` ${p.suffix}` : ''}`;
  const save = () => runner.run(() => (p.run ? p.run(ctx, result, fmt) : saveTable(out, fmt, name, src.delimiter, header)));
  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to open this file instead"
      mainLabel="Table"
      wide={p.wide}
      actions={<PrimaryButton label={p.action ? p.action(ctx, result) : `Save .${fmt}`} busy={!!runner.busy} disabled={result?.empty} onClick={save} />}
      panelTitle="Options"
      panel={
        <>
          {p.panel?.(ctx, result)}
          <Check label="First row is headings" checked={header} onChange={setHeader} />
          {!p.noFormat && <Segmented label="Save as" name="out-fmt" value={fmt} onChange={setFmt} options={[{ value: 'csv', label: src.delimiter === ';' ? 'CSV (;)' : 'CSV' }, { value: 'tsv', label: 'TSV' }, { value: 'xlsx', label: 'Excel' }]} />}
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="m-0 mr-auto min-w-0 truncate text-[13px]">
          <span className="font-medium">{src.file.name}</span>{' '}
          <span className="text-muted" data-info>{table.rows.length.toLocaleString()} rows × {table.headers.length} columns · {src.kind}{src.encoding && !src.kind.includes(src.encoding) ? ` · ${src.encoding}` : ''}</span>
        </p>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setSrc(null)}>Change file</button>
      </div>
      {p.main ? (
        p.main(ctx, result)
      ) : (
        <>
          <TableGrid t={out} types={result ? undefined : types} cellClass={result?.cellClass} rowLabel={result?.rowLabel} gridKey={`${src.file.name}-${header}-${JSON.stringify(s)}`} />
          {result?.note && <p className="m-0 text-[13px] text-ink2" data-note>{result.note}</p>}
        </>
      )}
    </ToolLayout>
  );
}
