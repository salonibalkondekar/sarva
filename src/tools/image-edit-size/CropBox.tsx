import { useEffect, useRef } from 'react';
import type { Rect } from './ops.ts';

type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** Fits a rectangle inside the image, keeping a ratio (w/h) if given. */
export function clampRect(r: Rect, W: number, H: number, ratio: number | null, min = 8): Rect {
  let { x, y, w, h } = r;
  w = Math.max(min, Math.min(W, w));
  h = Math.max(min, Math.min(H, h));
  if (ratio) {
    if (w / h > ratio) w = h * ratio;
    else h = w / ratio;
    if (w > W) { w = W; h = w / ratio; }
    if (h > H) { h = H; w = h * ratio; }
  }
  x = Math.max(0, Math.min(W - w, x));
  y = Math.max(0, Math.min(H - h, y));
  return { x, y, w, h };
}

/** The biggest centred rectangle with the ratio (or 80% of the image when free). */
export function startRect(W: number, H: number, ratio: number | null): Rect {
  if (!ratio) return { x: W * 0.1, y: H * 0.1, w: W * 0.8, h: H * 0.8 };
  let w = W;
  let h = w / ratio;
  if (h > H) { h = H; w = h * ratio; }
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

interface Props {
  image: ImageBitmap;
  rect: Rect;
  ratio: number | null;
  onChange: (r: Rect) => void;
  circle?: boolean;
}

/** An image with a crop frame you can drag by its edges and corners, or move. */
export default function CropBox({ image, rect, ratio, onChange, circle }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<{ h: Handle; x: number; y: number; r: Rect; k: number } | null>(null);
  const W = image.width;
  const H = image.height;

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const k = Math.min(1, 1600 / Math.max(W, H));
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height);
  }, [image, W, H]);

  const down = (h: Handle) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const box = wrap.current!.getBoundingClientRect();
    drag.current = { h, x: e.clientX, y: e.clientY, r: rect, k: W / box.width };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) * d.k;
    const dy = (e.clientY - d.y) * d.k;
    let { x, y, w, h } = d.r;
    if (d.h === 'move') {
      onChange(clampRect({ x: x + dx, y: y + dy, w, h }, W, H, null));
      return;
    }
    const right = x + w;
    const bottom = y + h;
    if (d.h.includes('e')) w = Math.min(W - x, w + dx);
    if (d.h.includes('s')) h = Math.min(H - y, h + dy);
    if (d.h.includes('w')) { const nx = Math.max(0, Math.min(right - 8, x + dx)); w = right - nx; x = nx; }
    if (d.h.includes('n')) { const ny = Math.max(0, Math.min(bottom - 8, y + dy)); h = bottom - ny; y = ny; }
    if (ratio) {
      // Keep the ratio, anchored at the opposite side.
      if (d.h === 'n' || d.h === 's') w = h * ratio;
      else if (d.h === 'e' || d.h === 'w') h = w / ratio;
      else if (w / h > ratio) w = h * ratio;
      else h = w / ratio;
      if (x + w > W) { w = W - x; h = w / ratio; }
      if (y + h > H) { h = H - y; w = h * ratio; }
      if (d.h.includes('w')) x = right - w;
      if (d.h.includes('n')) y = bottom - h;
      if (d.h === 'n' || d.h === 's') x = Math.max(0, Math.min(W - w, d.r.x + (d.r.w - w) / 2));
      if (d.h === 'e' || d.h === 'w') y = Math.max(0, Math.min(H - h, d.r.y + (d.r.h - h) / 2));
    }
    onChange(clampRect({ x, y, w, h }, W, H, null));
  };
  const up = () => (drag.current = null);
  const key = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    const m: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const v = m[e.key];
    if (!v) return;
    e.preventDefault();
    onChange(clampRect({ ...rect, x: rect.x + v[0] * (W / 400), y: rect.y + v[1] * (W / 400) }, W, H, null));
  };

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const handles: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const pos: Record<string, string> = { n: 'left-1/2 top-0', s: 'left-1/2 top-full', e: 'left-full top-1/2', w: 'left-0 top-1/2', nw: 'left-0 top-0', ne: 'left-full top-0', se: 'left-full top-full', sw: 'left-0 top-full' };
  const cursor: Record<string, string> = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };

  return (
    <div className="flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px] p-4">
      <div ref={wrap} className="relative inline-block max-w-full touch-none select-none" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} className="block max-h-[68vh] max-w-full" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className={`absolute ${circle ? 'rounded-full' : ''}`} style={{ left: pct(rect.x, W), top: pct(rect.y, H), width: pct(rect.w, W), height: pct(rect.h, H), boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.5)' }} />
        </div>
        <div
          data-crop
          role="slider"
          tabIndex={0}
          aria-label="Crop area. Drag to move, or use the arrow keys."
          aria-valuetext={`${Math.round(rect.w)} by ${Math.round(rect.h)} pixels at ${Math.round(rect.x)}, ${Math.round(rect.y)}`}
          onKeyDown={key}
          onPointerDown={down('move')}
          className={`absolute cursor-move outline-none ring-2 ring-white focus-visible:ring-accent-strong ${circle ? 'rounded-full' : ''}`}
          style={{ left: pct(rect.x, W), top: pct(rect.y, H), width: pct(rect.w, W), height: pct(rect.h, H) }}
        >
          {!circle && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }, (_, i) => <span key={i} className="border border-white/30" />)}
            </div>
          )}
          {handles.map((h) => (
            <span
              key={h}
              onPointerDown={down(h)}
              className={`absolute ${pos[h]} h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-white bg-accent shadow`}
              style={{ cursor: cursor[h] }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
