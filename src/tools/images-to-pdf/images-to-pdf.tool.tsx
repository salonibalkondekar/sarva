import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import HeaderActions from '../../ui/HeaderActions.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { baseName, formatBytes, safeFileName } from '../../lib/format.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import type { Orientation, PageSize, Placement } from './engine.ts';
import { prepareImage, type Quality } from './prepare.ts';
import type { BuildReply, BuildRequest } from './worker.ts';

interface Item {
  id: string;
  file: File;
  url: string;
  rotate: number;
}

interface Result {
  blob: Blob;
  url: string;
  pages: number;
  fileName: string;
}

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const isImage = (f: File) => f.type.startsWith('image/') || IMAGE_EXT.test(f.name);

let nextId = 0;

export default function ImagesToPdf() {
  const [items, setItems] = useState<Item[]>([]);
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [orientation, setOrientation] = useState<Orientation>('auto');
  const [placement, setPlacement] = useState<Placement>('fit');
  const [marginMm, setMarginMm] = useState(10);
  const [quality, setQuality] = useState<Quality>('original');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const dragId = useRef<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  function addFiles(files: File[]) {
    const good = files.filter(isImage);
    const skipped = files.length - good.length;
    setNotice(skipped ? `Skipped ${skipped} file${skipped > 1 ? 's' : ''} that ${skipped > 1 ? 'are' : 'is'} not an image.` : '');
    setError('');
    if (!good.length) return;
    setItems((prev) => [
      ...prev,
      ...good.map((file) => ({ id: `i${(nextId += 1)}`, file, url: URL.createObjectURL(file), rotate: 0 })),
    ]);
  }

  // Files dropped on the home page arrive here.
  useEffect(() => {
    takeHandoff().then((files) => files.length && addFiles(files));
    return () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url));
  }, []);

  // Any change makes the last PDF out of date.
  useEffect(() => {
    setResult((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, [items, pageSize, orientation, placement, marginMm, quality]);

  function update(id: string, change: (i: Item) => Item) {
    setItems((prev) => prev.map((i) => (i.id === id ? change(i) : i)));
  }
  function remove(id: string) {
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return prev.filter((i) => i.id !== id);
    });
  }
  function move(id: string, toIndex: number) {
    setItems((prev) => {
      const from = prev.findIndex((i) => i.id === id);
      if (from < 0 || toIndex < 0 || toIndex >= prev.length || from === toIndex) return prev;
      const next = [...prev];
      const [it] = next.splice(from, 1);
      next.splice(toIndex, 0, it);
      return next;
    });
  }
  function clearAll() {
    items.forEach((i) => URL.revokeObjectURL(i.url));
    setItems([]);
    setNotice('');
    setError('');
  }

  async function create() {
    if (!items.length || busy) return;
    setError('');
    const fileName = `${safeFileName(name, baseName(items[0].file.name) || 'images')}.pdf`;
    try {
      const images: BuildRequest['images'] = [];
      for (let i = 0; i < items.length; i += 1) {
        setBusy(`Preparing image ${i + 1} of ${items.length}…`);
        images.push(await prepareImage(items[i].file, items[i].rotate, quality));
      }
      setBusy('Building the PDF…');
      const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e: MessageEvent<BuildReply>) => {
          if (e.data.type === 'progress') setBusy(`Building the PDF: page ${e.data.done} of ${e.data.total}…`);
          else {
            worker.terminate();
            if (e.data.type === 'done') resolve(e.data.buffer);
            else reject(new Error(e.data.message));
          }
        };
        worker.onerror = (e) => {
          worker.terminate();
          reject(new Error(e.message || 'The PDF builder stopped unexpectedly.'));
        };
        const request: BuildRequest = { images, opts: { pageSize, orientation, placement, marginMm, title: baseName(fileName) } };
        worker.postMessage(request, images.map((i) => i.buffer));
      });
      const blob = new Blob([buffer], { type: 'application/pdf' });
      setResult({ blob, url: URL.createObjectURL(blob), pages: items.length, fileName });
      downloadBlob(blob, fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong while making the PDF.');
    } finally {
      setBusy('');
    }
  }

  const total = items.reduce((sum, i) => sum + i.file.size, 0);
  const intake = useFileIntake(addFiles, items.length > 0);
  const accept = 'image/*,.heic,.heif';

  if (!items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop images to make a PDF" hint="Each image becomes one page, in the order you choose." accept={accept} onFiles={addFiles} />
        {notice && <p role="status" className="m-0 text-sm text-ink2">{notice}</p>}
      </div>
    );
  }

  return (
    <div {...intake.dropProps} className="relative flex flex-1 flex-col lg:flex-row">
      <FileInput intake={intake} accept={accept} />
      <HeaderActions>
        <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={intake.open}>
          <Icon d="M12 5v14M5 12h14" />
          Add images
        </button>
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={create}>
          <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
          {busy ? 'Working…' : 'Create PDF'}
        </button>
      </HeaderActions>
      {intake.over && (
        <div className="pointer-events-none absolute inset-3 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent-strong bg-accent-soft/90">
          <p className="h-display m-0 text-2xl font-semibold">Drop to add images</p>
        </div>
      )}

      <section aria-label="Images" className="flex min-w-0 flex-1 flex-col gap-3 p-4 lg:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <p className="m-0 mr-auto text-sm text-ink2">
            <strong className="text-ink">{items.length} image{items.length > 1 ? 's' : ''}</strong> · {formatBytes(total)} · drag to reorder
          </p>
          <button type="button" className="btn btn-ghost" onClick={clearAll}>Remove all</button>
        </div>
        {notice && <p role="status" className="m-0 text-sm text-ink2">{notice}</p>}

        <ol className="card m-0 flex list-none flex-col divide-y divide-line overflow-hidden p-0">
          {items.map((it, index) => (
            <li
              key={it.id}
              draggable
              onDragStart={(e) => {
                dragId.current = it.id;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', it.id);
              }}
              onDragOver={(e) => {
                if (!dragId.current) return;
                e.preventDefault();
                if (dragId.current !== it.id) move(dragId.current, index);
              }}
              onDragEnd={() => (dragId.current = null)}
              onDrop={(e) => {
                if (dragId.current) e.preventDefault();
                dragId.current = null;
              }}
              className="flex cursor-grab items-center gap-2.5 px-3 py-1.5"
            >
              <span className="hidden text-muted sm:block" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
              </span>
              <span className="w-5 text-center text-sm tabular-nums text-muted">{index + 1}</span>
              <span className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-lg bg-surface2">
                <img src={it.url} alt="" draggable={false} className="max-h-full max-w-full object-contain" style={{ transform: `rotate(${it.rotate}deg)` }} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span data-name className="truncate text-sm font-medium" title={it.file.name}>{it.file.name}</span>
                <span className="text-xs text-muted">{formatBytes(it.file.size)}{it.rotate ? ` · rotated ${it.rotate}°` : ''}</span>
              </span>
              <span className="flex flex-none items-center">
                <button type="button" className="icon-quiet" aria-label={`Move ${it.file.name} up`} disabled={index === 0} onClick={() => move(it.id, index - 1)}>
                  <Icon d="M12 19V5M6 11l6-6 6 6" />
                </button>
                <button type="button" className="icon-quiet" aria-label={`Move ${it.file.name} down`} disabled={index === items.length - 1} onClick={() => move(it.id, index + 1)}>
                  <Icon d="M12 5v14M6 13l6 6 6-6" />
                </button>
                <button type="button" className="icon-quiet" aria-label={`Rotate ${it.file.name}`} onClick={() => update(it.id, (i) => ({ ...i, rotate: (i.rotate + 90) % 360 }))}>
                  <Icon d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7" />
                </button>
                <button type="button" className="icon-quiet" aria-label={`Remove ${it.file.name}`} onClick={() => remove(it.id)}>
                  <Icon d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
                </button>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <aside aria-label="Page setup" className="flex flex-none flex-col gap-3.5 border-t border-line bg-surface p-4 lg:w-[300px] lg:border-l lg:border-t-0 lg:p-5">
        <h2 className="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">Page setup</h2>
        <Segmented
          label="Page size"
          name="pageSize"
          value={pageSize}
          columns={3}
          onChange={setPageSize}
          options={[
            { value: 'a4', label: 'A4' },
            { value: 'letter', label: 'Letter' },
            { value: 'legal', label: 'Legal' },
            { value: 'a3', label: 'A3' },
            { value: 'a5', label: 'A5' },
            { value: 'fit', label: 'Fit image' },
          ]}
        />
        <Segmented
          label="Orientation"
          name="orientation"
          value={orientation}
          disabled={pageSize === 'fit'}
          onChange={setOrientation}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'portrait', label: 'Portrait' },
            { value: 'landscape', label: 'Landscape' },
          ]}
        />
        <Segmented
          label="Image placement"
          name="placement"
          value={placement}
          disabled={pageSize === 'fit'}
          onChange={setPlacement}
          options={[
            { value: 'fit', label: 'Fit inside' },
            { value: 'fill', label: 'Fill page' },
          ]}
        />
        <Segmented
          label="Margin"
          name="margin"
          value={marginMm}
          onChange={setMarginMm}
          options={[
            { value: 0, label: 'None' },
            { value: 5, label: 'Small' },
            { value: 10, label: 'Medium' },
            { value: 20, label: 'Large' },
          ]}
        />
        <Segmented
          label="Quality"
          name="quality"
          value={quality}
          onChange={setQuality}
          options={[
            { value: 'original', label: 'Original' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'small', label: 'Small file' },
          ]}
        />
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          File name
          <input className="field" type="text" value={name} placeholder={baseName(items[0].file.name)} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="flex flex-col gap-2 pt-1">
          {busy && <p role="status" aria-live="polite" className="m-0 text-[13px] text-ink2">{busy}</p>}
          {error && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
          {result && (
            <div data-result className="flex flex-col gap-2 rounded-xl bg-accent-soft p-4">
              <p className="m-0 text-sm font-semibold">PDF downloaded</p>
              <p className="m-0 break-all text-sm text-ink2">
                {result.fileName} · {result.pages} page{result.pages > 1 ? 's' : ''} · {formatBytes(result.blob.size)}
              </p>
              <div className="flex flex-wrap gap-4 text-sm font-medium">
                <a className="text-accent-strong" href={result.url} target="_blank" rel="noopener">Preview</a>
                <button type="button" className="border-0 bg-transparent p-0 text-accent-strong underline" onClick={() => downloadBlob(result.blob, result.fileName)}>Download again</button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
