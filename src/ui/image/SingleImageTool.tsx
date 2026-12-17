import { useEffect, useRef, useState, type ReactNode } from 'react';
import Dropzone from '../Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../ToolLayout.tsx';
import { useRunner, useResetOn, type Runner } from '../run.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas, type AnyCanvas } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT, IN_LABEL, type InFormat, type OutFormat } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { useImages, type ImageItem } from './useImages.tsx';
import { defaultOutput, OutputField, resolveFormat, type OutChoice, type OutputState } from './OutputField.tsx';

export interface RenderInfo {
  /** True while drawing the on-screen preview (smaller than the real image). */
  preview: boolean;
  /** Preview size ÷ real size. Multiply pixel amounts (blur radius, borders…) by this. */
  scale: number;
}

export interface ImgCtx<S> {
  item: ImageItem;
  /** The full-size picture. */
  bitmap: ImageBitmap;
  s: S;
  set: (patch: Partial<S>) => void;
  runner: Runner;
  output: OutputState;
  /** The latest preview, for tools that draw their own main area. */
  preview: AnyCanvas | null;
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  action?: string;
  initial: S;
  panel?: (c: ImgCtx<S>) => ReactNode;
  /** Draws the result. Called small for the preview and full-size when saving. */
  render: (src: ImageBitmap, s: S, info: RenderInfo) => AnyCanvas | Promise<AnyCanvas>;
  /** Formats offered under "Save as"; a single value fixes the format and hides the picker. */
  formats?: OutChoice[];
  defaultFormat?: OutChoice;
  /** Name of the saved file, without extension. */
  outName?: (base: string, s: S) => string;
  /** Replaces the preview area (e.g. a cropper with handles). */
  main?: (c: ImgCtx<S>) => ReactNode;
  /** Largest side of the preview in pixels. */
  previewSize?: number;
  /** Background behind see-through parts when saving formats that have none. */
  background?: (s: S) => string | null;
  wide?: boolean;
}

/** One image in, one image out, with a live preview. */
export default function SingleImageTool<S extends object>(p: Props<S>) {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint} accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm font-medium text-danger">{item.file.name}: {item.error}</p>}
      </div>
    );
  }
  if (item.state === 'reading') return <Loading name={item.file.name} />;
  return <Workspace key={item.id} p={p} item={item} replace={imgs.add} clear={imgs.clear} />;
}

function Loading({ name }: { name: string }) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
        Opening {name}…
      </p>
    </div>
  );
}

function Workspace<S extends object>({ p, item, replace, clear }: { p: Props<S>; item: ImageItem; replace: (f: File[]) => void; clear: () => void }) {
  const [s, setS] = useState<S>(p.initial);
  const [output, setOutput] = useState<OutputState>({ ...defaultOutput, out: p.defaultFormat ?? (p.formats?.length === 1 ? p.formats[0] : 'same') });
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [small, setSmall] = useState<ImageBitmap | null>(null);
  const [preview, setPreview] = useState<AnyCanvas | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [loadError, setLoadError] = useState('');
  const runner = useRunner();
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  useResetOn(runner, [s, output]);

  useEffect(() => {
    let live = true;
    decodeImage(item.file)
      .then(async (d) => {
        const b = d.frames[0].bitmap;
        d.frames.slice(1).forEach((f) => f.bitmap.close());
        const max = p.previewSize ?? 1400;
        const k = Math.min(1, max / Math.max(b.width, b.height));
        const sm = k < 1 ? await createImageBitmap(b, { resizeWidth: Math.round(b.width * k), resizeHeight: Math.round(b.height * k), resizeQuality: 'high' }) : b;
        if (!live) return closeDecoded(d);
        setBitmap(b);
        setSmall(sm);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not open this image.'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  // Redraw the preview shortly after the last change.
  const seq = useRef(0);
  useEffect(() => {
    if (!small || !bitmap) return;
    const id = (seq.current += 1);
    const t = setTimeout(async () => {
      try {
        const c = await p.render(small, s, { preview: true, scale: small.width / bitmap.width });
        if (id === seq.current) setPreview(c);
      } catch (e) {
        console.error(e);
      }
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, small, bitmap]);

  if (loadError) return <p role="alert" className="p-6 text-danger">{loadError}</p>;
  if (!bitmap) return <Loading name={item.file.name} />;

  const fmt: OutFormat = resolveFormat(output.out, item.format as InFormat);
  const ctx: ImgCtx<S> = { item, bitmap, s, set, runner, output, preview };

  const save = () => {
    let dims = '';
    runner.run(
      async (progress) => {
        progress('Drawing the full-size image…');
        const c = await p.render(bitmap, s, { preview: false, scale: 1 });
        dims = `${c.width}×${c.height}`;
        progress(`Saving as ${fmt.toUpperCase()}…`);
        const blob = await encodeCanvas(c, fmt, { quality: output.quality, background: p.background?.(s) });
        const name = `${p.outName ? p.outName(baseName(item.file.name), s) : `${baseName(item.file.name)} (edited)`}.${fmt}`;
        return { name, blob };
      },
      { title: () => 'Image saved', note: () => `${fmt.toUpperCase()} · ${dims}` },
    );
  };

  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to open this image instead"
      mainLabel="Image"
      actions={<PrimaryButton label={p.action ?? 'Save image'} busy={!!runner.busy} onClick={save} />}
      panelTitle="Options"
      panel={
        <>
          {p.panel?.(ctx)}
          {(p.formats?.length ?? 2) > 1 && <OutputField value={output} onChange={setOutput} choices={p.formats} input={item.format} />}
        </>
      }
      runner={runner}
      wide={p.wide}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 flex-none items-center justify-center overflow-hidden rounded-lg bg-surface2">
          <img src={item.thumb} alt="" className="max-h-full max-w-full" />
        </span>
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink" title={item.file.name}>{item.file.name}</strong>
          {IN_LABEL[item.format]} · {item.width}×{item.height} · {formatBytes(item.file.size)}
        </p>
        {!p.main && (
          <button
            type="button"
            className="btn btn-ghost"
            onPointerDown={() => setShowOriginal(true)}
            onPointerUp={() => setShowOriginal(false)}
            onPointerLeave={() => setShowOriginal(false)}
            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setShowOriginal(true)}
            onKeyUp={() => setShowOriginal(false)}
          >
            Hold to compare
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={clear}>Change image</button>
      </div>
      {p.main ? p.main(ctx) : <CanvasView canvas={showOriginal ? null : preview} original={small} />}
    </ToolLayout>
  );
}

/** Shows a canvas scaled to fit, on a checkerboard so transparency is visible. */
export function CanvasView({ canvas, original, label }: { canvas: AnyCanvas | null; original?: ImageBitmap | null; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    const src = canvas ?? original;
    if (!el || !src) return;
    el.width = src.width;
    el.height = src.height;
    const g = el.getContext('2d')!;
    g.clearRect(0, 0, el.width, el.height);
    g.drawImage(src, 0, 0);
  }, [canvas, original]);
  return (
    <div className="flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px] p-3">
      <canvas ref={ref} data-preview aria-label={label ?? 'Preview'} className="max-h-[70vh] max-w-full object-contain shadow-sm" style={{ imageRendering: 'auto' }} />
    </div>
  );
}
