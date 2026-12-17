import { useEffect, useMemo, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useRunner, type OutFile } from '../../ui/run.tsx';
import { FileInput, FolderInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { Icon } from '../../ui/fields.tsx';
import { Pill, Stats, csvFile } from '../pdf-inspect/common.tsx';
import { detectType, extFits, extOf, KIND_LABEL, type FileType } from '../../lib/files/magic.ts';
import { relPath } from '../../lib/files/folder.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

interface Row {
  id: number;
  file: File;
  path: string;
  type?: FileType;
  fits?: boolean;
}

type Show = 'all' | 'wrong';
let nextId = 0;

const fixedName = (r: Row) => {
  const n = r.file.name;
  const dot = n.lastIndexOf('.');
  return `${dot > 0 ? n.slice(0, dot) : n}.${r.type!.ext}`;
};

export default function FileTypeDetector() {
  const [rows, setRows] = useState<Row[]>([]);
  const [show, setShow] = useState<Show>('all');
  const runner = useRunner();
  const folderRef = useRef<HTMLInputElement>(null);
  const queue = useRef(Promise.resolve());

  const add = (files: File[]) => {
    const fresh = files.map((file) => ({ id: (nextId += 1), file, path: relPath(file) }));
    setRows((prev) => [...prev, ...fresh]);
    // One at a time keeps the page smooth with thousands of files.
    queue.current = queue.current.then(async () => {
      for (const r of fresh) {
        const t = await detectType(r.file).catch(() => null);
        if (t) setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, type: t, fits: extFits(t, r.file.name) } : x)));
      }
    });
  };
  const intake = useFileIntake(add, true);
  useEffect(() => {
    takeHandoff().then((f) => f.length && add(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const done = rows.filter((r) => r.type);
  const wrong = done.filter((r) => !r.fits);
  const unknown = done.filter((r) => r.type!.by === 'name');
  const shown = useMemo(() => (show === 'wrong' ? rows.filter((r) => r.type && !r.fits) : rows), [rows, show]);

  if (!rows.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop files to find out what they really are" hint="Reads each file's first bytes, so wrong or missing extensions don't fool it." accept="*/*" folders onFiles={add} />
      </div>
    );
  }

  const report = () => {
    const f = csvFile('file types.csv', [['File', 'Size (bytes)', 'Extension', 'Really is', 'Media type', 'Usual extension', 'Extension fits', 'Kind'], ...done.map((r) => [r.path, r.file.size, extOf(r.file.name), r.type!.name, r.type!.mime, r.type!.ext, r.fits ? 'yes' : 'no', KIND_LABEL[r.type!.kind]])]);
    downloadBlob(f.blob, f.name);
  };
  const fix = () =>
    runner.run(
      async () => wrong.map((r): OutFile => ({ name: fixedName(r), blob: r.file })),
      { zipName: 'renamed files.zip', title: (f) => (f.length > 1 ? `${f.length} files renamed, saved as a ZIP` : 'File renamed and saved') },
    );

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to add files"
      mainLabel="Files"
      actions={
        <>
          <FileInput intake={intake} accept="*/*" />
          <FolderInput inputRef={folderRef} onFiles={add} />
          <AddButton label="Add files" onClick={intake.open} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => folderRef.current?.click()}>
            <Icon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13h6" />
            Add folder
          </button>
          <button type="button" className="btn btn-ghost" disabled={!done.length} onClick={report}>Save report</button>
          <button type="button" className="btn btn-primary" disabled={!wrong.length || !!runner.busy} onClick={fix}>
            {wrong.length ? `Fix ${wrong.length} ${wrong.length === 1 ? 'name' : 'names'}` : 'Nothing to fix'}
          </button>
        </>
      }
      runner={runner}
      panelTitle="Show"
      panel={
        <>
          <Segmented label="Files" name="show" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'wrong', label: 'Wrong only' }]} />
          <button type="button" className="btn btn-ghost self-start" onClick={() => setRows([])}>Clear list</button>
        </>
      }
    >
      <Stats
        items={[
          { label: 'Files', value: rows.length.toLocaleString(), hint: done.length < rows.length ? `Reading ${done.length} of ${rows.length}` : undefined },
          { label: 'Name fits', value: (done.length - wrong.length - unknown.length).toLocaleString() },
          { label: 'Wrong extension', value: wrong.length.toLocaleString() },
          { label: 'Unknown kind', value: unknown.length.toLocaleString() },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-line bg-surface" style={{ maxHeight: 'max(300px, calc(100vh - 290px))' }}>
        <table className="w-full border-collapse text-sm" aria-label="File types" data-types>
          <thead className="sticky top-0 z-10">
            <tr>
              {['File', 'Size', 'Really is', '', 'Media type'].map((h, i) => (
                <th key={i} className={`whitespace-nowrap border-b border-line bg-surface2 px-3 py-2 text-xs font-semibold text-ink2 ${i === 1 ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, 3000).map((r) => (
              <tr key={r.id} className="border-b border-line last:border-b-0" data-row={r.path}>
                <td className="max-w-[18rem] truncate px-3 py-1.5 text-ink" title={r.path}>{r.path}</td>
                <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-ink2">{formatBytes(r.file.size)}</td>
                <td className="whitespace-nowrap px-3 py-1.5 text-ink">{r.type ? r.type.name : <span className="text-muted">…</span>}</td>
                <td className="whitespace-nowrap px-3 py-1.5 ">
                  {r.type && (r.type.by === 'name' ? <Pill>Unknown</Pill> : r.fits ? <Pill tone="ok">Fits</Pill> : <Pill tone="warn">Should be .{r.type.ext}</Pill>)}
                </td>
                <td className="max-w-[12rem] truncate px-3 py-1.5 font-mono text-xs text-ink2" title={r.type?.mime}>{r.type?.mime}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length > 3000 && <p className="m-0 border-t border-line px-3 py-2 text-xs text-muted">Showing 3,000 of {shown.length.toLocaleString()}. The report has them all.</p>}
        {!shown.length && <p className="m-0 p-4 text-sm text-muted">{show === 'wrong' ? 'Every name fits.' : 'No files.'}</p>}
      </div>
    </ToolLayout>
  );
}
