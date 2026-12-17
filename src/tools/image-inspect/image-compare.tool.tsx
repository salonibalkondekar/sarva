import { useEffect, useMemo, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner } from '../../ui/run.tsx';
import { ColorField, Icon, icons, Slider } from '../../ui/fields.tsx';
import { useImages, type ImageItem } from '../../ui/image/useImages.tsx';
import { IMAGE_ACCEPT } from '../../lib/image/formats.ts';
import { baseName } from '../../lib/format.ts';
import { useBitmaps } from '../image-combine/common.tsx';

type Mode = 'slider' | 'side' | 'diff';
type Zoom = 0 | 1 | 2;
const MAX_PX = 16e6;

/** Both pictures at A's size (B scaled to fit), capped for speed. */
function prepare(a: ImageBitmap, b: ImageBitmap) {
  const s = Math.min(1, Math.sqrt(MAX_PX / (a.width * a.height)));
  const w = Math.max(1, Math.round(a.width * s));
  const h = Math.max(1, Math.round(a.height * s));
  const draw = (bm: ImageBitmap) => {
    const c = new OffscreenCanvas(w, h);
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(bm, 0, 0, w, h);
    return c;
  };
  return { w, h, scale: s, A: draw(a), B: draw(b) };
}

function diff(A: OffscreenCanvas, B: OffscreenCanvas, tol: number, colour: string) {
  const w = A.width, h = A.height;
  const da = A.getContext('2d')!.getImageData(0, 0, w, h).data;
  const db = B.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = new ImageData(w, h);
  const o = out.data;
  const cr = parseInt(colour.slice(1, 3), 16), cg = parseInt(colour.slice(3, 5), 16), cb = parseInt(colour.slice(5, 7), 16);
  let n = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]), Math.abs(da[i + 3] - db[i + 3]));
    if (d > tol) {
      n++;
      o[i] = cr; o[i + 1] = cg; o[i + 2] = cb; o[i + 3] = 255;
    } else {
      const g = (da[i] * 0.3 + da[i + 1] * 0.59 + da[i + 2] * 0.11) * 0.35 + 165;
      o[i] = o[i + 1] = o[i + 2] = g; o[i + 3] = 255;
    }
  }
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.putImageData(out, 0, 0);
  return { canvas: c, share: n / (w * h), count: n };
}

function Paint({ src, label, className, style }: { src: OffscreenCanvas | null; label: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    el.width = src.width;
    el.height = src.height;
    const g = el.getContext('2d')!;
    g.clearRect(0, 0, el.width, el.height);
    g.drawImage(src, 0, 0);
  }, [src]);
  return <canvas ref={ref} role="img" aria-label={label} className={className} style={style} />;
}

function Slot({ name, item, onPick, onRemove }: { name: string; item?: ImageItem; onPick: () => void; onRemove: () => void }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-line p-2" data-slot={name}>
      <span className="flex h-6 w-6 flex-none items-center justify-center rounded bg-accent text-xs font-bold text-on-accent">{name}</span>
      {item ? (
        <>
          <span className="flex h-9 w-9 flex-none items-center justify-center overflow-hidden rounded bg-surface2">{item.thumb && <img src={item.thumb} alt="" className="max-h-full max-w-full" />}</span>
          <span className="min-w-0 flex-1 text-[13px]">
            <span className="block truncate font-medium">{item.file.name}</span>
            <span className="text-xs text-muted">{item.state === 'error' ? item.error : `${item.width} × ${item.height} px`}</span>
          </span>
          <button type="button" className="icon-quiet h-7 w-7" aria-label={`Remove ${name}`} onClick={onRemove}><Icon d={icons.x} size={14} /></button>
        </>
      ) : (
        <button type="button" className="btn btn-ghost flex-1" onClick={onPick}>Choose image {name}</button>
      )}
    </div>
  );
}

export default function ImageCompare() {
  const imgs = useImages();
  const bitmaps = useBitmaps(imgs.items);
  const runner = useRunner();
  const [a, b] = imgs.items;
  const ba = a && bitmaps.get(a.id);
  const bb = b && bitmaps.get(b.id);
  const [mode, setMode] = useState<Mode>('slider');
  const [zoom, setZoom] = useState<Zoom>(0);
  const [pos, setPos] = useState(50);
  const [tol, setTol] = useState(16);
  const [colour, setColour] = useState('#e11d48');
  const intake = useFileIntake((f) => add(f), imgs.items.length > 0);
  const panes = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const syncing = useRef(false);

  // Only two images: a new drop fills the empty slot, or replaces B.
  function add(files: File[]) {
    const have = imgs.current();
    const room = 2 - have.length;
    if (room < files.length) {
      const drop = have.slice(Math.max(0, 2 - files.length)).map((i) => i.id);
      drop.forEach((id) => imgs.remove(id));
    }
    imgs.add(files.slice(0, 2));
  }

  const prep = useMemo(() => (ba && bb ? prepare(ba, bb) : null), [ba, bb]);
  const result = useMemo(() => (prep ? diff(prep.A, prep.B, tol, colour) : null), [prep, tol, colour]);

  if (!imgs.items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop two images to compare" hint="Slide between them, put them side by side, or see exactly which pixels differ." accept={IMAGE_ACCEPT} onFiles={add} />
      </div>
    );
  }

  const sized = zoom === 0 ? 'max-w-full max-h-[68vh]' : '';
  const zstyle = (src: OffscreenCanvas | null): React.CSSProperties => (zoom && src ? { width: src.width * zoom, maxWidth: 'none', imageRendering: zoom === 2 ? 'pixelated' : 'auto' } : {});
  const onScroll = (i: number) => () => {
    if (syncing.current) return;
    const from = panes[i].current, to = panes[1 - i].current;
    if (!from || !to) return;
    syncing.current = true;
    to.scrollLeft = from.scrollLeft;
    to.scrollTop = from.scrollTop;
    requestAnimationFrame(() => (syncing.current = false));
  };
  const box = 'flex min-h-[300px] flex-1 overflow-auto rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px] p-3';
  const mismatch = a && b && a.state === 'ready' && b.state === 'ready' && (a.width !== b.width || a.height !== b.height);

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to compare"
      mainLabel="Compare"
      actions={
        <>
          <AddButton label="Add image" onClick={intake.open} />
          <PrimaryButton
            label="Save difference"
            disabled={!result}
            onClick={() => runner.run(async () => ({ name: `${baseName(a!.file.name)} vs ${baseName(b!.file.name)} (difference).png`, blob: await result!.canvas.convertToBlob({ type: 'image/png' }) }), { title: () => 'Difference image saved' })}
          />
        </>
      }
      panelTitle="Compare"
      panel={
        <>
          <Segmented<Mode> label="View" name="mode" value={mode} onChange={setMode} options={[{ value: 'slider', label: 'Slider' }, { value: 'side', label: 'Side by side' }, { value: 'diff', label: 'Difference' }]} />
          <Segmented<Zoom> label="Zoom" name="zoom" value={zoom} onChange={setZoom} options={[{ value: 0, label: 'Fit' }, { value: 1, label: '100%' }, { value: 2, label: '200%' }]} />
          <Slider label="Tolerance" value={tol} min={0} max={128} onChange={setTol} format={(v) => (v ? String(v) : 'Exact')} />
          <ColorField label="Highlight" value={colour} onChange={setColour} />
          {result && (
            <p className="m-0 rounded-lg border border-line p-2.5 text-[13px]" data-diff={result.share.toFixed(6)}>
              {result.count === 0 ? <strong>No pixels differ.</strong> : <><strong>{result.share < 0.0001 ? '< 0.01' : (result.share * 100).toFixed(2)}%</strong> of pixels differ ({result.count.toLocaleString()})</>}
              {prep && prep.scale < 1 && <span className="block text-xs text-muted">Measured at {prep.w} × {prep.h} px.</span>}
            </p>
          )}
          {mismatch && <p className="m-0 text-xs text-ink2" data-mismatch>B is {b.width} × {b.height} px, so it is stretched to A's size ({a.width} × {a.height}).</p>}
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Slot name="A" item={a} onPick={intake.open} onRemove={() => a && imgs.remove(a.id)} />
        <button type="button" className="btn btn-ghost h-9 self-center px-2.5" aria-label="Swap A and B" title="Swap A and B" disabled={!b} onClick={() => imgs.move(1, 0)}>⇄</button>
        <Slot name="B" item={b} onPick={intake.open} onRemove={() => b && imgs.remove(b.id)} />
      </div>
      {!prep ? (
        <div className={`${box} items-center justify-center`}><p className="m-0 text-sm text-muted">{imgs.reading || (a && !ba) || (b && !bb) ? 'Opening…' : 'Add a second image to compare.'}</p></div>
      ) : mode === 'side' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
          {[prep.A, prep.B].map((src, i) => (
            <div key={i} ref={panes[i]} onScroll={onScroll(i)} className={`${box} ${zoom ? '' : 'items-center justify-center'}`}>
              <Paint src={src} label={`Image ${i ? 'B' : 'A'}`} className={`block ${sized}`} style={zstyle(src)} />
            </div>
          ))}
        </div>
      ) : mode === 'diff' ? (
        <div className={`${box} ${zoom ? '' : 'items-center justify-center'}`}>
          <Paint src={result!.canvas} label="Difference" className={`block ${sized}`} style={zstyle(result!.canvas)} />
        </div>
      ) : (
        <div className={`${box} ${zoom ? '' : 'items-center justify-center'}`}>
          <div className="relative m-auto inline-block select-none" style={zoom ? { width: prep.w * zoom } : undefined}>
            <Paint src={prep.A} label="Image A" className={`block ${sized}`} style={zstyle(prep.A)} />
            <Paint src={prep.B} label="Image B" className="absolute inset-0 block h-full w-full" style={{ clipPath: `inset(0 0 0 ${pos}%)`, imageRendering: zoom === 2 ? 'pixelated' : 'auto' }} />
            <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.35)]" style={{ left: `${pos}%` }} />
            <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-1.5 text-xs font-bold text-white">A</span>
            <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-1.5 text-xs font-bold text-white">B</span>
            <input type="range" min={0} max={100} step={0.1} value={pos} aria-label="Divider position" onChange={(e) => setPos(Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
          </div>
        </div>
      )}
    </ToolLayout>
  );
}
