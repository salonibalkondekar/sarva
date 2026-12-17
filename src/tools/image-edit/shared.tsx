// Helpers shared by the image edit tools: fonts, blur, text layout, and a
// preview "stage" that maps pointer positions onto the picture.
import { useEffect, useRef, type ReactNode, type PointerEvent as RPointerEvent } from 'react';
import type { AnyCanvas } from '../../lib/image/convert.ts';

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');

// ---- Fonts -----------------------------------------------------------------

let fontsReady: Promise<void> | null = null;
/** Loads Noto Sans (regular, bold, italic) for drawing text on canvases. */
export function ensureFonts(): Promise<void> {
  if (!fontsReady) {
    const faces = [
      new FontFace('Sarva Noto', `url(${base}fonts/NotoSans-Regular.ttf)`, { weight: '400' }),
      new FontFace('Sarva Noto', `url(${base}fonts/NotoSans-Bold.ttf)`, { weight: '700' }),
      new FontFace('Sarva Noto', `url(${base}fonts/NotoSans-Italic.ttf)`, { weight: '400', style: 'italic' }),
      new FontFace('Sarva Noto', `url(${base}fonts/NotoSans-BoldItalic.ttf)`, { weight: '700', style: 'italic' }),
    ];
    fontsReady = Promise.all(faces.map((f) => f.load().then((ff) => document.fonts.add(ff)))).then(() => undefined);
    fontsReady.catch(() => (fontsReady = null));
  }
  return fontsReady;
}

export const FONT_CHOICES: { value: string; label: string; stack: string }[] = [
  { value: 'noto', label: 'Sans', stack: '"Sarva Noto", sans-serif' },
  { value: 'impact', label: 'Impact', stack: 'Impact, "Anton", "Arial Black", "Haettenschweiler", "Sarva Noto", sans-serif' },
  { value: 'serif', label: 'Serif', stack: 'Georgia, "Times New Roman", serif' },
  { value: 'mono', label: 'Mono', stack: '"Courier New", ui-monospace, monospace' },
  { value: 'round', label: 'Rounded', stack: '"Trebuchet MS", "Verdana", "Sarva Noto", sans-serif' },
  { value: 'hand', label: 'Hand', stack: '"Comic Sans MS", "Segoe Print", "Bradley Hand", "Marker Felt", cursive' },
];
export const fontStack = (v: string) => FONT_CHOICES.find((f) => f.value === v)?.stack ?? FONT_CHOICES[0].stack;

// ---- Pixels ----------------------------------------------------------------

/** Separable box blur on RGBA data, `passes` times (3 passes ≈ Gaussian). Changes data in place. */
export function boxBlur(data: Uint8ClampedArray, w: number, h: number, radius: number, passes = 3) {
  const r = Math.max(0, Math.round(radius));
  if (!r) return;
  const tmp = new Float32Array(data.length);
  for (let p = 0; p < passes; p += 1) {
    // Horizontal: data -> tmp
    for (let y = 0; y < h; y += 1) {
      for (let c = 0; c < 4; c += 1) {
        let sum = 0;
        const row = y * w;
        for (let x = -r; x <= r; x += 1) sum += data[(row + Math.min(w - 1, Math.max(0, x))) * 4 + c];
        for (let x = 0; x < w; x += 1) {
          tmp[(row + x) * 4 + c] = sum / (2 * r + 1);
          const out = Math.max(0, x - r);
          const inn = Math.min(w - 1, x + r + 1);
          sum += data[(row + inn) * 4 + c] - data[(row + out) * 4 + c];
        }
      }
    }
    // Vertical: tmp -> data
    for (let x = 0; x < w; x += 1) {
      for (let c = 0; c < 4; c += 1) {
        let sum = 0;
        for (let y = -r; y <= r; y += 1) sum += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 4 + c];
        for (let y = 0; y < h; y += 1) {
          data[(y * w + x) * 4 + c] = sum / (2 * r + 1);
          const out = Math.max(0, y - r);
          const inn = Math.min(h - 1, y + r + 1);
          sum += tmp[(inn * w + x) * 4 + c] - tmp[(out * w + x) * 4 + c];
        }
      }
    }
  }
}

/** Box blur of a single channel (Float32, 0–1). */
export function blurChannel(a: Float32Array, w: number, h: number, radius: number, passes = 2) {
  const r = Math.max(0, Math.round(radius));
  if (!r) return;
  const tmp = new Float32Array(a.length);
  for (let p = 0; p < passes; p += 1) {
    for (let y = 0; y < h; y += 1) {
      let sum = 0;
      const row = y * w;
      for (let x = -r; x <= r; x += 1) sum += a[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x += 1) {
        tmp[row + x] = sum / (2 * r + 1);
        sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x += 1) {
      let sum = 0;
      for (let y = -r; y <= r; y += 1) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y += 1) {
        a[y * w + x] = sum / (2 * r + 1);
        sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }
}

export function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Colour of one pixel of a picture (x, y as 0–1 fractions). */
export function samplePixel(src: CanvasImageSource & { width: number; height: number }, fx: number, fy: number): [number, number, number] {
  const c = new OffscreenCanvas(1, 1);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const x = Math.min(src.width - 1, Math.max(0, Math.floor(fx * src.width)));
  const y = Math.min(src.height - 1, Math.max(0, Math.floor(fy * src.height)));
  g.drawImage(src, x, y, 1, 1, 0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

/** Recovers the true colour of a semi-transparent edge pixel that was mixed with a background colour. */
export function unmix(d: Uint8ClampedArray, i: number, alpha: number, bg: [number, number, number]) {
  if (alpha <= 0 || alpha >= 1) return;
  for (let c = 0; c < 3; c += 1) d[i + c] = Math.max(0, Math.min(255, (d[i + c] - bg[c] * (1 - alpha)) / alpha));
}

// ---- Text ------------------------------------------------------------------

export interface TextStyle {
  font: string;
  /** Font size in image pixels. */
  size: number;
  bold: boolean;
  italic: boolean;
  lineHeight?: number;
}

export function fontString(t: TextStyle): string {
  return `${t.italic ? 'italic ' : ''}${t.bold ? '700' : '400'} ${t.size}px ${fontStack(t.font)}`;
}

/** Breaks text into lines that fit maxWidth (keeps the user's own line breaks). */
export function wrapLines(g: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/(\s+)/);
    let line = '';
    for (const w of words) {
      const test = line + w;
      if (line && g.measureText(test.trimEnd()).width > maxWidth && w.trim()) {
        out.push(line.trimEnd());
        line = w.trimStart();
        // A single word wider than the line: break it by letters.
        while (g.measureText(line).width > maxWidth && line.length > 1) {
          let k = line.length - 1;
          while (k > 1 && g.measureText(line.slice(0, k)).width > maxWidth) k -= 1;
          out.push(line.slice(0, k));
          line = line.slice(k);
        }
      } else line = test;
    }
    out.push(line.trimEnd());
  }
  return out;
}

// ---- Stage: the preview with things drawn on top -------------------------

export interface StagePoint {
  /** 0–1 across the picture. */
  x: number;
  y: number;
}

export function pointIn(el: HTMLElement, e: { clientX: number; clientY: number }): StagePoint {
  const r = el.getBoundingClientRect();
  return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
}

/** Shows a canvas scaled to fit, with an overlay that lines up with it exactly. */
export function Stage({
  canvas,
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  cursor,
  label = 'Preview',
  checker = true,
}: {
  canvas: AnyCanvas | ImageBitmap | null;
  children?: ReactNode;
  onPointerDown?: (p: StagePoint, e: RPointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (p: StagePoint, e: RPointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (p: StagePoint, e: RPointerEvent<HTMLDivElement>) => void;
  cursor?: string;
  label?: string;
  checker?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canvas) return;
    el.width = canvas.width;
    el.height = canvas.height;
    const g = el.getContext('2d')!;
    g.clearRect(0, 0, el.width, el.height);
    g.drawImage(canvas, 0, 0);
  }, [canvas]);
  return (
    <div className={`flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-line p-3 ${checker ? 'bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px]' : 'bg-surface2'}`}>
      <div
        ref={wrap}
        className="relative inline-block max-w-full touch-none select-none"
        style={{ cursor }}
        onPointerDown={(e) => {
          if (!onPointerDown || !wrap.current) return;
          if ((e.target as HTMLElement).closest('[data-handle]')) return;
          wrap.current.setPointerCapture(e.pointerId);
          onPointerDown(pointIn(wrap.current, e), e);
        }}
        onPointerMove={(e) => wrap.current && onPointerMove?.(pointIn(wrap.current, e), e)}
        onPointerUp={(e) => wrap.current && onPointerUp?.(pointIn(wrap.current, e), e)}
      >
        <canvas ref={ref} data-preview aria-label={label} className="block max-h-[68vh] max-w-full shadow-sm" />
        {children}
      </div>
    </div>
  );
}

/** Drag helper for overlay objects: calls onMove with the change in 0–1 units. */
export function useDrag(onMove: (dx: number, dy: number, start: unknown) => void) {
  const state = useRef<{ x: number; y: number; w: number; h: number; start: unknown } | null>(null);
  return (start: unknown) => ({
    onPointerDown: (e: RPointerEvent<HTMLElement>) => {
      e.stopPropagation();
      const host = (e.currentTarget as HTMLElement).closest('.relative.inline-block') as HTMLElement | null;
      const r = host?.getBoundingClientRect();
      state.current = { x: e.clientX, y: e.clientY, w: r?.width ?? 1, h: r?.height ?? 1, start };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: RPointerEvent<HTMLElement>) => {
      const s = state.current;
      if (!s) return;
      onMove((e.clientX - s.x) / s.w, (e.clientY - s.y) / s.h, s.start);
    },
    onPointerUp: () => (state.current = null),
  });
}
