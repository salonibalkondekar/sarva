import { useEffect, useRef, useState, type ReactNode } from 'react';
import Dropzone from '../Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../ToolLayout.tsx';
import { FileInput, useFileIntake } from '../useFileIntake.tsx';
import { useRunner, useResetOn, type OutFile, type Runner } from '../run.tsx';
import { Icon, icons } from '../fields.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas, type AnyCanvas } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { useImages, type ImageItem } from './useImages.tsx';
import { defaultOutput, OutputField, resolveFormat, type OutChoice, type OutputState } from './OutputField.tsx';
import type { RenderInfo } from './SingleImageTool.tsx';

export interface BatchCtx<S> {
  items: ImageItem[];
  s: S;
  set: (patch: Partial<S>) => void;
  runner: Runner;
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  action: string;
  initial: S;
  panel?: (c: BatchCtx<S>) => ReactNode;
  /** Draws one result. info.preview is true for the small pictures in the list. */
  render: (src: ImageBitmap, s: S, info: RenderInfo & { item: ImageItem }) => AnyCanvas | Promise<AnyCanvas>;
  formats?: OutChoice[];
  defaultFormat?: OutChoice;
  /** The new name without extension. n counts the images from 1. */
  outName?: (base: string, s: S, n: number) => string;
  background?: (s: S) => string | null;
  /** Text under each file, e.g. the new size. */
  describe?: (item: ImageItem, s: S) => string | null;
  zipName?: string;
}

/** Many images in, the same change applied to each, saved as a ZIP. */
export default function ImageBatchTool<S extends object>(p: Props<S>) {
  const imgs = useImages();
  const runner = useRunner();
  const [s, setS] = useState<S>(p.initial);
  const [output, setOutput] = useState<OutputState>({ ...defaultOutput, out: p.defaultFormat ?? (p.formats?.length === 1 ? p.formats[0] : 'same') });
  const [done, setDone] = useState<Record<string, { size: number; dims: string }>>({});
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  const intake = useFileIntake(imgs.add, imgs.items.length > 0);
  useResetOn(runner, [s, output, imgs.items.length]);
  useEffect(() => setDone({}), [s, output]);

  if (!imgs.items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint} accept={IMAGE_ACCEPT} onFiles={imgs.add} />
      </div>
    );
  }

  const ctx: BatchCtx<S> = { items: imgs.items, s, set, runner };
  const go = () => {
    if (!imgs.ready.length) {
      runner.setError(imgs.reading ? 'Still reading your images. One moment.' : 'None of these files can be used.');
      return;
    }
    runner.run(
      async (progress) => {
        const files: OutFile[] = [];
        const list = imgs.current().filter((i) => i.state === 'ready');
        for (const [k, it] of list.entries()) {
          progress(`Image ${k + 1} of ${list.length}: ${it.file.name}`);
          const d = await decodeImage(it.file);
          try {
            const c = await p.render(d.frames[0].bitmap, s, { preview: false, scale: 1, item: it });
            const fmt = resolveFormat(output.out, it.format);
            const blob = await encodeCanvas(c, fmt, { quality: output.quality, background: p.background?.(s) });
            const name = `${p.outName ? p.outName(baseName(it.file.name), s, k + 1) : baseName(it.file.name)}.${fmt}`;
            files.push({ name, blob });
            setDone((prev) => ({ ...prev, [it.id]: { size: blob.size, dims: `${c.width}×${c.height}` } }));
          } finally {
            closeDecoded(d);
          }
        }
        return files;
      },
      { zipName: p.zipName ?? 'images.zip', title: (f) => (f.length > 1 ? `${f.length} images saved as a ZIP` : 'Image saved') },
    );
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
          {(p.formats?.length ?? 2) > 1 && <OutputField value={output} onChange={setOutput} choices={p.formats} input={imgs.items[0]?.format} />}
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2">
          <strong className="text-ink">{imgs.items.length} image{imgs.items.length === 1 ? '' : 's'}</strong> · {formatBytes(imgs.items.reduce((n, i) => n + i.file.size, 0))}
        </p>
        <button type="button" className="btn btn-ghost" onClick={() => { imgs.clear(); runner.reset(); }}>Remove all</button>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
        {imgs.items.map((it) => (
          <li key={it.id} data-item={it.file.name} className="card flex flex-col overflow-hidden">
            <div className="flex aspect-[4/3] items-center justify-center bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:14px_14px] p-2">
              {it.state === 'ready' ? <Thumb item={it} s={s} render={p.render} /> : it.state === 'reading' ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" /> : <span className="text-muted"><Icon d={icons.file} size={22} /></span>}
            </div>
            <div className="flex items-start gap-1 p-2">
              <div className="min-w-0 flex-1">
                <p data-name className="m-0 truncate text-[13px] font-medium" title={it.file.name}>{it.file.name}</p>
                <p className="m-0 text-[11px] text-muted">
                  {it.state === 'error' ? <span className="text-danger">{it.error}</span> : `${IN_LABEL[it.format]} · ${it.width}×${it.height} · ${formatBytes(it.file.size)}`}
                </p>
                {done[it.id] ? (
                  <p className="m-0 text-[11px] font-semibold text-accent-strong">→ {done[it.id].dims} · {formatBytes(done[it.id].size)}</p>
                ) : (
                  it.state === 'ready' && p.describe?.(it, s) && <p className="m-0 text-[11px] text-ink2">{p.describe(it, s)}</p>
                )}
              </div>
              <button type="button" className="icon-quiet h-7 w-7 flex-none" aria-label={`Remove ${it.file.name}`} onClick={() => imgs.remove(it.id)}><Icon d={icons.trash} size={14} /></button>
            </div>
          </li>
        ))}
      </ul>
    </ToolLayout>
  );
}

/** The small picture with the change applied, redrawn when settings change. */
function Thumb<S>({ item, s, render }: { item: ImageItem; s: S; render: Props<S & object>['render'] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    let live = true;
    fetch(item.thumb).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((b) => live && setBmp(b));
    return () => {
      live = false;
    };
  }, [item.thumb]);
  useEffect(() => {
    if (!bmp) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const c = await render(bmp, s as S & object, { preview: true, scale: bmp.width / item.width, item });
        const el = ref.current;
        if (!live || !el) return;
        el.width = c.width;
        el.height = c.height;
        el.getContext('2d')!.drawImage(c, 0, 0);
      } catch (e) {
        console.error(e);
      }
    }, 60);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [bmp, s, render, item]);
  return <canvas ref={ref} className="max-h-full max-w-full object-contain" aria-label={`${item.file.name} preview`} />;
}
