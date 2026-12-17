import { useEffect, useRef, useState } from 'react';
import SingleImageTool, { type ImgCtx, type RenderInfo } from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import { TextIn } from '../../ui/calc/kit.tsx';
import { ctx2d, makeCanvas, toCanvas } from '../../lib/image/canvas.ts';
import type { AnyCanvas } from '../../lib/image/convert.ts';
import CropBox, { startRect } from '../image-edit-size/CropBox.tsx';
import type { Rect } from '../image-edit-size/ops.ts';
import { segment, upscaleMask } from '../image-edit/segment.ts';

type Back = 'photo' | 'color' | 'gradient';
interface S {
  rect: Rect | null;
  back: Back;
  c1: string;
  c2: string;
  ring: 'none' | 'color' | 'gradient';
  r1: string;
  r2: string;
  ringW: number;
  badge: string;
  badgeColor: string;
  shape: 'circle' | 'square';
  size: number;
}

/** The person cut out of the photo, at working size, once per picture. */
let cut: { src: ImageBitmap; canvas: OffscreenCanvas } | null = null;

function grad(g: OffscreenCanvasRenderingContext2D, n: number, a: string, b: string) {
  const gr = g.createLinearGradient(0, 0, n, n);
  gr.addColorStop(0, a);
  gr.addColorStop(1, b);
  return gr;
}

export function drawAvatar(src: CanvasImageSource & { width: number; height: number }, full: { width: number }, s: S, n: number): OffscreenCanvas {
  const c = makeCanvas(n, n);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  const r = s.rect ?? startRect(full.width, (full.width * src.height) / src.width, 1);
  const k = src.width / full.width;
  const ringW = s.ring === 'none' ? 0 : (n * s.ringW) / 100;
  if (s.shape === 'circle') {
    g.beginPath();
    g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
    g.clip();
  }
  const useCut = s.back !== 'photo' && cut;
  if (s.back !== 'photo') {
    g.fillStyle = s.back === 'gradient' ? grad(g, n, s.c1, s.c2) : s.c1;
    g.fillRect(0, 0, n, n);
  }
  const img = useCut ? cut!.canvas : src;
  const kk = useCut ? cut!.canvas.width / full.width : k;
  // Leave the ring's width around the photo so it isn't hidden under it.
  const inset = ringW * 0.9;
  g.save();
  if (ringW && s.shape === 'circle') {
    g.beginPath();
    g.arc(n / 2, n / 2, n / 2 - inset, 0, Math.PI * 2);
    g.clip();
  }
  g.drawImage(img, r.x * kk, r.y * kk, r.w * kk, r.h * kk, inset, inset, n - inset * 2, n - inset * 2);
  g.restore();
  if (ringW) {
    g.lineWidth = ringW;
    g.strokeStyle = s.ring === 'gradient' ? grad(g, n, s.r1, s.r2) : s.r1;
    if (s.shape === 'circle') {
      g.beginPath();
      g.arc(n / 2, n / 2, n / 2 - ringW / 2, 0, Math.PI * 2);
      g.stroke();
    } else g.strokeRect(ringW / 2, ringW / 2, n - ringW, n - ringW);
  }
  const text = s.badge.trim().toUpperCase();
  if (text) {
    // A band round the bottom with the words following the curve.
    const bw = n * 0.105;
    const rad = n / 2 - bw / 2;
    const fs = bw * 0.52;
    g.font = `700 ${fs}px "Inter Variable", system-ui, sans-serif`;
    const chars = [...text];
    const widths = chars.map((ch) => g.measureText(ch).width + fs * 0.12);
    const total = widths.reduce((a, b) => a + b, 0);
    const span = Math.min(Math.PI * 1.1, total / rad + 0.5);
    const mid = Math.PI / 2;
    g.lineWidth = bw;
    g.lineCap = 'round';
    g.strokeStyle = s.badgeColor;
    g.beginPath();
    g.arc(n / 2, n / 2, rad, mid + span / 2, mid - span / 2, true);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let a = mid + total / rad / 2;
    chars.forEach((ch, i) => {
      const step = widths[i] / rad;
      a -= step / 2;
      g.save();
      g.translate(n / 2 + Math.cos(a) * rad, n / 2 + Math.sin(a) * rad);
      g.rotate(a - Math.PI / 2);
      g.fillText(ch, 0, 0);
      g.restore();
      a -= step / 2;
    });
  }
  return c;
}

function render(src: ImageBitmap, s: S, info: RenderInfo): AnyCanvas {
  const full = { width: Math.round(src.width / info.scale) };
  return drawAvatar(src, full, s, info.preview ? 480 : s.size);
}

function Main({ c }: { c: ImgCtx<S> }) {
  const { bitmap, s, set } = c;
  const [status, setStatus] = useState('');
  const sizes = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!s.rect) set({ rect: startRect(bitmap.width, bitmap.height, 1) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.rect]);
  // Cut the person out the first time a plain background is chosen.
  useEffect(() => {
    if (s.back === 'photo' || cut?.src === bitmap) return;
    let on = true;
    (async () => {
      setStatus('Finding the person in the photo…');
      const k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const work = toCanvas(bitmap, Math.round(bitmap.width * k), Math.round(bitmap.height * k));
      const { mask } = await segment(work, (t) => on && setStatus(t));
      if (!on) return;
      const a = upscaleMask(mask, work.width, work.height);
      const g = ctx2d(work);
      const d = g.getImageData(0, 0, work.width, work.height);
      for (let i = 0; i < a.length; i++) d.data[i * 4 + 3] = Math.round(d.data[i * 4 + 3] * Math.min(1, Math.max(0, (a[i] - 0.1) / 0.8)));
      g.putImageData(d, 0, 0);
      cut = { src: bitmap, canvas: work };
      setStatus('');
      set({ back: s.back });
    })().catch((e) => on && setStatus(e instanceof Error ? e.message : 'The background couldn’t be removed.'));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.back, bitmap]);
  // Small copies, as the apps show them.
  useEffect(() => {
    const host = sizes.current;
    if (!host || !c.preview) return;
    host.querySelectorAll('canvas').forEach((el) => {
      const px = Number(el.dataset.px);
      const r = window.devicePixelRatio || 1;
      el.width = px * r;
      el.height = px * r;
      const g = el.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(c.preview as CanvasImageSource, 0, 0, el.width, el.height);
    });
  }, [c.preview]);
  if (!s.rect) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      <div className="min-w-0 flex-1">
        <CropBox image={bitmap} rect={s.rect} ratio={1} circle={s.shape === 'circle'} onChange={(rect) => set({ rect })} />
      </div>
      <div className="flex flex-none flex-col items-center gap-3 lg:w-64">
        <div className="rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:16px_16px] p-3">
          <Big canvas={c.preview} />
        </div>
        {status && (
          <p className="m-0 text-center text-[12.5px] text-ink2" role="status" data-status>
            {status}
          </p>
        )}
        <div ref={sizes} className="flex items-end gap-3" data-small-sizes>
          {[96, 48, 32].map((px) => (
            <figure key={px} className="m-0 flex flex-col items-center gap-1">
              <canvas data-px={px} style={{ width: px, height: px }} className={s.shape === 'circle' ? 'rounded-full' : 'rounded'} />
              <figcaption className="text-[11px] text-muted">{px}px</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

function Big({ canvas }: { canvas: AnyCanvas | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canvas) return;
    el.width = canvas.width;
    el.height = canvas.height;
    el.getContext('2d')!.drawImage(canvas, 0, 0);
  }, [canvas]);
  return <canvas ref={ref} data-preview aria-label="Result" className="block h-52 w-52" />;
}

function Panel({ c }: { c: ImgCtx<S> }) {
  const { s, set } = c;
  return (
    <>
      <Segmented label="Background" name="pp-back" value={s.back} onChange={(back) => set({ back })} options={[{ value: 'photo', label: 'Keep it' }, { value: 'color', label: 'Colour' }, { value: 'gradient', label: 'Gradient' }]} />
      {s.back !== 'photo' && <ColorField label={s.back === 'gradient' ? 'From' : 'Colour'} value={s.c1} onChange={(c1) => set({ c1 })} />}
      {s.back === 'gradient' && <ColorField label="To" value={s.c2} onChange={(c2) => set({ c2 })} />}
      <Segmented label="Ring" name="pp-ring" value={s.ring} onChange={(ring) => set({ ring })} options={[{ value: 'none', label: 'None' }, { value: 'color', label: 'Colour' }, { value: 'gradient', label: 'Gradient' }]} />
      {s.ring !== 'none' && (
        <>
          <ColorField label={s.ring === 'gradient' ? 'Ring from' : 'Ring colour'} value={s.r1} onChange={(r1) => set({ r1 })} />
          {s.ring === 'gradient' && <ColorField label="Ring to" value={s.r2} onChange={(r2) => set({ r2 })} />}
          <Slider label="Ring width" value={s.ringW} onChange={(ringW) => set({ ringW })} min={1} max={12} format={(v) => `${v}%`} />
        </>
      )}
      {s.shape === 'circle' && <TextIn label="Words round the edge" value={s.badge} onChange={(badge) => set({ badge })} placeholder="e.g. Hiring, Available" />}
      {s.badge.trim() && s.shape === 'circle' && <ColorField label="Band colour" value={s.badgeColor} onChange={(badgeColor) => set({ badgeColor })} />}
      <Segmented label="Shape" name="pp-shape" value={s.shape} onChange={(shape) => set({ shape })} options={[{ value: 'circle', label: 'Circle' }, { value: 'square', label: 'Square' }]} />
      <Segmented label="Size" name="pp-size" value={s.size} onChange={(size) => set({ size })} options={[{ value: 400, label: '400' }, { value: 800, label: '800' }, { value: 1080, label: '1080' }]} />
    </>
  );
}

export default function ProfilePictureMaker() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop a photo of yourself"
      dropHint="It never leaves your device. Removing the background runs on your computer too."
      initial={{ rect: null, back: 'photo', c1: '#e0f2f1', c2: '#99f6e4', ring: 'none', r1: '#0f766e', r2: '#7c3aed', ringW: 4, badge: '', badgeColor: '#0f766e', shape: 'circle', size: 800 }}
      formats={['png', 'jpg']}
      defaultFormat="png"
      render={render}
      outName={(b, s) => `${b} profile ${s.size}`}
      main={(c) => <Main c={c} />}
      panel={(c) => <Panel c={c} />}
      action="Save picture"
    />
  );
}
