import { useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { Check, Icon, icons, TextField } from '../../ui/fields.tsx';
import PageThumb from '../../ui/pdf/PageThumb.tsx';
import { useMultiPdf } from '../../ui/pdf/useMultiPdf.tsx';
import { formatBytes, safeFileName } from '../../lib/format.ts';
import { parseRanges } from '../../lib/ranges.ts';
import { buildFromPages, type PagePick } from './ops.ts';

export default function MergePdf() {
  const multi = useMultiPdf();
  const runner = useRunner();
  const [ranges, setRanges] = useState<Record<string, string>>({});
  const [bookmarks, setBookmarks] = useState(true);
  const [name, setName] = useState('');
  const drag = useRef<number | null>(null);
  const intake = useFileIntake(multi.add, multi.files.length > 0);
  useResetOn(runner, [multi.files, ranges, bookmarks]);

  if (!multi.files.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop PDFs to merge" hint="Put them in order, pick pages if you like, and get one PDF." accept="application/pdf,.pdf" onFiles={multi.add} />
        {multi.notices}
      </div>
    );
  }

  const parsed = multi.files.map((f) => parseRanges(ranges[f.id] ?? '', f.pages, { unique: false }));
  const totalPages = parsed.reduce((n, r) => n + r.pages.length, 0);
  const firstError = parsed.findIndex((r) => r.error);

  const merge = () => {
    if (multi.files.length < 2 && !ranges[multi.files[0].id]) {
      runner.setError('Add at least one more PDF to merge.');
      return;
    }
    if (firstError >= 0) {
      runner.setError(`${multi.files[firstError].file.name}: ${parsed[firstError].error}`);
      return;
    }
    const fileName = `${safeFileName(name, 'merged')}.pdf`;
    runner.run(async (progress) => {
      const picks: PagePick[] = [];
      const marks: { title: string; at: number }[] = [];
      multi.files.forEach((f, src) => {
        marks.push({ title: f.name, at: picks.length });
        parsed[src].pages.forEach((index) => picks.push({ src, index }));
      });
      const blob = await buildFromPages(
        multi.files.map((f) => ({ bytes: f.bytes, password: f.password })),
        picks,
        { progress, bookmarks: bookmarks ? marks : undefined, title: name || undefined },
      );
      return { name: fileName, blob };
    });
  };

  return (
    <ToolLayout
      onFiles={multi.add}
      overlayText="Drop to add PDFs"
      mainLabel="Files"
      actions={
        <>
          <AddButton label="Add PDFs" onClick={intake.open} />
          <PrimaryButton label="Merge PDF" busy={!!runner.busy} onClick={merge} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Check label="Add a bookmark for each file" hint="Readers show them in the sidebar, so you can jump between the original files." checked={bookmarks} onChange={setBookmarks} />
          <TextField label="File name" value={name} placeholder="merged" onChange={setName} />
          <p className="m-0 text-[13px] text-ink2">The merged PDF will have <strong className="text-ink">{totalPages} page{totalPages === 1 ? '' : 's'}</strong>.</p>
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept="application/pdf,.pdf" />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2">
          <strong className="text-ink">{multi.files.length} PDF{multi.files.length === 1 ? '' : 's'}</strong> · {formatBytes(multi.files.reduce((n, f) => n + f.file.size, 0))} · drag to reorder
        </p>
        <button type="button" className="btn btn-ghost" onClick={multi.clear}>Remove all</button>
      </div>
      {multi.notices}
      <ol className="card m-0 flex list-none flex-col divide-y divide-line overflow-hidden p-0">
        {multi.files.map((f, i) => (
          <li
            key={f.id}
            draggable
            onDragStart={(e) => {
              drag.current = i;
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', f.id);
            }}
            onDragOver={(e) => {
              if (drag.current === null) return;
              e.preventDefault();
              if (drag.current !== i) {
                multi.move(drag.current, i);
                drag.current = i;
              }
            }}
            onDragEnd={() => (drag.current = null)}
            onDrop={(e) => {
              if (drag.current !== null) e.preventDefault();
              drag.current = null;
            }}
            className="flex cursor-grab flex-wrap items-center gap-2.5 px-3 py-2 sm:flex-nowrap"
          >
            <span className="w-5 text-center text-sm tabular-nums text-muted">{i + 1}</span>
            <span className="flex h-14 w-11 flex-none items-center justify-center overflow-hidden rounded bg-surface2 p-0.5">
              <PageThumb doc={f.doc} page={1} width={44} className="h-full w-full" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span data-name className="truncate text-sm font-medium" title={f.file.name}>{f.file.name}</span>
              <span className="text-xs text-muted">{f.pages} page{f.pages === 1 ? '' : 's'} · {formatBytes(f.file.size)}{f.password ? ' · unlocked' : ''}</span>
            </span>
            <label className="flex w-36 flex-none flex-col gap-0.5 text-[11px] font-medium text-muted">
              Pages
              <input
                className={`field min-h-8 text-[13px] ${parsed[i].error ? 'border-danger' : ''}`}
                value={ranges[f.id] ?? ''}
                placeholder="All"
                aria-label={`Pages of ${f.file.name}`}
                title={parsed[i].error}
                onChange={(e) => setRanges((r) => ({ ...r, [f.id]: e.target.value }))}
              />
            </label>
            <span className="flex flex-none items-center">
              <button type="button" className="icon-quiet" aria-label={`Move ${f.file.name} up`} disabled={i === 0} onClick={() => multi.move(i, i - 1)}><Icon d={icons.up} /></button>
              <button type="button" className="icon-quiet" aria-label={`Move ${f.file.name} down`} disabled={i === multi.files.length - 1} onClick={() => multi.move(i, i + 1)}><Icon d={icons.down} /></button>
              <button type="button" className="icon-quiet" aria-label={`Remove ${f.file.name}`} onClick={() => multi.remove(f.id)}><Icon d={icons.trash} /></button>
            </span>
          </li>
        ))}
      </ol>
    </ToolLayout>
  );
}
