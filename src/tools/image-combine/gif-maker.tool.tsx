import { useEffect, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import { FileInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { Check, ColorField, Icon, icons, NumberField, Slider } from '../../ui/fields.tsx';
import { takeHandoff } from '../../lib/handoff.ts';
import { decodeImage } from '../../lib/image/decode.ts';
import { encodeGifFrames } from '../../lib/image/convert.ts';
import { IMAGE_ACCEPT } from '../../lib/image/formats.ts';
import { baseName } from '../../lib/format.ts';

interface FrameItem {
  id: string;
  bitmap: ImageBitmap;
  thumb: string;
  /** Own delay in ms, or null to use the shared delay. */
  delay: number | null;
  label: string;
}

type SizeMode = 'first' | 'largest' | 'custom';
type Fit = 'contain' | 'cover';

let n = 0;

function thumbOf(b: ImageBitmap): string {
  const k = Math.min(1, 96 / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k));
  c.height = Math.max(1, Math.round(b.height * k));
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL();
}

export default function GifMaker() {
  const [frames, setFrames] = useState<FrameItem[]>([]);
  const [delay, setDelay] = useState(500);
  const [loop, setLoop] = useState(true);
  const [boomerang, setBoomerang] = useState(false);
  const [sizeMode, setSizeMode] = useState<SizeMode>('first');
  const [width, setWidth] = useState(480);
  const [fit, setFit] = useState<Fit>('contain');
  const [bg, setBg] = useState('#ffffff');
  const [playing, setPlaying] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const runner = useRunner();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number | null>(null);
  const firstName = useRef('animation');

  async function add(files: File[]) {
    setError('');
    setLoading(true);
    const fresh: FrameItem[] = [];
    for (const f of files) {
      try {
        const d = await decodeImage(f, { animation: true });
        if (!frames.length && !fresh.length) firstName.current = baseName(f.name);
        d.frames.forEach((fr, i) => {
          fresh.push({ id: `f${(n += 1)}`, bitmap: fr.bitmap, thumb: thumbOf(fr.bitmap), delay: d.frames.length > 1 ? fr.delay : null, label: d.frames.length > 1 ? `${f.name} #${i + 1}` : f.name });
        });
      } catch {
        setError(`${f.name} is not an image Sarva can read.`);
      }
    }
    setFrames((prev) => [...prev, ...fresh]);
    setLoading(false);
  }

  useEffect(() => {
    takeHandoff().then((f) => { if (f.length) add(f); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const size = (() => {
    if (!frames.length) return { w: 1, h: 1 };
    const f0 = frames[0].bitmap;
    if (sizeMode === 'largest') return { w: Math.max(...frames.map((f) => f.bitmap.width)), h: Math.max(...frames.map((f) => f.bitmap.height)) };
    if (sizeMode === 'custom') return { w: Math.max(8, Math.round(width)), h: Math.max(8, Math.round((width * f0.height) / f0.width)) };
    return { w: f0.width, h: f0.height };
  })();
  // Keep GIFs to a sensible size: very large GIFs are slow and huge.
  const k = Math.min(1, 1200 / Math.max(size.w, size.h));
  const W = Math.round(size.w * k);
  const H = Math.round(size.h * k);

  const sequence = boomerang && frames.length > 2 ? [...frames, ...frames.slice(1, -1).reverse()] : frames;
  const delayOf = (f: FrameItem) => Math.max(20, f.delay ?? delay);

  function drawFrame(f: FrameItem, c: OffscreenCanvas | HTMLCanvasElement) {
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    const b = f.bitmap;
    const s = fit === 'cover' ? Math.max(c.width / b.width, c.height / b.height) : Math.min(c.width / b.width, c.height / b.height);
    const w = b.width * s;
    const h = b.height * s;
    g.imageSmoothingQuality = 'high';
    g.drawImage(b, (c.width - w) / 2, (c.height - h) / 2, w, h);
  }

  // Preview playback.
  useEffect(() => {
    const el = canvas.current;
    if (!el || !sequence.length) return;
    el.width = W;
    el.height = H;
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      drawFrame(sequence[i % sequence.length], el);
      if (!playing) return;
      t = setTimeout(() => {
        i += 1;
        step();
      }, delayOf(sequence[i % sequence.length]));
    };
    step();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sequence.map((f) => f.id + f.delay).join(), W, H, delay, fit, bg, playing]);

  useResetOn(runner, [frames, delay, loop, boomerang, sizeMode, width, fit, bg]);
  const intake = useFileIntake(add, frames.length > 0);

  if (!frames.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop images to make a GIF" hint="Each image becomes a frame. You can also drop a GIF to change its timing." accept={IMAGE_ACCEPT} onFiles={add} />
        {loading && <p role="status" className="m-0 text-sm text-ink2">Reading…</p>}
        {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
      </div>
    );
  }

  const move = (from: number, to: number) =>
    setFrames((prev) => {
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return next;
    });
  const total = sequence.reduce((t, f) => t + delayOf(f), 0);

  const make = () => {
    if (frames.length < 2) {
      runner.setError('Add at least two frames.');
      return;
    }
    runner.run(async (progress) => {
      progress(`Drawing ${sequence.length} frames…`);
      const list = sequence.map((f) => {
        const c = new OffscreenCanvas(W, H);
        drawFrame(f, c);
        return { canvas: c, delay: delayOf(f) };
      });
      progress('Making the GIF…');
      return { name: `${firstName.current}.gif`, blob: await encodeGifFrames(list, loop) };
    });
  };

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to add frames"
      mainLabel="Frames"
      actions={
        <>
          <AddButton label="Add images" onClick={intake.open} />
          <PrimaryButton label="Make GIF" busy={!!runner.busy} onClick={make} />
        </>
      }
      panelTitle="Animation"
      panel={
        <>
          <Slider label="Time per frame" value={delay} min={20} max={3000} step={10} format={(v) => (v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${v} ms`)} onChange={setDelay} />
          {frames.some((f) => f.delay !== null) && (
            <button type="button" className="self-start border-0 bg-transparent p-0 text-sm font-medium text-accent-strong underline" onClick={() => setFrames((prev) => prev.map((f) => ({ ...f, delay: null })))}>Use this time for every frame</button>
          )}
          <Check label="Loop forever" checked={loop} onChange={setLoop} />
          <Check label="Play back and forth" checked={boomerang} onChange={setBoomerang} />
          <Segmented<SizeMode> label="Size" name="size" value={sizeMode} onChange={setSizeMode} options={[{ value: 'first', label: 'First frame' }, { value: 'largest', label: 'Largest' }, { value: 'custom', label: 'Width' }]} />
          {sizeMode === 'custom' && <NumberField label="Width" unit="px" value={width} min={8} max={1200} onChange={setWidth} />}
          <Segmented<Fit> label="Frames of other sizes" name="fit" value={fit} onChange={setFit} options={[{ value: 'contain', label: 'Fit inside' }, { value: 'cover', label: 'Fill' }]} />
          <ColorField label="Background" value={bg} onChange={setBg} />
          <p className="m-0 text-[13px] text-ink2" data-summary>{sequence.length} frames · {W}×{H} px · {(total / 1000).toFixed(1)} s</p>
        </>
      }
      runner={runner}
    >
      <FileInput intake={intake} accept={IMAGE_ACCEPT} />
      {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto text-sm text-ink2"><strong className="text-ink">{frames.length} frame{frames.length === 1 ? '' : 's'}</strong> · drag to reorder</p>
        <button type="button" className="btn btn-ghost" onClick={() => setFrames((p) => [...p].reverse())}>Reverse</button>
        <button type="button" className="btn btn-ghost" onClick={() => setFrames([])}>Remove all</button>
      </div>
      <ol className="m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1">
        {frames.map((f, i) => (
          <li
            key={f.id}
            data-frame={i + 1}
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
                move(drag.current, i);
                drag.current = i;
              }
            }}
            onDragEnd={() => (drag.current = null)}
            className="card flex w-28 flex-none cursor-grab flex-col overflow-hidden"
          >
            <div className="relative flex h-20 items-center justify-center bg-surface2 p-1">
              <img src={f.thumb} alt="" draggable={false} className="max-h-full max-w-full" />
              <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] font-bold text-white">{i + 1}</span>
            </div>
            <label className="flex items-center gap-1 px-1.5 pt-1 text-[11px] text-muted">
              <input
                className="field min-h-6 w-full min-w-0 px-1 text-[11px]"
                type="number"
                min={20}
                step={10}
                aria-label={`Time for frame ${i + 1} in ms`}
                placeholder={String(delay)}
                value={f.delay ?? ''}
                onChange={(e) => setFrames((prev) => prev.map((x) => (x.id === f.id ? { ...x, delay: e.target.value === '' ? null : Math.max(20, e.target.valueAsNumber || 20) } : x)))}
              />
              ms
            </label>
            <div className="flex items-center justify-end px-0.5">
              <button type="button" className="icon-quiet h-6 w-6" aria-label={`Move frame ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}><Icon d={icons.left} size={12} /></button>
              <button type="button" className="icon-quiet h-6 w-6" aria-label={`Move frame ${i + 1} later`} disabled={i === frames.length - 1} onClick={() => move(i, i + 1)}><Icon d={icons.right} size={12} /></button>
              <button type="button" className="icon-quiet h-6 w-6" aria-label={`Duplicate frame ${i + 1}`} onClick={() => setFrames((prev) => { const next = [...prev]; next.splice(i + 1, 0, { ...f, id: `f${(n += 1)}` }); return next; })}><Icon d={icons.copy} size={12} /></button>
              <button type="button" className="icon-quiet h-6 w-6" aria-label={`Remove frame ${i + 1}`} onClick={() => setFrames((prev) => prev.filter((x) => x.id !== f.id))}><Icon d={icons.trash} size={12} /></button>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex min-h-[280px] flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface2 p-3">
        <canvas ref={canvas} aria-label="Animation preview" className="max-h-[55vh] max-w-full shadow-sm" />
        <button type="button" className="btn btn-ghost" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
      </div>
    </ToolLayout>
  );
}
