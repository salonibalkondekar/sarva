import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from '@cantoo/pdf-lib';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { isPdf } from '../../ui/pdf/load.ts';
import { openPdfJs, PasswordNeeded } from '../../lib/pdfjs.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';
import { Icon, icons } from '../../ui/fields.tsx';
import { Card, CopyButton, csvFile, Pill, Stats } from './common.tsx';

interface Row {
  id: number;
  file: File;
  pages: number | null;
  status: 'counting' | 'ok' | 'locked' | 'error';
}

let nextId = 0;

async function countPages(file: File): Promise<{ pages: number | null; status: Row['status'] }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let locked = false;
  try {
    // The page tree is never encrypted, so pages of locked files can be counted too.
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    locked = doc.isEncrypted;
    const n = doc.getPageCount();
    if (n > 0) return { pages: n, status: locked ? 'locked' : 'ok' };
  } catch {
    /* try PDF.js below */
  }
  try {
    const d = await openPdfJs(bytes);
    const n = d.numPages;
    await d.loadingTask.destroy();
    return { pages: n, status: locked ? 'locked' : 'ok' };
  } catch (e) {
    if (e instanceof PasswordNeeded) return { pages: null, status: 'locked' };
    return { pages: null, status: 'error' };
  }
}

export default function PageCounter() {
  const [rows, setRows] = useState<Row[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [sort, setSort] = useState<'added' | 'name' | 'pages'>('added');

  function add(files: File[]) {
    const good = files.filter(isPdf);
    setSkipped(files.length - good.length);
    const fresh = good.map((file) => ({ id: (nextId += 1), file, pages: null, status: 'counting' as const }));
    setRows((r) => [...r, ...fresh]);
    fresh.forEach(async (row) => {
      const res = await countPages(row.file);
      setRows((r) => r.map((x) => (x.id === row.id ? { ...x, ...res } : x)));
    });
  }
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    takeHandoff().then((f) => f.length && addRef.current(f));
  }, []);

  const intake = useFileIntake(add, rows.length > 0);
  const total = rows.reduce((s, r) => s + (r.pages ?? 0), 0);
  const counting = rows.some((r) => r.status === 'counting');
  const sorted = [...rows].sort((a, b) => (sort === 'name' ? a.file.name.localeCompare(b.file.name, undefined, { numeric: true }) : sort === 'pages' ? (b.pages ?? -1) - (a.pages ?? -1) : a.id - b.id));
  const csv = () => csvFile('page count.csv', [['File', 'Pages', 'Size (bytes)', 'Note'], ...sorted.map((r) => [r.file.name, r.pages ?? '', r.file.size, r.status === 'locked' ? 'password protected' : r.status === 'error' ? 'could not read' : '']), ['Total', total, rows.reduce((s, r) => s + r.file.size, 0), '']]);

  if (!rows.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop PDFs to count their pages" hint="Drop as many as you like. You get a total straight away." accept="application/pdf,.pdf" onFiles={add} />
        {skipped > 0 && <p role="status" className="m-0 text-sm text-ink2">Skipped {skipped} file{skipped > 1 ? 's' : ''} that {skipped > 1 ? 'are' : 'is'} not a PDF.</p>}
      </div>
    );
  }

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to add PDFs"
      actions={
        <>
          <AddButton label="Add PDFs" onClick={intake.open} />
          <PrimaryButton label="Download CSV" disabled={counting} onClick={() => { const f = csv(); downloadBlob(f.blob, f.name); }} />
        </>
      }
      panelTitle="Total"
      panel={
        <>
          <p className="m-0"><span data-total className="h-display text-4xl font-semibold tabular-nums">{total.toLocaleString()}</span> <span className="text-ink2">page{total === 1 ? '' : 's'}</span></p>
          <p className="m-0 text-[13px] text-ink2">in {rows.length} file{rows.length === 1 ? '' : 's'} · {formatBytes(rows.reduce((s, r) => s + r.file.size, 0))}</p>
          <CopyButton text={() => `${total} pages in ${rows.length} files\n${sorted.map((r) => `${r.file.name}: ${r.pages ?? '?'}`).join('\n')}`} label="Copy list" />
          <button type="button" className="btn btn-ghost" onClick={() => setRows([])}>Clear all</button>
        </>
      }
    >
      <FileInput intake={intake} accept="application/pdf,.pdf" />
      {skipped > 0 && <p role="status" className="m-0 text-sm text-ink2">Skipped {skipped} file{skipped > 1 ? 's' : ''} that {skipped > 1 ? 'are' : 'is'} not a PDF.</p>}
      <Stats
        items={[
          { label: 'Files', value: rows.length },
          { label: 'Pages', value: total.toLocaleString() },
          { label: 'Average', value: rows.length ? Math.round(total / Math.max(1, rows.filter((r) => r.pages).length)) : 0, hint: 'pages per file' },
          { label: 'Longest', value: Math.max(0, ...rows.map((r) => r.pages ?? 0)) },
        ]}
      />
      <Card
        title="Files"
        right={
          <label className="flex items-center gap-2 text-xs text-ink2">
            Sort
            <select className="field h-8 min-h-8 px-2 text-[13px]" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
              <option value="added">As added</option>
              <option value="name">Name</option>
              <option value="pages">Most pages</option>
            </select>
          </label>
        }
      >
        <ul className="m-0 list-none divide-y divide-line p-0">
          {sorted.map((r) => (
            <li key={r.id} data-file={r.file.name} className="flex items-center gap-3 px-4 py-2">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-surface2 text-ink2"><Icon d={icons.file} size={15} /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium" title={r.file.name}>{r.file.name}</span>
                <span className="text-xs text-muted">{formatBytes(r.file.size)}</span>
              </span>
              {r.status === 'locked' && <Pill tone="warn">Locked</Pill>}
              {r.status === 'error' && <Pill tone="bad">Can’t read</Pill>}
              <span data-pages className="w-16 text-right text-sm font-semibold tabular-nums">{r.status === 'counting' ? '…' : r.pages ?? '—'}</span>
              <button type="button" className="icon-quiet" aria-label={`Remove ${r.file.name}`} onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}><Icon d={icons.x} /></button>
            </li>
          ))}
        </ul>
      </Card>
    </ToolLayout>
  );
}
