import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas, type AnyCanvas } from '../../lib/image/canvas.ts';
import { boxBlur, Stage, useDrag } from './shared.tsx';

// ---- Settings ---------------------------------------------------------------

const ADJ = ['exposure', 'brightness', 'contrast', 'highlights', 'shadows', 'saturation', 'vibrance', 'warmth', 'tint', 'sharpness', 'vignette'] as const;
type AdjKey = (typeof ADJ)[number];
type Adj = Record<AdjKey, number>;
const ADJ_LABEL: Record<AdjKey, string> = { exposure: 'Exposure', brightness: 'Brightness', contrast: 'Contrast', highlights: 'Highlights', shadows: 'Shadows', saturation: 'Saturation', vibrance: 'Vibrance', warmth: 'Warmth', tint: 'Tint', sharpness: 'Sharpness', vignette: 'Vignette' };
const ZERO: Adj = Object.fromEntries(ADJ.map((k) => [k, 0])) as Adj;

interface Rect { x: number; y: number; w: number; h: number }
type Aspect = 'free' | 'orig' | '1' | '4:3' | '3:2' | '16:9' | '3:4' | '9:16';
interface S extends Adj {
  tab: 'adjust' | 'crop' | 'filters';
  rot: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  straighten: number;
  crop: Rect | null;
  aspect: Aspect;
  preset: string;
  amount: number;
}
const INITIAL: S = { ...ZERO, tab: 'adjust', rot: 0, flipH: false, flipV: false, straighten: 0, crop: null, aspect: 'free', preset: 'none', amount: 100 };

// ---- Filters ----------------------------------------------------------------

type Px = [number, number, number];
const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const satur = ([r, g, b]: Px, k: number): Px => { const L = luma(r, g, b); return [L + (r - L) * k, L + (g - L) * k, L + (b - L) * k]; };
const contr = ([r, g, b]: Px, k: number): Px => [(r - 128) * k + 128, (g - 128) * k + 128, (b - 128) * k + 128];
const sepia = ([r, g, b]: Px): Px => [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b];
const PRESETS: { v: string; label: string; f: (p: Px) => Px }[] = [
  { v: 'none', label: 'Original', f: (p) => p },
  { v: 'vivid', label: 'Vivid', f: (p) => contr(satur(p, 1.4), 1.08) },
  { v: 'warm', label: 'Warm', f: ([r, g, b]) => [r * 1.06 + 12, g * 1.01 + 3, b * 0.88] },
  { v: 'cool', label: 'Cool', f: ([r, g, b]) => [r * 0.9, g * 1.0 + 2, b * 1.06 + 14] },
  { v: 'mono', label: 'Mono', f: ([r, g, b]) => { const L = luma(r, g, b); return [L, L, L]; } },
  { v: 'noir', label: 'Noir', f: ([r, g, b]) => { const L = (luma(r, g, b) - 128) * 1.45 + 118; return [L, L, L]; } },
  { v: 'sepia', label: 'Sepia', f: sepia },
  { v: 'fade', label: 'Fade', f: (p) => satur(p, 0.75).map((v) => 34 + v * 0.8) as Px },
  { v: 'vintage', label: 'Vintage', f: (p) => { const s = sepia(p); const m: Px = [p[0] * 0.55 + s[0] * 0.45, p[1] * 0.55 + s[1] * 0.45, p[2] * 0.55 + s[2] * 0.45]; return contr(m, 0.9).map((v, i) => v + [14, 6, -4][i]) as Px; } },
  { v: 'drama', label: 'Drama', f: (p) => satur(contr(p, 1.35), 0.8) },
];

// ---- Drawing ----------------------------------------------------------------

/** Rotates, flips and straightens; the result fills its frame with no empty corners. */
function geometry(src: ImageBitmap, s: S): OffscreenCanvas {
  const side = s.rot === 90 || s.rot === 270;
  const W = side ? src.height : src.width;
  const H = side ? src.width : src.height;
  const c = makeCanvas(W, H);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  const a = (s.straighten * Math.PI) / 180;
  const k = a ? Math.max((W * Math.cos(Math.abs(a)) + H * Math.sin(Math.abs(a))) / W, (W * Math.sin(Math.abs(a)) + H * Math.cos(Math.abs(a))) / H) : 1;
  g.translate(W / 2, H / 2);
  g.rotate(a);
  g.scale(k * (s.flipH ? -1 : 1), k * (s.flipV ? -1 : 1));
  g.rotate((s.rot * Math.PI) / 180);
  g.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

function adjust(c: OffscreenCanvas, s: S, scale: number): OffscreenCanvas {
  const preset = PRESETS.find((p) => p.v === s.preset) ?? PRESETS[0];
  const useAdj = ADJ.some((k) => s[k] !== 0);
  if (!useAdj && preset.v === 'none') return c;
  const g = ctx2d(c);
  const w = c.width;
  const h = c.height;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const ex = 2 ** ((s.exposure / 100) * 1.5);
  const br = (s.brightness / 100) * 60;
  const ct = s.contrast >= 0 ? 1 + (s.contrast / 100) * 1.2 : 1 + (s.contrast / 100) * 0.9;
  const sat = Math.max(0, 1 + s.saturation / 100);
  const vib = s.vibrance / 100;
  const wr = (s.warmth / 100) * 35;
  const tn = (s.tint / 100) * 30;
  const hi = s.highlights / 100;
  const sh = s.shadows / 100;
  if (useAdj) {
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i] * ex + wr + tn * 0.5;
      let gg = d[i + 1] * ex - tn;
      let b = d[i + 2] * ex - wr + tn * 0.5;
      const L = Math.min(1, Math.max(0, luma(r, gg, b) / 255));
      const lift = sh * 90 * (1 - L) ** 2 + hi * 90 * L * L + br;
      r = (r + lift - 128) * ct + 128;
      gg = (gg + lift - 128) * ct + 128;
      b = (b + lift - 128) * ct + 128;
      if (sat !== 1 || vib) {
        const L2 = luma(r, gg, b);
        const cs = Math.min(1, (Math.max(r, gg, b) - Math.min(r, gg, b)) / 255);
        const kk = Math.max(0, sat * (1 + vib * (1 - cs)));
        r = L2 + (r - L2) * kk;
        gg = L2 + (gg - L2) * kk;
        b = L2 + (b - L2) * kk;
      }
      d[i] = r;
      d[i + 1] = gg;
      d[i + 2] = b;
    }
  }
  // Sharpen (unsharp mask), filter preset and vignette.
  let blur: Uint8ClampedArray | null = null;
  if (s.sharpness > 0) {
    blur = new Uint8ClampedArray(d);
    boxBlur(blur, w, h, Math.max(1, Math.round(2 * scale)), 1);
  }
  const amt = s.sharpness / 100 * 1.5;
  const mix = preset.v === 'none' ? 0 : s.amount / 100;
  const vg = (s.vignette / 100) * 0.85;
  for (let y = 0; y < h; y += 1) {
    const dy = (y / h - 0.5) * 2;
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      let p: Px = [d[i], d[i + 1], d[i + 2]];
      if (blur) p = [p[0] + amt * (p[0] - blur[i]), p[1] + amt * (p[1] - blur[i + 1]), p[2] + amt * (p[2] - blur[i + 2])];
      if (mix) {
        const q = preset.f(p);
        p = [p[0] + (q[0] - p[0]) * mix, p[1] + (q[1] - p[1]) * mix, p[2] + (q[2] - p[2]) * mix];
      }
      if (vg) {
        const dx = (x / w - 0.5) * 2;
        const r = Math.sqrt((dx * dx + dy * dy) / 2);
        const t = Math.min(1, Math.max(0, (r - 0.35) / 0.65));
        const f = 1 - vg * t * t * (3 - 2 * t);
        p = [p[0] * f, p[1] * f, p[2] * f];
      }
      d[i] = p[0];
      d[i + 1] = p[1];
      d[i + 2] = p[2];
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function renderPhoto(src: ImageBitmap, s: S, info: { preview: boolean; scale: number }): AnyCanvas {
  let c = geometry(src, s);
  if (s.crop && !(info.preview && s.tab === 'crop')) {
    const { x, y, w, h } = s.crop;
    const out = makeCanvas(Math.max(1, Math.round(w * c.width)), Math.max(1, Math.round(h * c.height)));
    ctx2d(out).drawImage(c, -Math.round(x * c.width), -Math.round(y * c.height));
    c = out;
  }
  return adjust(c, s, info.scale);
}

// ---- Crop box ---------------------------------------------------------------

const ratioOf = (a: Aspect, W: number, H: number) => (a === 'free' ? 0 : a === 'orig' ? W / H : a === '1' ? 1 : (([x, y]) => x / y)(a.split(':').map(Number)));

/** The biggest centred box of a ratio (in pixels) as fractions of the picture. */
function fitRect(ratio: number, W: number, H: number): Rect {
  if (!ratio) return { x: 0, y: 0, w: 1, h: 1 };
  const w = Math.min(1, (ratio * H) / W);
  const h = Math.min(1, W / (H * ratio));
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function CropBox({ s, set, W, H }: { s: S; set: (p: Partial<S>) => void; W: number; H: number }) {
  const rect = s.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const ratio = ratioOf(s.aspect, W, H);
  const move = useDrag((dx, dy, st) => {
    const r = st as Rect;
    set({ crop: { ...r, x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) } });
  });
  const resize = useDrag((dx, dy, st) => {
    const { r, c } = st as { r: Rect; c: string };
    const ax = c.includes('l') ? r.x + r.w : r.x; // fixed corner
    const ay = c.includes('t') ? r.y + r.h : r.y;
    let w = clamp((c.includes('l') ? -dx : dx) + r.w, 0.03, c.includes('l') ? ax : 1 - ax);
    let h = clamp((c.includes('t') ? -dy : dy) + r.h, 0.03, c.includes('t') ? ay : 1 - ay);
    if (ratio) {
      const maxH = c.includes('t') ? ay : 1 - ay;
      h = (w * W) / (H * ratio);
      if (h > maxH) { h = maxH; w = (h * H * ratio) / W; }
    }
    set({ crop: { x: c.includes('l') ? ax - w : ax, y: c.includes('t') ? ay - h : ay, w, h } });
  });
  const pct = (v: number) => `${v * 100}%`;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        data-handle
        data-crop
        className="pointer-events-auto absolute cursor-move border-2 border-white"
        style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h), boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)' }}
        {...move(rect)}
      >
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => <span key={i} className="border-[0.5px] border-white/40" />)}
        </div>
        {['tl', 'tr', 'bl', 'br'].map((c) => (
          <span
            key={c}
            data-handle
            data-corner={c}
            className="absolute h-4 w-4 border-white"
            style={{
              left: c.includes('l') ? -3 : undefined,
              right: c.includes('r') ? -3 : undefined,
              top: c.includes('t') ? -3 : undefined,
              bottom: c.includes('b') ? -3 : undefined,
              borderStyle: 'solid',
              borderWidth: `${c.includes('t') ? 4 : 0}px ${c.includes('r') ? 4 : 0}px ${c.includes('b') ? 4 : 0}px ${c.includes('l') ? 4 : 0}px`,
              cursor: c === 'tl' || c === 'br' ? 'nwse-resize' : 'nesw-resize',
            }}
            {...resize({ r: rect, c })}
          />
        ))}
      </div>
    </div>
  );
}

// ---- Main area: undo, compare, stage ------------------------------------------

const strip = (s: S) => JSON.stringify({ ...s, tab: '' });

function Main({ s, set, preview, bitmap }: { s: S; set: (p: Partial<S>) => void; preview: AnyCanvas | null; bitmap: ImageBitmap }) {
  const hist = useRef<S[]>([]);
  const last = useRef(strip(s));
  const skip = useRef(false);
  const [, force] = useState(0);
  const [compare, setCompare] = useState(false);
  useEffect(() => {
    const cur = strip(s);
    if (skip.current) {
      skip.current = false;
      last.current = cur;
      return;
    }
    if (cur === last.current) return;
    const t = setTimeout(() => {
      hist.current.push(JSON.parse(last.current));
      last.current = cur;
      force((n) => n + 1);
    }, 350);
    return () => clearTimeout(t);
  }, [s]);
  const pending = strip(s) !== last.current;
  const undo = () => {
    const prev = pending ? (JSON.parse(last.current) as S) : hist.current.pop();
    if (!prev) return;
    skip.current = true;
    set({ ...prev, tab: s.tab });
    force((n) => n + 1);
  };
  const reset = () => set({ ...INITIAL, tab: s.tab });
  const side = s.rot === 90 || s.rot === 270;
  const W = side ? bitmap.height : bitmap.width;
  const H = side ? bitmap.width : bitmap.height;
  const changed = strip(s) !== strip(INITIAL);
  const hold = {
    onPointerDown: (e: RPointerEvent) => { e.preventDefault(); setCompare(true); },
    onPointerUp: () => setCompare(false),
    onPointerLeave: () => setCompare(false),
    onKeyDown: (e: KeyboardEvent) => (e.key === ' ' || e.key === 'Enter') && setCompare(true),
    onKeyUp: () => setCompare(false),
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost" disabled={!hist.current.length && !pending} onClick={undo}>Undo</button>
        <button type="button" className="btn btn-ghost" disabled={!changed} onClick={reset}>Reset all</button>
        <button type="button" className="btn btn-ghost ml-auto" disabled={!changed} {...hold}>Hold to compare</button>
      </div>
      <Stage canvas={compare ? bitmap : preview} label={compare ? 'Original' : 'Preview'} checker>
        {s.tab === 'crop' && !compare && <CropBox s={s} set={set} W={W} H={H} />}
      </Stage>
    </>
  );
}

// ---- Filter thumbnails ----------------------------------------------------------

function PresetGrid({ s, set, bitmap }: { s: S; set: (p: Partial<S>) => void; bitmap: ImageBitmap }) {
  const thumbs = useMemo(() => {
    const k = 72 / Math.max(bitmap.width, bitmap.height);
    const base = makeCanvas(bitmap.width * k, bitmap.height * k);
    ctx2d(base).drawImage(bitmap, 0, 0, base.width, base.height);
    return PRESETS.map((p) => {
      const c = makeCanvas(base.width, base.height);
      const g = ctx2d(c);
      g.drawImage(base, 0, 0);
      const img = g.getImageData(0, 0, c.width, c.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const q = p.f([d[i], d[i + 1], d[i + 2]]);
        d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2];
      }
      g.putImageData(img, 0, 0);
      return c;
    });
  }, [bitmap]);
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Filter</legend>
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((p, i) => (
          <label key={p.v} className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-1 text-[12px] ${s.preset === p.v ? 'border-accent bg-accent-soft font-semibold text-ink' : 'border-line text-ink2'}`}>
            <input type="radio" name="preset" className="sr-only" checked={s.preset === p.v} onChange={() => set({ preset: p.v })} />
            <Thumb c={thumbs[i]} />
            {p.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Thumb({ c }: { c: OffscreenCanvas }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.width = c.width;
    el.height = c.height;
    el.getContext('2d')!.drawImage(c, 0, 0);
  }, [c]);
  return <canvas ref={ref} aria-hidden="true" className="h-12 w-full rounded object-cover" />;
}

// ---- Tool -----------------------------------------------------------------------

export default function PhotoEditor() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop a photo to edit"
      action="Save photo"
      initial={INITIAL}
      outName={(b) => `${b} (edited)`}
      render={renderPhoto}
      main={({ s, set, preview, bitmap }) => <Main s={s} set={set} preview={preview} bitmap={bitmap} />}
      panel={({ s, set, bitmap }) => {
        const side = s.rot === 90 || s.rot === 270;
        const W = side ? bitmap.height : bitmap.width;
        const H = side ? bitmap.width : bitmap.height;
        return (
          <>
            <Segmented label="Edit" name="tab" value={s.tab} onChange={(tab) => set({ tab })} options={[{ value: 'adjust', label: 'Adjust' }, { value: 'crop', label: 'Crop' }, { value: 'filters', label: 'Filters' }]} />
            {s.tab === 'adjust' &&
              ADJ.map((k) => (
                <Slider key={k} label={ADJ_LABEL[k]} value={s[k]} min={k === 'sharpness' || k === 'vignette' ? 0 : -100} max={100} onChange={(v) => set({ [k]: v } as Partial<S>)} />
              ))}
            {s.tab === 'crop' && (
              <>
                <Segmented
                  label="Shape"
                  name="aspect"
                  columns={4}
                  value={s.aspect}
                  onChange={(aspect) => set({ aspect, crop: aspect === 'free' ? s.crop : fitRect(ratioOf(aspect, W, H), W, H) })}
                  options={[{ value: 'free', label: 'Free' }, { value: 'orig', label: 'Original' }, { value: '1', label: '1:1' }, { value: '4:3', label: '4:3' }, { value: '3:2', label: '3:2' }, { value: '16:9', label: '16:9' }, { value: '3:4', label: '3:4' }, { value: '9:16', label: '9:16' }]}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-ghost" onClick={() => set({ rot: ((s.rot + 270) % 360) as S['rot'], crop: null, aspect: 'free' })}>Rotate left</button>
                  <button type="button" className="btn btn-ghost" onClick={() => set({ rot: ((s.rot + 90) % 360) as S['rot'], crop: null, aspect: 'free' })}>Rotate right</button>
                  <button type="button" className="btn btn-ghost" onClick={() => set({ flipH: !s.flipH, crop: s.crop && { ...s.crop, x: 1 - s.crop.x - s.crop.w } })}>Flip across</button>
                  <button type="button" className="btn btn-ghost" onClick={() => set({ flipV: !s.flipV, crop: s.crop && { ...s.crop, y: 1 - s.crop.y - s.crop.h } })}>Flip down</button>
                </div>
                <Slider label="Straighten" value={s.straighten} min={-45} max={45} step={0.5} format={(v) => `${v}°`} onChange={(straighten) => set({ straighten })} />
                {s.crop && <button type="button" className="btn btn-ghost" onClick={() => set({ crop: null, aspect: 'free' })}>Remove crop</button>}
              </>
            )}
            {s.tab === 'filters' && (
              <>
                <PresetGrid s={s} set={set} bitmap={bitmap} />
                {s.preset !== 'none' && <Slider label="Filter strength" value={s.amount} min={0} max={100} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />}
              </>
            )}
          </>
        );
      }}
    />
  );
}
