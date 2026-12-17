import { useEffect, useMemo, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import Segmented from '../../ui/Segmented.tsx';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import { useImages } from '../../ui/image/useImages.tsx';
import { defaultOutput, OutputField, type OutputState } from '../../ui/image/OutputField.tsx';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { encodeCanvas } from '../../lib/image/convert.ts';
import { ctx2d, makeCanvas, toCanvas } from '../../lib/image/canvas.ts';
import { IMAGE_ACCEPT, IN_LABEL } from '../../lib/image/formats.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { blurChannel, Stage, type StagePoint } from './shared.tsx';
import { segment, upscaleMask } from './segment.ts';

const WORK_MAX = 1600;

interface Stroke {
  mode: 'erase' | 'restore';
  size: number; // fraction of the image's longer side
  points: StagePoint[];
}


function refine(alpha: Float32Array, w: number, h: number, edge: number, feather: number): OffscreenCanvas {
  const a = alpha.slice();
  // edge 0..100: higher = sharper cut-out.
  const k = 1 + (edge / 100) * 12;
  for (let i = 0; i < a.length; i += 1) a[i] = Math.min(1, Math.max(0, (a[i] - 0.5) * k + 0.5));
  if (feather) blurChannel(a, w, h, (feather / 10) * Math.max(w, h) / 400, 2);
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  const img = g.createImageData(w, h);
  for (let p = 0; p < a.length; p += 1) {
    img.data[p * 4] = 255;
    img.data[p * 4 + 1] = 255;
    img.data[p * 4 + 2] = 255;
    img.data[p * 4 + 3] = Math.round(a[p] * 255);
  }
  g.putImageData(img, 0, 0);
  return c;
}

function drawStroke(g: OffscreenCanvasRenderingContext2D, s: Stroke, w: number, h: number) {
  g.save();
  g.globalCompositeOperation = s.mode === 'erase' ? 'destination-out' : 'source-over';
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = s.size * Math.max(w, h);
  if (s.points.length === 1) {
    g.beginPath();
    g.arc(s.points[0].x * w, s.points[0].y * h, g.lineWidth / 2, 0, Math.PI * 2);
    g.fill();
  } else {
    g.beginPath();
    s.points.forEach((p, i) => (i ? g.lineTo(p.x * w, p.y * h) : g.moveTo(p.x * w, p.y * h)));
    g.stroke();
  }
  g.restore();
}

export default function RemoveBackground() {
  const imgs = useImages({ single: true });
  const item = imgs.items[0];
  if (!item || item.state === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop a photo to remove its background" hint="People, pets, products, anything. An AI model finds the subject on your device." accept={IMAGE_ACCEPT} multiple={false} onFiles={imgs.add} />
        {item?.error && <p role="alert" className="m-0 text-sm text-danger">{item.error}</p>}
      </div>
    );
  }
  if (item.state === 'reading') return <p role="status" className="p-6 text-sm text-ink2">Opening {item.file.name}…</p>;
  return <Workspace key={item.id} item={item} replace={imgs.add} clear={imgs.clear} />;
}

function Workspace({ item, replace, clear }: { item: NonNullable<ReturnType<typeof useImages>['items'][0]>; replace: (f: File[]) => void; clear: () => void }) {
  const runner = useRunner();
  const [full, setFull] = useState<ImageBitmap | null>(null);
  const [work, setWork] = useState<OffscreenCanvas | null>(null);
  const [alpha, setAlpha] = useState<Float32Array | null>(null);
  const [status, setStatus] = useState('Opening…');
  const [error, setError] = useState('');
  const [edge, setEdge] = useState(35);
  const [feather, setFeather] = useState(2);
  const [brush, setBrush] = useState<'off' | 'erase' | 'restore'>('off');
  const [brushSize, setBrushSize] = useState(4);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [bg, setBg] = useState<'none' | 'color' | 'image'>('none');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [bgImage, setBgImage] = useState<ImageBitmap | null>(null);
  const [output, setOutput] = useState<OutputState>({ ...defaultOutput, out: 'png' });
  const [showOriginal, setShowOriginal] = useState(false);
  const [preview, setPreview] = useState<OffscreenCanvas | null>(null);
  const [hover, setHover] = useState<StagePoint | null>(null);
  const live = useRef<Stroke | null>(null);
  const finalMask = useRef<OffscreenCanvas | null>(null);
  useResetOn(runner, [edge, feather, strokes, bg, bgColor, bgImage, output]);

  // Open the image and run the model once.
  useEffect(() => {
    let on = true;
    (async () => {
      const d = await decodeImage(item.file);
      const b = d.frames[0].bitmap;
      d.frames.slice(1).forEach((f) => f.bitmap.close());
      const k = Math.min(1, WORK_MAX / Math.max(b.width, b.height));
      const wc = toCanvas(b, Math.round(b.width * k), Math.round(b.height * k));
      if (!on) return closeDecoded(d);
      setFull(b);
      setWork(wc);
      const { mask } = await segment(wc, (t) => on && setStatus(t));
      if (!on) return;
      setAlpha(upscaleMask(mask, wc.width, wc.height));
      setStatus('');
    })().catch((e) => on && setError(e instanceof Error ? e.message : 'The background could not be removed.'));
    return () => {
      on = false;
    };
  }, [item]);

  const modelMask = useMemo(() => (alpha && work ? refine(alpha, work.width, work.height, edge, feather) : null), [alpha, work, edge, feather]);

  const composite = (mask: OffscreenCanvas, src: CanvasImageSource, w: number, h: number) => {
    const c = makeCanvas(w, h);
    const g = ctx2d(c);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0, w, h);
    g.globalCompositeOperation = 'destination-over';
    if (bg === 'color') {
      g.fillStyle = bgColor;
      g.fillRect(0, 0, w, h);
    } else if (bg === 'image' && bgImage) {
      const s = Math.max(w / bgImage.width, h / bgImage.height);
      g.drawImage(bgImage, (w - bgImage.width * s) / 2, (h - bgImage.height * s) / 2, bgImage.width * s, bgImage.height * s);
    }
    return c;
  };

  const rebuild = () => {
    if (!modelMask || !work) return;
    const m = toCanvas(modelMask);
    const g = ctx2d(m);
    for (const s of strokes) drawStroke(g, s, m.width, m.height);
    if (live.current) drawStroke(g, live.current, m.width, m.height);
    finalMask.current = m;
    setPreview(composite(m, work, work.width, work.height));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(rebuild, [modelMask, strokes, bg, bgColor, bgImage]);

  const save = () => {
    if (!finalMask.current || !full) return;
    const fmt = output.out === 'same' ? 'png' : output.out;
    runner.run(async (progress) => {
      progress('Making the full-size image…');
      const c = composite(finalMask.current!, full, full.width, full.height);
      const blob = await encodeCanvas(c, fmt, { quality: output.quality });
      return { name: `${baseName(item.file.name)} (no background).${fmt}`, blob };
    }, { title: () => 'Image saved' });
  };

  const brushing = brush !== 'off' && !!modelMask;
  return (
    <ToolLayout
      onFiles={replace}
      overlayText="Drop to use this photo instead"
      mainLabel="Image"
      actions={<PrimaryButton label="Save image" busy={!!runner.busy} disabled={!modelMask} onClick={save} />}
      panelTitle="Options"
      panel={
        <>
          {status && !error && (
            <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-ink2">
              <span className="h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
              {status}
            </p>
          )}
          {error && <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
          <Slider label="Edge: soft ↔ sharp" value={edge} min={0} max={100} onChange={setEdge} />
          <Slider label="Feather" value={feather} min={0} max={10} onChange={setFeather} />
          <Segmented label="Touch up" name="brush" value={brush} onChange={setBrush} options={[{ value: 'off', label: 'Off' }, { value: 'erase', label: 'Erase' }, { value: 'restore', label: 'Restore' }]} />
          {brush !== 'off' && <Slider label="Brush size" value={brushSize} min={1} max={20} onChange={setBrushSize} />}
          {strokes.length > 0 && (
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost flex-1" onClick={() => setStrokes((s) => s.slice(0, -1))}>Undo stroke</button>
              <button type="button" className="btn btn-ghost flex-1" onClick={() => setStrokes([])}>Clear touch-ups</button>
            </div>
          )}
          <Segmented label="Background" name="bg" value={bg} onChange={setBg} options={[{ value: 'none', label: 'Clear' }, { value: 'color', label: 'Colour' }, { value: 'image', label: 'Picture' }]} />
          {bg === 'color' && <ColorField label="Colour" value={bgColor} onChange={setBgColor} />}
          {bg === 'image' && (
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
              Background picture
              <input
                type="file"
                accept={IMAGE_ACCEPT}
                className="text-[13px]"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const d = await decodeImage(f);
                  setBgImage(d.frames[0].bitmap);
                }}
              />
            </label>
          )}
          <OutputField value={output} onChange={setOutput} choices={bg === 'none' ? ['png', 'webp'] : ['png', 'webp', 'jpg']} />
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink">{item.file.name}</strong>
          {IN_LABEL[item.format]} · {item.width}×{item.height} · {formatBytes(item.file.size)}
        </p>
        <button type="button" className="btn btn-ghost" onPointerDown={() => setShowOriginal(true)} onPointerUp={() => setShowOriginal(false)} onPointerLeave={() => setShowOriginal(false)}>Hold to compare</button>
        <button type="button" className="btn btn-ghost" onClick={clear}>Change image</button>
      </div>
      <Stage
        canvas={showOriginal ? work : (preview ?? work)}
        cursor={brushing ? 'none' : undefined}
        label="Result"
        onPointerDown={(p) => {
          if (!brushing) return;
          live.current = { mode: brush as Stroke['mode'], size: brushSize / 200, points: [p] };
          rebuild();
        }}
        onPointerMove={(p) => {
          setHover(brushing ? p : null);
          if (!live.current) return;
          live.current.points.push(p);
          rebuild();
        }}
        onPointerUp={() => {
          if (!live.current) return;
          const s = live.current;
          live.current = null;
          setStrokes((prev) => [...prev, s]);
        }}
      >
        {brushing && hover && work && (
          <span
            className="pointer-events-none absolute rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
            style={{
              left: `${hover.x * 100}%`,
              top: `${hover.y * 100}%`,
              width: `${((brushSize / 200) * Math.max(work.width, work.height) / work.width) * 100}%`,
              aspectRatio: '1',
              transform: 'translate(-50%, -50%)',
            }}
          />
        )}
      </Stage>
    </ToolLayout>
  );
}
