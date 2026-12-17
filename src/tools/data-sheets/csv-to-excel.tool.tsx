import { useMemo, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import DataGrid from '../../ui/data/DataGrid.tsx';
import TypeBadge from '../../ui/data/TypeBadge.tsx';
import { CSV_ACCEPT, useCsvFiles, type CsvFile } from '../../ui/data/useCsv.ts';
import { DELIMITERS, delimiterName, type Delimiter } from '../../lib/data/csv.ts';
import { columnType, typeRows, type DateOrder } from '../../lib/data/types.ts';
import { writeBook, type OutSheet } from '../../lib/data/sheets.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  sep: Delimiter | 'auto';
  header: boolean;
  numbers: boolean;
  dates: DateOrder;
  layout: 'sheets' | 'files';
  fmt: 'xlsx' | 'ods';
}

export function toSheet(f: CsvFile, s: S, name = baseName(f.file.name)): OutSheet {
  const t = typeRows(f.rows, { numbers: s.numbers, dates: s.dates, header: s.header });
  return { name, rows: t.rows, dates: t.dates, header: s.header };
}

function Preview({ f, header }: { f: CsvFile; header: boolean }) {
  const body = header ? f.rows.slice(1) : f.rows;
  const head = header ? f.rows[0] ?? [] : null;
  const w = f.rows[0]?.length ?? 0;
  const types = useMemo(() => Array.from({ length: w }, (_, c) => columnType(body.slice(0, 2000).map((r) => r[c] ?? ''))), [f, header]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <DataGrid
      key={`${f.id}-${header}`}
      label={`Preview of ${f.file.name}`}
      rowCount={Math.max(body.length, 1)}
      colCount={Math.max(w, 1)}
      cell={(r, c) => body[r]?.[c] ?? ''}
      headerText={head ? (c) => head[c] ?? '' : undefined}
      header={head ? (c) => (<><span className="min-w-0 truncate">{head[c]}</span><TypeBadge type={types[c]} /></>) : undefined}
      rowLabel={(r) => (header ? r + 2 : r + 1)}
      numeric={(c) => types[c] === 'integer' || types[c] === 'number'}
    />
  );
}

export default function CsvToExcel() {
  const [s, setS] = useState<S>({ sep: 'auto', header: true, numbers: true, dates: 'text', layout: 'sheets', fmt: 'xlsx' });
  const csv = useCsvFiles(s.sep);
  const [tab, setTab] = useState(0);
  const runner = useRunner();
  const intake = useFileIntake(csv.add, csv.files.length > 0);
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));
  useResetOn(runner, [s, csv.files.length]);

  if (!csv.files.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop CSV files to turn into Excel" hint="CSV or TSV. Several files can become sheets of one workbook." accept={CSV_ACCEPT} onFiles={csv.add} />
        {csv.error && <p role="alert" className="m-0 text-sm font-medium text-danger">{csv.error}</p>}
      </div>
    );
  }
  const cur = csv.files[Math.min(tab, csv.files.length - 1)];
  const many = csv.files.length > 1;
  const ext = s.fmt;
  const save = () =>
    runner.run(async (progress) => {
      progress('Building the workbook…');
      if (!many || s.layout === 'sheets') {
        const name = many ? 'Combined' : baseName(cur.file.name);
        return { name: `${name}.${ext}`, blob: await writeBook(csv.files.map((f) => toSheet(f, s)), s.fmt) };
      }
      const out = [];
      for (const f of csv.files) out.push({ name: `${baseName(f.file.name)}.${ext}`, blob: await writeBook([toSheet(f, s)], s.fmt) });
      return out;
    }, { zipName: 'Spreadsheets.zip' });

  return (
    <ToolLayout
      onFiles={csv.add}
      overlayText="Drop to add CSV files"
      mainLabel="CSV files"
      actions={
        <>
          <AddButton label="Add files" onClick={intake.open} />
          <PrimaryButton label={many && s.layout === 'files' ? `Save ${csv.files.length} files` : `Save .${ext}`} busy={!!runner.busy} onClick={save} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          {many && <Segmented label="Files" name="layout" value={s.layout} onChange={(layout) => set({ layout })} options={[{ value: 'sheets', label: 'One workbook' }, { value: 'files', label: 'One each' }]} />}
          <Segmented label="Separator" name="sep" columns={5} value={s.sep} onChange={(sep) => set({ sep })} options={[{ value: 'auto', label: 'Auto' }, ...DELIMITERS.map((d) => ({ ...d, label: d.value === '\t' ? 'Tab' : d.value === '|' ? '|' : d.value }))]} />
          <Check label="First row is headings" hint="Bold, kept in view, with filter buttons" checked={s.header} onChange={(header) => set({ header })} />
          <Check label="Numbers become numbers" hint="Codes like 007 and long card numbers stay as text" checked={s.numbers} onChange={(numbers) => set({ numbers })} />
          <Segmented label="Dates like 03/04/2026" name="dates" value={s.dates} onChange={(dates) => set({ dates })} options={[{ value: 'dmy', label: 'Day first' }, { value: 'mdy', label: 'Month first' }, { value: 'text', label: 'Keep text' }]} />
          <Segmented label="Save as" name="fmt" value={s.fmt} onChange={(fmt) => set({ fmt })} options={[{ value: 'xlsx', label: 'Excel' }, { value: 'ods', label: 'OpenDocument' }]} />
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={CSV_ACCEPT} />
      {many && (
        <div role="tablist" aria-label="Files" className="flex gap-1 overflow-x-auto">
          {csv.files.map((f, i) => (
            <span key={f.id} className={`flex flex-none items-center rounded-lg border ${f === cur ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface'}`}>
              <button type="button" role="tab" aria-selected={f === cur} className="py-1.5 pl-3 pr-1 text-[13px] font-medium" onClick={() => setTab(i)}>{f.file.name}</button>
              <button type="button" className="icon-quiet h-7 w-7" aria-label={`Remove ${f.file.name}`} onClick={() => csv.remove(f.id)}><Icon d={icons.x} size={12} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <p className="m-0 mr-auto min-w-0 truncate text-[13px]" data-info>
          <span className="font-medium">{cur.file.name}</span>{' '}
          <span className="text-muted">{(cur.rows.length - (s.header ? 1 : 0)).toLocaleString()} rows × {cur.rows[0]?.length ?? 0} columns · {delimiterName(cur.delimiter)} · {cur.encoding}</span>
        </p>
        {!many && <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => csv.setFiles([])}>Change file</button>}
      </div>
      {cur.problems.length > 0 && <p className="m-0 text-xs text-warn" data-problems>{cur.problems.length === 1 ? `Line ${cur.problems[0].row}: ${cur.problems[0].text}.` : `${cur.problems.length} lines have quote problems (first on line ${cur.problems[0].row}). They are kept as written.`}</p>}
      <Preview f={cur} header={s.header} />
    </ToolLayout>
  );
}
