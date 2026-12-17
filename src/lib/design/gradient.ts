// CSS gradients: writing them out, and drawing the same picture on a canvas.

import { css, mix, toHex, tryParse, type MixSpace, type Rgb } from './color.ts';

export interface Stop {
  color: string;
  /** 0–100 */
  pos: number;
}
export type GradType = 'linear' | 'radial' | 'conic';
export type Blend = 'srgb' | 'oklab' | 'oklch';

export interface Grad {
  type: GradType;
  angle: number;
  shape: 'circle' | 'ellipse';
  x: number;
  y: number;
  stops: Stop[];
  blend: Blend;
  repeat: boolean;
  /** Length of one repeat, px (linear, radial) or degrees (conic). */
  size: number;
}

const BLACK: Rgb = { r: 0, g: 0, b: 0, a: 1 };
export const sorted = (s: Stop[]) => [...s].sort((a, b) => a.pos - b.pos);
const rgb = (s: Stop) => tryParse(s.color) ?? BLACK;
const n = (v: number) => +v.toFixed(2);

/** The colour at t (0–100) along the stops, mixed in the chosen space. */
export function colorAt(stops: Stop[], t: number, blend: Blend): Rgb {
  const s = sorted(stops);
  if (t <= s[0].pos) return rgb(s[0]);
  for (let i = 1; i < s.length; i++) {
    if (t <= s[i].pos) {
      const span = s[i].pos - s[i - 1].pos;
      return mix(rgb(s[i - 1]), rgb(s[i]), span ? (t - s[i - 1].pos) / span : 1, blend as MixSpace);
    }
  }
  return rgb(s[s.length - 1]);
}

function unit(g: Grad, pos: number): string {
  if (!g.repeat) return `${n(pos)}%`;
  const v = (pos / 100) * g.size;
  return g.type === 'conic' ? `${n(v)}deg` : `${n(v)}px`;
}

function head(g: Grad): string {
  const at = `at ${n(g.x)}% ${n(g.y)}%`;
  const parts =
    g.type === 'linear' ? [`${n(g.angle)}deg`] : g.type === 'radial' ? [`${g.shape} ${at}`] : [`from ${n(g.angle)}deg ${at}`];
  return parts.join(' ');
}

const fn = (g: Grad) => `${g.repeat ? 'repeating-' : ''}${g.type}-gradient`;

/** The gradient as a CSS value. With blend, a second plain-sRGB value with extra stops is the fallback. */
export function toCss(g: Grad): { value: string; fallback?: string } {
  const s = sorted(g.stops);
  const list = (stops: { c: string; pos: number }[]) => stops.map((x) => `${x.c} ${unit(g, x.pos)}`).join(', ');
  const plain = s.map((x) => ({ c: cssColor(x.color), pos: x.pos }));
  if (g.blend === 'srgb') return { value: `${fn(g)}(${head(g)}, ${list(plain)})` };
  const value = `${fn(g)}(${head(g)} in ${g.blend}, ${list(plain)})`;
  // older browsers can't mix in OKLab, so sample the curve into extra sRGB stops
  const fine: { c: string; pos: number }[] = [];
  for (let i = 0; i < s.length; i++) {
    fine.push({ c: cssColor(s[i].color), pos: s[i].pos });
    if (i + 1 < s.length) {
      const a = s[i].pos;
      const b = s[i + 1].pos;
      for (let k = 1; k < 4 && b > a; k++) {
        const t = a + ((b - a) * k) / 4;
        fine.push({ c: toHex(colorAt(s, t, g.blend)), pos: t });
      }
    }
  }
  return { value, fallback: `${fn(g)}(${head(g)}, ${list(fine)})` };
}

/** Keep a colour as written when it's plain, otherwise write it so CSS reads it. */
function cssColor(t: string): string {
  const c = tryParse(t);
  if (!c) return '#000000';
  return /^#[0-9a-f]{3,8}$/i.test(t.trim()) ? t.trim().toLowerCase() : css(c);
}

export function cssBlock(g: Grad): string {
  const { value, fallback } = toCss(g);
  return fallback ? `background: ${fallback};\nbackground: ${value};` : `background: ${value};`;
}

/** Tailwind class for the same background. */
export function tailwind(g: Grad): string {
  return `bg-[${toCss(g).value.replace(/_/g, '\\_').replace(/\s+/g, '_')}]`;
}

/** Draws the gradient exactly as CSS lays it out. */
export function paint(ctx: CanvasRenderingContext2D, g: Grad, w: number, h: number): void {
  const s = sorted(g.stops);
  // a canvas mixes in sRGB, so for OKLab and OKLCH lay many stops along the curve
  const fine: { t: number; c: Rgb }[] = [];
  for (let i = 0; i < s.length; i++) {
    fine.push({ t: s[i].pos, c: rgb(s[i]) });
    if (g.blend !== 'srgb' && i + 1 < s.length) {
      for (let k = 1; k < 24; k++) {
        const t = s[i].pos + ((s[i + 1].pos - s[i].pos) * k) / 24;
        fine.push({ t, c: colorAt(s, t, g.blend) });
      }
    }
  }
  const cx = (g.x / 100) * w;
  const cy = (g.y / 100) * h;
  let grad: CanvasGradient;
  /** px (or degrees for conic) from the start of the line to its end */
  let len: number;
  let yScale = 1;
  if (g.type === 'linear') {
    const a = (g.angle * Math.PI) / 180;
    len = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
    const dx = (Math.sin(a) * len) / 2;
    const dy = (-Math.cos(a) * len) / 2;
    grad = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  } else if (g.type === 'radial') {
    const corners = [
      [cx, cy],
      [w - cx, cy],
      [cx, h - cy],
      [w - cx, h - cy],
    ];
    let rx: number;
    let ry: number;
    if (g.shape === 'circle') rx = ry = Math.max(...corners.map(([x, y]) => Math.hypot(x, y)));
    else {
      // browsers give a farthest-corner ellipse that corner's own shape, scaled by √2 so it passes through it
      const [dx, dy] = corners.reduce((a, b) => (Math.hypot(b[0], b[1]) > Math.hypot(a[0], a[1]) ? b : a));
      rx = Math.max(1e-6, dx) * Math.SQRT2;
      ry = Math.max(1e-6, dy) * Math.SQRT2;
    }
    len = rx;
    yScale = ry / rx;
    // repeats must reach the corners, so the circle may need to be bigger than the shape
    const reach = g.repeat ? Math.max(...corners.map(([x, y]) => Math.hypot(x, y / yScale))) : rx;
    grad = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
    len = reach;
    if (!g.repeat) len = rx;
  } else {
    grad = ctx.createConicGradient(((g.angle - 90) * Math.PI) / 180, cx, cy);
    len = 360;
  }
  const run = g.repeat ? g.size : g.type === 'conic' ? 360 : len;
  const runs = g.repeat ? Math.ceil(len / run) : 1;
  for (let r = 0; r < runs; r++) {
    for (const st of fine) {
      const off = (r * run + (st.t / 100) * run) / len;
      if (off <= 1) grad.addColorStop(Math.max(0, off), css(st.c));
    }
  }
  if (g.repeat) {
    // finish the last, partial run with the colour it reaches at the edge
    const t = ((len % run) / run) * 100;
    if (t > 0) grad.addColorStop(1, css(colorAt(s, t, g.blend)));
  }
  ctx.save();
  ctx.fillStyle = grad;
  if (g.type === 'radial') {
    ctx.translate(cx, cy);
    ctx.scale(1, yScale);
    ctx.fillRect(-cx, -cy / yScale, w, h / yScale);
  } else ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export const PRESETS: { name: string; g: Partial<Grad> }[] = [
  { name: 'Dusk', g: { type: 'linear', angle: 135, stops: [{ color: '#ff7a59', pos: 0 }, { color: '#7b3fe4', pos: 100 }] } },
  { name: 'Lagoon', g: { type: 'linear', angle: 90, stops: [{ color: '#00c6a7', pos: 0 }, { color: '#1e4fd8', pos: 100 }] } },
  { name: 'Peach', g: { type: 'linear', angle: 160, stops: [{ color: '#ffe0c2', pos: 0 }, { color: '#ff8fa3', pos: 100 }] } },
  { name: 'Forest', g: { type: 'linear', angle: 180, stops: [{ color: '#a8e063', pos: 0 }, { color: '#1d6b3f', pos: 100 }] } },
  { name: 'Night', g: { type: 'radial', shape: 'ellipse', x: 50, y: 0, stops: [{ color: '#3a3f7a', pos: 0 }, { color: '#0b0d1f', pos: 100 }] } },
  { name: 'Sunrise', g: { type: 'linear', angle: 0, stops: [{ color: '#f9d423', pos: 0 }, { color: '#ff4e50', pos: 55 }, { color: '#3d1a4f', pos: 100 }] } },
  { name: 'Wheel', g: { type: 'conic', angle: 0, x: 50, y: 50, blend: 'oklch', stops: [{ color: '#ff5f6d', pos: 0 }, { color: '#ffc371', pos: 33 }, { color: '#47cacc', pos: 66 }, { color: '#ff5f6d', pos: 100 }] } },
  { name: 'Mint', g: { type: 'linear', angle: 45, stops: [{ color: '#e0fff4', pos: 0 }, { color: '#5ee7c5', pos: 100 }] } },
];

export const START: Grad = { type: 'linear', angle: 135, shape: 'ellipse', x: 50, y: 50, stops: [{ color: '#ff7a59', pos: 0 }, { color: '#7b3fe4', pos: 100 }], blend: 'oklab', repeat: false, size: 40 };
