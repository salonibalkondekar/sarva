import { useEffect, useMemo, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, TextField } from '../../ui/fields.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { DATA_ACCEPT, openSource, saveTable, TableGrid, toTable, useTypes, type Source, type Table } from '../../ui/data/CsvTool.tsx';
import { colLetter } from '../../ui/data/DataGrid.tsx';
import { compareCells } from '../../lib/data/ops.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName } from '../../lib/format.ts';

type Fmt = 'csv' | 'tsv' | 'xlsx' | 'json';
const LIMIT = 100;

export default function CsvStudio() {
  const [src, setSrc] = useState<Source | null>(null);
  const [error, setError] = useState('');
  const [t, setT] = useState<Table>({ headers: [], rows: [] });
  const [past, setPast] = useState<Table[]>([]);
  const [future, setFuture] = useState<Table[]>([]);
  const [sel, setSel] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [jump, setJump] = useState<{ r: number; c: number; n: number } | null>(null);
  const [filter, setFilter] = useState('');
  const [find, setFind] = useState('');
  const [repl, setRepl] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [fmt, setFmt] = useState<Fmt>('csv');
  const [msg, setMsg] = useState('');
  const [ver, setVer] = useState(0);
  const [renCol, setRenCol] = useState(-1);
  const runner = useRunner();

  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    try {
      const x = await openSource(f);
      if (!x.all.length) throw new Error('This file is empty.');
      setSrc(x);
      setT(toTable(x.all, true));
      setPast([]);
      setFuture([]);
      setSel({ r: 0, c: 0 });
      setFilter('');
      setFmt(/\.tsv$|\.tab$/i.test(f.name) ? 'tsv' : 'csv');
      setVer((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be read.');
    }
  };
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) void open(f);
    });
  }, []);

  /** Every change goes through here so it can be undone. */
  const change = (next: Table, note = '', reshape = true) => {
    setPast((p) => [...p.slice(-LIMIT + 1), t]);
    setT(next);
    setFuture([]);
    setMsg(note);
    if (reshape) setVer((v) => v + 1);
    setRenCol(-1);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [t, ...f]);
    setT(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    setMsg('Undone');
    setVer((v) => v + 1);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, t]);
    setT(future[0]);
    setFuture((f) => f.slice(1));
    setMsg('Redone');
    setVer((v) => v + 1);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).closest('input,textarea')) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  // The rows on screen: all of them, or those containing the filter text.
  const view = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const idx = t.rows.map((_, i) => i);
    return q ? idx.filter((i) => t.rows[i].some((v) => v.toLowerCase().includes(q))) : idx;
  }, [t, filter]);
  const shown = useMemo<Table>(() => ({ headers: t.headers, rows: view.map((i) => t.rows[i]) }), [t, view]);
  const types = useTypes(t);
  useResetOn(runner, [t, fmt]);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = find ? new RegExp(esc(find), matchCase ? 'g' : 'gi') : null;
  const hits = useMemoHits(t, re);

  if (!src) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop a CSV to edit it" hint="CSV or TSV, or the first sheet of an Excel, ODS or Numbers file." accept={DATA_ACCEPT} multiple={false} onFiles={open} />
        <button type="button" className="btn btn-ghost h-9 px-3 text-sm" onClick={() => { setSrc({ file: new File([], 'New table.csv'), all: [['Name', 'Value'], ['', '']], delimiter: ',', encoding: '', problems: [], kind: 'new table', widths: [2, 2] }); setT({ headers: ['Name', 'Value'], rows: [['', '']] }); setVer((v) => v + 1); }}>Start a blank table</button>
        {error && <p role="alert" className="m-0 text-sm font-medium text-danger">{error}</p>}
      </div>
    );
  }

  const real = view[sel.r] ?? t.rows.length - 1;
  const c = Math.min(sel.c, t.headers.length - 1);
  const edit = (r: number, col: number, v: string) => {
    const i = view[r];
    if (i === undefined || t.rows[i][col] === v) return;
    const rows = t.rows.slice();
    rows[i] = rows[i].slice();
    rows[i][col] = v;
    change({ ...t, rows }, '', false);
  };
  const addRow = (below: boolean) => {
    const at = t.rows.length ? real + (below ? 1 : 0) : 0;
    const rows = t.rows.slice();
    rows.splice(at, 0, t.headers.map(() => ''));
    setFilter('');
    change({ ...t, rows }, `Row added at line ${at + 2}`);
    setJump({ r: at, c, n: Date.now() });
    setSel({ r: at, c });
  };
  const delRow = () => {
    if (!t.rows.length) return;
    change({ ...t, rows: t.rows.filter((_, i) => i !== real) }, `Line ${real + 2} deleted`);
  };
  const addCol = () => {
    const at = c + 1;
    let name = 'New column';
    for (let n = 2; t.headers.includes(name); n++) name = `New column ${n}`;
    const headers = t.headers.slice();
    headers.splice(at, 0, name);
    change({ headers, rows: t.rows.map((r) => { const x = r.slice(); x.splice(at, 0, ''); return x; }) }, `Column "${name}" added`);
    setSel({ r: sel.r, c: at });
  };
  const delCol = () => {
    if (t.headers.length < 2) return;
    change({ headers: t.headers.filter((_, j) => j !== c), rows: t.rows.map((r) => r.filter((_, j) => j !== c)) }, `Column "${t.headers[c]}" deleted`);
    setSel({ r: sel.r, c: Math.max(0, c - 1) });
  };
  const moveCol = (d: -1 | 1) => {
    const to = c + d;
    if (to < 0 || to >= t.headers.length) return;
    const sw = <T,>(a: T[]) => { const x = a.slice(); [x[c], x[to]] = [x[to], x[c]]; return x; };
    change({ headers: sw(t.headers), rows: t.rows.map(sw) }, `Column "${t.headers[c]}" moved`);
    setSel({ r: sel.r, c: to });
  };
  const rename = (name: string) => {
    const headers = t.headers.slice();
    headers[c] = name;
    // Renaming a column is one undo step, not one per letter.
    if (renCol === c) setT((cur) => ({ ...cur, headers }));
    else {
      change({ ...t, headers }, '', false);
      setRenCol(c);
    }
  };
  const sort = (desc: boolean) => {
    const blank = (i: number) => (t.rows[i][c] ?? '').trim() === '';
    // Empty cells stay at the bottom either way.
    const idx = t.rows.map((_, i) => i).sort((a, b) => (blank(a) || blank(b) ? compareCells(t.rows[a][c] ?? '', t.rows[b][c] ?? '') : compareCells(t.rows[a][c] ?? '', t.rows[b][c] ?? '') * (desc ? -1 : 1)) || a - b);
    change({ ...t, rows: idx.map((i) => t.rows[i]) }, `Sorted by ${t.headers[c]}, ${desc ? 'high to low' : 'low to high'}`);
  };
  const replaceAll = () => {
    if (!re) return;
    let n = 0;
    const rows = t.rows.map((r) => r.map((v) => { const x = v.replace(re, () => (n++, repl)); return x; }));
    change({ ...t, rows }, n ? `${n.toLocaleString()} replaced` : 'Nothing found');
  };
  const next = () => {
    if (!re) return;
    const start = real * t.headers.length + c + 1;
    const total = t.rows.length * t.headers.length;
    for (let k = 0; k < total; k++) {
      const p = (start + k) % total;
      const r = Math.floor(p / t.headers.length);
      const col = p % t.headers.length;
      re.lastIndex = 0;
      if (re.test(t.rows[r][col])) {
        setFilter('');
        setSel({ r, c: col });
        setJump({ r, c: col, n: Date.now() });
        return;
      }
    }
  };
  const name = baseName(src.file.name);
  const save = () =>
    runner.run(async () => {
      if (fmt === 'json') {
        const recs = t.rows.map((r) => Object.fromEntries(t.headers.map((h, j) => [h, r[j] ?? ''])));
        return { name: `${name}.json`, blob: new Blob([JSON.stringify(recs, null, 2) + '\n'], { type: 'application/json' }) };
      }
      return saveTable(t, fmt, name, src.delimiter);
    });
  const small = 'btn btn-ghost h-8 min-w-0 flex-1 whitespace-nowrap px-2 text-xs';

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to open this file instead"
      mainLabel="Table"
      wide
      actions={<PrimaryButton label={`Save .${fmt}`} busy={!!runner.busy} onClick={save} />}
      panelTitle="Edit"
      panel={
        <>
          <div className="flex gap-1.5">
            <button type="button" className={small} disabled={!past.length} onClick={undo} aria-keyshortcuts="Meta+Z">Undo</button>
            <button type="button" className={small} disabled={!future.length} onClick={redo} aria-keyshortcuts="Meta+Shift+Z">Redo</button>
          </div>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Row <span className="font-normal text-muted">{t.rows.length ? `· line ${real + 2}` : ''}</span></legend>
            <div className="flex gap-1.5">
              <button type="button" className={small} onClick={() => addRow(false)}>Add above</button>
              <button type="button" className={small} onClick={() => addRow(true)}>Add below</button>
              <button type="button" className={small} disabled={!t.rows.length} onClick={delRow} aria-label="Delete row"><Icon d={icons.trash} size={13} /></button>
            </div>
          </fieldset>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Column <span className="font-normal text-muted">· {colLetter(c)}</span></legend>
            <TextField label="Name" value={t.headers[c] ?? ''} onChange={rename} />
            <div className="flex gap-1.5">
              <button type="button" className={small} onClick={() => moveCol(-1)} disabled={c === 0} aria-label="Move column left"><Icon d={icons.left} size={13} /></button>
              <button type="button" className={small} onClick={() => moveCol(1)} disabled={c >= t.headers.length - 1} aria-label="Move column right"><Icon d={icons.right} size={13} /></button>
              <button type="button" className={small} onClick={addCol}>Add</button>
              <button type="button" className={small} disabled={t.headers.length < 2} onClick={delCol} aria-label="Delete column"><Icon d={icons.trash} size={13} /></button>
            </div>
            <div className="flex gap-1.5">
              <button type="button" className={small} onClick={() => sort(false)}>Sort A → Z</button>
              <button type="button" className={small} onClick={() => sort(true)}>Sort Z → A</button>
            </div>
          </fieldset>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Find and replace {find && <span className="font-normal text-muted" data-hits>{hits.toLocaleString()} found</span>}</legend>
            <input aria-label="Find" className="field" value={find} placeholder="Find" onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && next()} />
            <input aria-label="Replace with" className="field" value={repl} placeholder="Replace with" onChange={(e) => setRepl(e.target.value)} />
            <Check label="Match case" checked={matchCase} onChange={setMatchCase} />
            <div className="flex gap-1.5">
              <button type="button" className={small} disabled={!hits} onClick={next}>Find next</button>
              <button type="button" className={small} disabled={!hits} onClick={replaceAll}>Replace all</button>
            </div>
          </fieldset>
          <Segmented label="Save as" name="out-fmt" value={fmt} onChange={setFmt} options={[{ value: 'csv', label: 'CSV' }, { value: 'tsv', label: 'TSV' }, { value: 'xlsx', label: 'Excel' }, { value: 'json', label: 'JSON' }]} />
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="m-0 mr-auto min-w-0 truncate text-[13px]">
          <span className="font-medium">{src.file.name}</span>{' '}
          <span className="text-muted" data-info>{t.rows.length.toLocaleString()} rows × {t.headers.length} columns{past.length ? ' · edited' : ''}</span>
        </p>
        <div className="relative">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted"><Icon d={icons.search} size={13} /></span>
          <input aria-label="Show rows containing" className="field h-8 w-44 pl-7 text-xs" placeholder="Show rows containing…" value={filter} onChange={(e) => { setFilter(e.target.value); setSel({ r: 0, c }); setVer((v) => v + 1); }} />
        </div>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setSrc(null)}>Change file</button>
      </div>
      <TableGrid
        t={shown}
        types={types}
        gridKey={`studio-${ver}`}
        onEdit={edit}
        rowLabel={(r) => (view[r] !== undefined ? view[r] + 2 : '')}
        cellClass={(r, col) => {
          if (!re) return undefined;
          re.lastIndex = 0;
          return re.test(shown.rows[r]?.[col] ?? '') ? 'bg-warn-soft' : undefined;
        }}
        onSelect={(r, col) => setSel({ r, c: col })}
        scrollTo={jump}
        height="64vh"
      />
      <p className="m-0 h-5 text-[13px] text-ink2" data-note aria-live="polite">{filter ? `${view.length.toLocaleString()} of ${t.rows.length.toLocaleString()} rows contain "${filter}". ` : ''}{msg || 'Double-click or start typing to change a cell. Enter saves it.'}</p>
    </ToolLayout>
  );
}

function useMemoHits(t: Table, re: RegExp | null) {
  return useMemo(() => {
    if (!re) return 0;
    let n = 0;
    for (const r of t.rows) for (const v of r) n += (v.match(re) ?? []).length;
    return n;
  }, [t, re?.source, re?.flags]); // eslint-disable-line react-hooks/exhaustive-deps
}
