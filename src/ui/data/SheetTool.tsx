import { useEffect, useState, type ReactNode } from 'react';
import Dropzone from '../Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../ToolLayout.tsx';
import { useRunner, useResetOn, type OutFile } from '../run.tsx';
import DataGrid from './DataGrid.tsx';
import { readBook, SHEET_ACCEPT, trimEmpty, type Book, type Sheet } from '../../lib/data/sheets.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';

/** Opens one spreadsheet: drop, password if needed, reading progress. */
export function useBook() {
  const [file, setFile] = useState<File | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState('');
  const [needPassword, setNeedPassword] = useState(false);
  const open = async (files: File[], password?: string) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setBook(null);
    setError('');
    try {
      const b = await readBook(f, password);
      if (!b.sheets.length) throw new Error('This file has no sheets.');
      setNeedPassword(false);
      setBook(b);
    } catch (e) {
      const pw = (e as { password?: boolean }).password;
      setNeedPassword(!!pw);
      setError(pw && password ? 'That password did not work.' : e instanceof Error ? e.message : 'This file could not be read.');
      if (!pw) setFile(null);
    }
  };
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) void open(f);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { file, book, error, needPassword, open, clear: () => (setFile(null), setBook(null), setError(''), setNeedPassword(false)) };
}

/** Rows × columns of a sheet once trailing blanks are ignored. */
export function sheetSize(sh: Sheet): { rows: number; cols: number } {
  const t = trimEmpty(sh.values);
  return { rows: t.length, cols: t[0]?.length ?? 0 };
}

export function SheetTabs({ book, value, onChange }: { book: Book; value: number; onChange: (i: number) => void }) {
  if (book.sheets.length < 2) return null;
  return (
    <div role="tablist" aria-label="Sheets" className="flex gap-1 overflow-x-auto [scrollbar-width:thin]">
      {book.sheets.map((sh, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === value}
          className={`flex-none rounded-lg border px-3 py-1.5 text-[13px] font-medium ${i === value ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line bg-surface text-ink2 hover:border-line-strong'} ${sh.hidden ? 'italic' : ''}`}
          onClick={() => onChange(i)}
          title={sh.hidden ? 'Hidden sheet' : undefined}
        >
          {sh.name}
          {sh.hidden && <span className="ml-1 text-xs font-normal text-muted">hidden</span>}
        </button>
      ))}
    </div>
  );
}

export function PasswordBox({ onSubmit, error }: { onSubmit: (pw: string) => void; error: string }) {
  const [pw, setPw] = useState('');
  return (
    <form className="card flex w-full max-w-sm flex-col gap-3 p-5" onSubmit={(e) => (e.preventDefault(), onSubmit(pw))}>
      <p className="m-0 text-sm font-medium">This spreadsheet is protected. Type its password to open it here.</p>
      <input type="password" aria-label="Password" className="field" value={pw} autoFocus onChange={(e) => setPw(e.target.value)} />
      {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={!pw}>Open</button>
    </form>
  );
}

export interface SheetCtx<S> {
  file: File;
  book: Book;
  sheet: number;
  sh: Sheet;
  s: S;
  set: (p: Partial<S>) => void;
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  initial: S;
  panel?: (c: SheetCtx<S>) => ReactNode;
  action: (c: SheetCtx<S>) => string;
  run: (c: SheetCtx<S>, progress: (m: string) => void) => Promise<OutFile | OutFile[]>;
  zipName?: (c: SheetCtx<S>) => string;
  /** Replaces the grid, e.g. with a JSON preview. */
  preview?: (c: SheetCtx<S>) => ReactNode;
  accept?: string;
}

/** One spreadsheet open, its sheets as tabs, a preview, and a save button. */
export default function SheetTool<S extends object>(p: Props<S>) {
  const b = useBook();
  const [s, setS] = useState<S>(p.initial);
  const [sheet, setSheet] = useState(0);
  const runner = useRunner();
  const set = (patch: Partial<S>) => setS((x) => ({ ...x, ...patch }));
  useResetOn(runner, [s, sheet, b.book]);
  useEffect(() => setSheet(Math.max(0, b.book?.sheets.findIndex((x) => !x.hidden) ?? 0)), [b.book]);

  if (!b.file) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint ?? 'Excel (XLSX, XLS), OpenDocument (ODS), Numbers or CSV.'} accept={p.accept ?? SHEET_ACCEPT} multiple={false} onFiles={b.open} />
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
  if (!b.book) return <div className="flex flex-1 items-center justify-center p-6 text-sm text-ink2" role="status">Opening {b.file.name}…</div>;

  const sh = b.book.sheets[Math.min(sheet, b.book.sheets.length - 1)];
  const ctx: SheetCtx<S> = { file: b.file, book: b.book, sheet, sh, s, set };
  const size = sheetSize(sh);
  return (
    <ToolLayout
      onFiles={b.open}
      overlayText="Drop to open this file instead"
      mainLabel="Spreadsheet"
      actions={<PrimaryButton label={p.action(ctx)} busy={!!runner.busy} onClick={() => runner.run((pr) => p.run(ctx, pr), { zipName: p.zipName?.(ctx) })} />}
      panelTitle="Options"
      panel={p.panel?.(ctx)}
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="m-0 mr-auto min-w-0 truncate text-[13px]">
          <span className="font-medium">{b.file.name}</span>{' '}
          <span className="text-muted" data-info>
            {b.book.kind} · {b.book.sheets.length} sheet{b.book.sheets.length === 1 ? '' : 's'} · {formatBytes(b.file.size)}
          </span>
        </p>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={b.clear}>Change file</button>
      </div>
      <SheetTabs book={b.book} value={sheet} onChange={setSheet} />
      {p.preview ? (
        p.preview(ctx)
      ) : (
        <>
          <DataGrid key={`${b.file.name}-${sheet}`} label={`Sheet ${sh.name}`} rowCount={Math.max(size.rows, 1)} colCount={Math.max(size.cols, 1)} cell={(r, c) => sh.shown[r]?.[c] ?? ''} numeric={(c) => typeof sh.values[1]?.[c] === 'number'} />
          <p className="m-0 text-xs text-muted" data-size>{size.rows.toLocaleString()} rows × {size.cols} columns</p>
        </>
      )}
    </ToolLayout>
  );
}
