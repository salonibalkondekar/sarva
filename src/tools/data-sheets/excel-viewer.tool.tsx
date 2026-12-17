import { useEffect, useMemo, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import DataGrid, { colLetter } from '../../ui/data/DataGrid.tsx';
import { PasswordBox, SheetTabs, sheetSize, useBook } from '../../ui/data/SheetTool.tsx';
import { SHEET_ACCEPT } from '../../lib/data/sheets.ts';
import { toCsv } from '../../lib/data/csv.ts';
import { trimEmpty } from '../../lib/data/sheets.ts';
import { downloadBlob } from '../../lib/download.ts';
import { baseName, formatBytes } from '../../lib/format.ts';

export default function ExcelViewer() {
  const b = useBook();
  const [sheet, setSheet] = useState(0);
  const [sel, setSel] = useState<{ r: number; c: number } | null>(null);
  const [q, setQ] = useState('');
  const [hit, setHit] = useState(0);
  const [jump, setJump] = useState<{ r: number; c: number; n: number } | null>(null);
  useEffect(() => setSheet(Math.max(0, b.book?.sheets.findIndex((x) => !x.hidden) ?? 0)), [b.book]);
  useEffect(() => (setSel(null), setHit(0)), [sheet, b.book]);

  const sh = b.book?.sheets[Math.min(sheet, b.book.sheets.length - 1)];
  const size = sh ? sheetSize(sh) : { rows: 0, cols: 0 };
  const hits = useMemo(() => {
    if (!sh || !q.trim()) return [];
    const needle = q.trim().toLowerCase();
    const out: { r: number; c: number }[] = [];
    for (let r = 0; r < size.rows && out.length < 10000; r++) for (let c = 0; c < size.cols; c++) if ((sh.shown[r]?.[c] ?? '').toLowerCase().includes(needle) || (sh.formulas?.[r]?.[c] ?? '').toLowerCase().includes(needle)) out.push({ r, c });
    return out;
  }, [sh, q, size.rows, size.cols]);
  const hitSet = useMemo(() => new Set(hits.map((h) => `${h.r}:${h.c}`)), [hits]);
  const go = (i: number) => {
    if (!hits.length) return;
    const k = ((i % hits.length) + hits.length) % hits.length;
    setHit(k);
    setSel(hits[k]);
    setJump({ ...hits[k], n: Date.now() });
  };
  useEffect(() => {
    if (hits.length) go(0);
  }, [hits]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!b.file) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop a spreadsheet to open it" hint="Excel (XLSX, XLSM, XLSB, XLS), OpenDocument (ODS), Numbers or CSV. Nothing is uploaded." accept={SHEET_ACCEPT} multiple={false} onFiles={b.open} />
        {b.error && <p role="alert" className="m-0 text-sm font-medium text-danger">{b.error}</p>}
      </div>
    );
  }
  if (b.needPassword) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <PasswordBox error={b.error} onSubmit={(pw) => b.open([b.file!], pw)} />
        <button type="button" className="btn btn-ghost" onClick={b.clear}>Choose another file</button>
      </div>
    );
  }
  if (!b.book || !sh) return <div className="flex flex-1 items-center justify-center p-6 text-sm text-ink2" role="status">Opening {b.file.name}…</div>;

  const v = sel ? sh.shown[sel.r]?.[sel.c] ?? '' : '';
  const raw = sel ? sh.values[sel.r]?.[sel.c] : null;
  const f = sel ? sh.formulas?.[sel.r]?.[sel.c] : null;
  const saveCsv = () => downloadBlob(new Blob([toCsv(trimEmpty(sh.shown), { bom: true, eol: '\r\n' })], { type: 'text/csv;charset=utf-8' }), `${baseName(b.file!.name)}${b.book!.sheets.length > 1 ? ` - ${sh.name}` : ''}.csv`);
  return (
    <ToolLayout
      onFiles={b.open}
      overlayText="Drop to open this file instead"
      mainLabel="Spreadsheet"
      wide
      actions={<button type="button" className="btn btn-primary" onClick={saveCsv}><Icon d={icons.download} />Save sheet as CSV</button>}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="m-0 mr-auto min-w-0 truncate text-[13px]">
          <span className="font-medium">{b.file.name}</span> <span className="text-muted" data-info>{b.book.kind} · {b.book.sheets.length} sheet{b.book.sheets.length === 1 ? '' : 's'} · {formatBytes(b.file.size)}</span>
        </p>
        <div className="flex items-center gap-1">
          <input type="search" aria-label="Find in sheet" placeholder="Find" className="field h-8 w-40 text-[13px]" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go(hit + (e.shiftKey ? -1 : 1))} />
          {q.trim() && <span className="min-w-[56px] text-center text-xs tabular-nums text-muted" data-hits>{hits.length ? `${hit + 1} of ${hits.length >= 10000 ? '10000+' : hits.length}` : 'None'}</span>}
          <button type="button" className="icon-quiet h-8 w-8" aria-label="Previous match" disabled={!hits.length} onClick={() => go(hit - 1)}><Icon d={icons.up} size={14} /></button>
          <button type="button" className="icon-quiet h-8 w-8" aria-label="Next match" disabled={!hits.length} onClick={() => go(hit + 1)}><Icon d={icons.down} size={14} /></button>
        </div>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={b.clear}>Change file</button>
      </div>
      <SheetTabs book={b.book} value={sheet} onChange={setSheet} />
      <div className="flex min-h-9 items-center gap-2 rounded-lg border border-line bg-surface px-2 text-[13px]" aria-label="Selected cell" data-cellbar>
        <span className="w-16 flex-none font-mono text-xs font-semibold text-ink2" data-addr>{sel ? `${colLetter(sel.c)}${sel.r + 1}` : ''}</span>
        <span className="font-mono text-xs text-muted">ƒx</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs" data-formula>{f ?? (raw === null || raw === undefined ? '' : String(raw))}</span>
        {f && <span className="truncate text-xs text-muted">= {v}</span>}
      </div>
      <DataGrid key={`${b.file.name}-${sheet}`} label={`Sheet ${sh.name}`} rowCount={Math.max(size.rows, 1)} colCount={Math.max(size.cols, 1)} cell={(r, c) => sh.shown[r]?.[c] ?? ''} numeric={(c) => typeof sh.values[1]?.[c] === 'number'} cellClass={(r, c) => (hitSet.has(`${r}:${c}`) ? 'bg-warn-soft' : sh.formulas?.[r]?.[c] ? 'text-accent-strong' : undefined)} onSelect={(r, c) => setSel({ r, c })} scrollTo={jump} height="calc(100vh - 260px)" />
      <p className="m-0 text-xs text-muted" data-size>
        {size.rows.toLocaleString()} rows × {size.cols} columns{sh.formulas ? ' · formulas in green' : ''}{sh.merges.length ? ` · ${sh.merges.length} merged areas` : ''}
      </p>
    </ToolLayout>
  );
}
