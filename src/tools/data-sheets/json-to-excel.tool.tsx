import { useEffect, useMemo, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import DataGrid from '../../ui/data/DataGrid.tsx';
import { jsonToTables, type Nested, type Table } from '../../lib/data/json.ts';
import { readJson } from '../../lib/data/readJson.ts';
import { writeBook } from '../../lib/data/sheets.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  nested: Nested;
  fmt: 'xlsx' | 'ods';
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

export function tableSheet(t: Table) {
  const rows = [t.headers, ...t.rows];
  const dates = rows.map((r, i) => r.map((v) => i > 0 && typeof v === 'string' && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v))));
  const clean = rows.map((r, i) => r.map((v, c) => (dates[i][c] ? String(v).slice(0, 19) : v)));
  return { name: t.name, rows: clean, dates, header: true };
}

export default function JsonToExcel() {
  const [text, setText] = useState('');
  const [name, setName] = useState('data');
  const [s, setS] = useState<S>({ nested: 'flatten', fmt: 'xlsx' });
  const [tab, setTab] = useState(0);
  const [started, setStarted] = useState(false);
  const runner = useRunner();
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));
  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setName(baseName(f.name));
    setText(await f.text());
    setStarted(true);
  };
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) void open(f);
    });
  }, []);
  const parsed = useMemo(() => (text.trim() ? readJson(text) : null), [text]);
  const tables = useMemo(() => (parsed?.ok ? jsonToTables(parsed.data, s.nested) : []), [parsed, s.nested]);
  useResetOn(runner, [s, text]);
  useEffect(() => setTab(0), [tables.length]);

  if (!started) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop a JSON file to turn into Excel" hint="JSON or JSON Lines. Lists of records become rows." accept=".json,.jsonl,.ndjson,.txt,application/json" multiple={false} onFiles={open} />
        <button type="button" className="btn btn-ghost" onClick={() => setStarted(true)}>Or paste JSON</button>
      </div>
    );
  }
  const t = tables[Math.min(tab, tables.length - 1)];
  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to open this file instead"
      mainLabel="JSON"
      actions={<PrimaryButton label={`Save .${s.fmt}`} busy={!!runner.busy} disabled={!tables.length} onClick={() => runner.run(async () => ({ name: `${name}.${s.fmt}`, blob: await writeBook(tables.map(tableSheet), s.fmt) }))} />}
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Nested values" name="nested" value={s.nested} onChange={(nested) => set({ nested })} options={[{ value: 'flatten', label: 'Own columns' }, { value: 'json', label: 'JSON text' }]} />
          <Segmented label="Save as" name="fmt" value={s.fmt} onChange={(fmt) => set({ fmt })} options={[{ value: 'xlsx', label: 'Excel' }, { value: 'ods', label: 'OpenDocument' }]} />
        </>
      }
      runner={runner}
    >
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        JSON
        <textarea aria-label="JSON text" className="field min-h-[120px] font-mono text-[12.5px]" rows={text.length > 2000 ? 6 : 8} spellCheck={false} value={text.length > 500000 ? `${text.slice(0, 500000)}` : text} readOnly={text.length > 500000} onChange={(e) => setText(e.target.value)} placeholder='[{"name": "Asha", "city": "Pune"}]' />
      </label>
      {parsed && !parsed.ok && <p role="alert" className="m-0 text-sm font-medium text-danger" data-error>Line {parsed.line}, column {parsed.col}: {parsed.message}</p>}
      {tables.length > 1 && (
        <div role="tablist" aria-label="Tables" className="flex gap-1 overflow-x-auto">
          {tables.map((x, i) => (
            <button key={x.name + i} type="button" role="tab" aria-selected={i === tab} className={`flex-none rounded-lg border px-3 py-1.5 text-[13px] font-medium ${i === tab ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface text-ink2'}`} onClick={() => setTab(i)}>{x.name}</button>
          ))}
        </div>
      )}
      {t && (
        <>
          <DataGrid key={`${t.name}-${s.nested}-${tab}`} label={`Table ${t.name}`} rowCount={Math.max(t.rows.length, 1)} colCount={Math.max(t.headers.length, 1)} cell={(r, c) => { const v = t.rows[r]?.[c]; return v === null || v === undefined ? '' : String(v); }} headerText={(c) => t.headers[c] ?? ''} header={(c) => <span className="truncate">{t.headers[c]}</span>} numeric={(c) => typeof t.rows[0]?.[c] === 'number'} height="50vh" />
          <p className="m-0 text-xs text-muted" data-size>{tables.length > 1 ? `${tables.length} tables, one sheet each · ` : ''}{t.rows.length.toLocaleString()} rows × {t.headers.length} columns{parsed?.ok && parsed.lines ? ' · read as JSON Lines' : ''}</p>
        </>
      )}
    </ToolLayout>
  );
}
