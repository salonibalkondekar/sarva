import { useEffect, useRef, useState, type ReactNode } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn, type OutFile, type Runner } from '../../ui/run.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { CanvasView } from '../../ui/image/SingleImageTool.tsx';
import { useImages, type ImageItem } from '../../ui/image/useImages.tsx';
import { OutputField, defaultOutput, resolveFormat, type OutChoice, type OutputState } from '../../ui/image/OutputField.tsx';
import { decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas, type AnyCanvas } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT } from '../../lib/image/formats.ts';
import { formatBytes } from '../../lib/format.ts';

/** Full-size first frames of each image, decoded once and kept while the item is in the list. */
export function useBitmaps(items: ImageItem[]): Map<string, ImageBitmap> {
  const cache = useRef(new Map<string, ImageBitmap>());
  const [, bump] = useState(0);
  useEffect(() => {
    let live = true;
    const ids = new Set(items.map((i) => i.id));
    for (const [id, b] of cache.current) {
      if (!ids.has(id)) {
        b.close();
        cache.current.delete(id);
      }
    }
    (async () => {
      for (const it of items) {
        if (it.state !== 'ready' || cache.current.has(it.id)) continue;
        try {
          const d = await decodeImage(it.file);
          d.frames.slice(1).forEach((f) => f.bitmap.close());
          if (!live) return d.frames[0].bitmap.close();
          cache.current.set(it.id, d.frames[0].bitmap);
          bump((n) => n + 1);
        } catch {
          /* the list already shows read errors */
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [items]);
  return cache.current;
}

export interface MultiCtx<S> {
  items: ImageItem[];
  bitmaps: ImageBitmap[];
  s: S;
  set: (patch: Partial<S>) => void;
  runner: Runner;
  output: OutputState;
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  action: string;
  initial: S;
  minImages?: number;
  panel?: (c: MultiCtx<S>) => ReactNode;
  /** Draws the result from all images in order. scale < 1 for the on-screen preview. */
  compose: (bitmaps: ImageBitmap[], s: S, scale: number, items: ImageItem[]) => AnyCanvas | Promise<AnyCanvas>;
  /** Size of the full result, used to pick the preview scale. */
  size: (bitmaps: ImageBitmap[], s: S) => { width: number; height: number };
  formats?: OutChoice[];
  defaultFormat?: OutChoice;
  outName: string;
  /** Replaces the default save (e.g. a PDF, or extra files). */
  save?: (c: MultiCtx<S>, progress: (m: string) => void) => Promise<OutFile[] | OutFile>;
  background?: (s: S) => string | null;
  /** Show the full result size above the preview (default true). */
  showSize?: boolean;
}

/** Several images in, one picture out: the list on top, a live preview below. */
export function MultiImageTool<S extends object>(p: Props<S>) {
  const imgs = useImages();
  const runner = useRunner();
  const [s, setS] = useState<S>(p.initial);
  const [output, setOutput] = useState<OutputState>({ ...defaultOutput, out: p.defaultFormat ?? 'png' });
  const [preview, setPreview] = useState<AnyCanvas | null>(null);
  const [dims, setDims] = useState('');
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  const intake = useFileIntake(imgs.add, imgs.items.length > 0);
  const map = useBitmaps(imgs.items);
  const usable = imgs.items.filter((i) => i.state === 'ready' && map.has(i.id));
  const bitmaps = usable.map((i) => map.get(i.id)!);
  const key = usable.map((i) => i.id).join(',');
  useResetOn(runner, [s, output, key]);

  useEffect(() => {
    if (!bitmaps.length) {
      setPreview(null);
      return;
    }
    let live = true;
    const t = setTimeout(async () => {
      const full = p.size(bitmaps, s);
      setDims(`${full.width}×${full.height}`);
      const scale = Math.min(1, 1600 / Math.max(full.width, full.height));
      try {
        const c = await p.compose(bitmaps, s, scale, usable);
        if (live) setPreview(c);
      } catch (e) {
        console.error(e);
      }
    }, 80);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, s]);

  if (!imgs.items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint} accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
  }

  const ctx: MultiCtx<S> = { items: usable, bitmaps, s, set, runner, output };
  const go = () => {
    const min = p.minImages ?? 1;
    if (bitmaps.length < min) {
      runner.setError(imgs.reading ? 'Still reading your images. One moment.' : `Add at least ${min} image${min === 1 ? '' : 's'}.`);
      return;
    }
    runner.run(async (progress) => {
      if (p.save) return p.save(ctx, progress);
      progress('Drawing the full-size picture…');
      const c = await p.compose(bitmaps, s, 1, usable);
      const fmt = resolveFormat(output.out, usable[0].format);
      progress(`Saving as ${fmt.toUpperCase()}…`);
      return { name: `${p.outName}.${fmt}`, blob: await encodeCanvas(c, fmt, { quality: output.quality, background: p.background?.(s) }) };
    }, { zipName: `${p.outName}.zip` });
  };

  return (
    <ToolLayout
      onFiles={imgs.add}
      overlayText="Drop to add images"
      mainLabel="Images"
      actions={
        <>
          <AddButton label="Add images" onClick={intake.open} />
          <PrimaryButton label={p.action} busy={!!runner.busy} onClick={go} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          {p.panel?.(ctx)}
          {(p.formats?.length ?? 2) > 1 && <OutputField value={output} onChange={setOutput} choices={p.formats ?? ['png', 'jpg', 'webp']} input={usable[0]?.format} />}
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <ImageStrip items={imgs.items} onMove={imgs.move} onRemove={imgs.remove} onClear={() => { imgs.clear(); runner.reset(); }} />
      {p.showSize !== false && dims && bitmaps.length > 0 && <p className="m-0 text-[13px] text-ink2" data-dims>Result: {dims} px</p>}
      <CanvasView canvas={preview} label="Result preview" />
    </ToolLayout>
  );
}

/** A horizontal strip of image thumbnails you can drag to reorder. */
export function ImageStrip({ items, onMove, onRemove, onClear, extra }: { items: ImageItem[]; onMove: (from: number, to: number) => void; onRemove: (id: string) => void; onClear?: () => void; extra?: (it: ImageItem, i: number) => ReactNode }) {
  const drag = useRef<number | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2">
          <strong className="text-ink">{items.length} image{items.length === 1 ? '' : 's'}</strong> · {formatBytes(items.reduce((n, i) => n + i.file.size, 0))}{items.length > 1 ? ' · drag to reorder' : ''}
        </p>
        {onClear && <button type="button" className="btn btn-ghost" onClick={onClear}>Remove all</button>}
      </div>
      <ol className="m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1">
        {items.map((it, i) => (
          <li
            key={it.id}
            data-item={it.file.name}
            draggable
            onDragStart={(e) => {
              drag.current = i;
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', it.id);
            }}
            onDragOver={(e) => {
              if (drag.current === null) return;
              e.preventDefault();
              if (drag.current !== i) {
                onMove(drag.current, i);
                drag.current = i;
              }
            }}
            onDragEnd={() => (drag.current = null)}
            onDrop={(e) => {
              if (drag.current !== null) e.preventDefault();
              drag.current = null;
            }}
            className="card flex w-28 flex-none cursor-grab flex-col overflow-hidden"
          >
            <div className="relative flex h-20 items-center justify-center bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:12px_12px] p-1">
              {it.thumb ? <img src={it.thumb} alt="" draggable={false} className="max-h-full max-w-full" /> : it.state === 'reading' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" /> : <span className="text-muted"><Icon d={icons.file} /></span>}
              <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] font-bold text-white">{i + 1}</span>
            </div>
            <div className="flex items-center gap-0.5 px-1 py-0.5">
              <span className="min-w-0 flex-1 truncate text-[11px] text-ink2" title={it.file.name}>{it.error ? <span className="text-danger">{it.error}</span> : it.file.name}</span>
              <button type="button" className="icon-quiet h-6 w-6" aria-label={`Move ${it.file.name} earlier`} disabled={i === 0} onClick={() => onMove(i, i - 1)}><Icon d={icons.left} size={12} /></button>
              <button type="button" className="icon-quiet h-6 w-6" aria-label={`Move ${it.file.name} later`} disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)}><Icon d={icons.right} size={12} /></button>
              <button type="button" className="icon-quiet h-6 w-6" aria-label={`Remove ${it.file.name}`} onClick={() => onRemove(it.id)}><Icon d={icons.trash} size={12} /></button>
            </div>
            {extra?.(it, i)}
          </li>
        ))}
      </ol>
    </div>
  );
}
