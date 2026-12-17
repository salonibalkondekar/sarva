// CSS-writing helpers for the generators: shadows, radii, neumorphism, clamp(), blobs and patterns.

import { css, fromOklch, rd, toHex, toOklch, tryParse, type Rgb } from './color.ts';
import { seeded } from './extract.ts';

const px = (v: number) => (v === 0 ? '0' : `${rd(v, 2)}px`);

/** A colour plus opacity 0–100, written the shortest way. */
export function withAlpha(color: string, alpha: number): string {
  const c = tryParse(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  if (alpha >= 100) return toHex({ ...c, a: 1 });
  const v = [c.r, c.g, c.b].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255));
  return `rgb(${v.join(' ')} / ${rd(alpha / 100, 3)})`;
}

/** One CSS rule; false lines are left out. */
export const cssRule = (sel: string, body: (string | false | undefined)[]) => [`${sel} {`, ...body.filter(Boolean).map((l) => `  ${l}`), '}'].join('\n');

// ---------- shadows

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  /** 0–100 */
  alpha: number;
  inset: boolean;
}

export const shadowOne = (s: Shadow, text = false) => [s.inset && !text ? 'inset' : '', px(s.x), px(s.y), px(s.blur), text ? '' : px(s.spread), withAlpha(s.color, s.alpha)].filter(Boolean).join(' ');
export const shadowCss = (l: Shadow[], text = false) => (l.length ? l.map((s) => shadowOne(s, text)).join(', ') : 'none');

/** Tailwind arbitrary value: spaces become underscores. */
export const twValue = (v: string) => v.replace(/_/g, '\\_').replace(/\s*\/\s*/g, '/').replace(/,\s+/g, ',').replace(/\s+/g, '_');

/** Layered shadow that looks like real light: each layer twice as far and soft as the last.
 * angle is where the shadow falls: 180 is straight down. */
export function smoothShadow(o: { distance: number; angle: number; softness: number; darkness: number; layers: number; color: string }): Shadow[] {
  const n = Math.max(1, Math.round(o.layers));
  const a = (o.angle * Math.PI) / 180;
  const out: Shadow[] = [];
  for (let i = 1; i <= n; i++) {
    const t = 2 ** (i - n);
    const d = o.distance * t;
    out.push({
      x: rd(Math.sin(a) * d, 1) || 0,
      y: rd(-Math.cos(a) * d, 1) || 0,
      blur: rd(d * (o.softness / 50), 1),
      spread: 0,
      color: o.color,
      alpha: rd(o.darkness / n, 1),
      inset: false,
    });
  }
  return out;
}

// ---------- border radius

export interface Radius {
  /** top-left, top-right, bottom-right, bottom-left; horizontal radii */
  h: [number, number, number, number];
  /** vertical radii, used when elliptical */
  v: [number, number, number, number];
  elliptical: boolean;
  unit: 'px' | '%';
}

function shortFour(a: number[], unit: string): string {
  const u = (v: number) => (v === 0 ? '0' : `${rd(v, 2)}${unit}`);
  const [t, r, b, l] = a;
  if (t === r && r === b && b === l) return u(t);
  if (t === b && r === l) return `${u(t)} ${u(r)}`;
  if (r === l) return `${u(t)} ${u(r)} ${u(b)}`;
  return a.map(u).join(' ');
}

export function radiusCss(r: Radius): string {
  const h = shortFour(r.h, r.unit);
  if (!r.elliptical) return h;
  const v = shortFour(r.v, r.unit);
  return h === v ? h : `${h} / ${v}`;
}

/** An organic blob made of border-radius alone. */
export function blobRadius(seed: number): Radius {
  const rnd = seeded(seed);
  const n = () => Math.round(25 + rnd() * 50);
  const [a, b, c, d] = [n(), n(), n(), n()];
  return { h: [a, 100 - a, 100 - c, c], v: [b, d, 100 - d, 100 - b], elliptical: true, unit: '%' };
}

// ---------- neumorphism

export type NeuShape = 'flat' | 'concave' | 'convex' | 'pressed';
export interface Neu {
  color: string;
  distance: number;
  blur: number;
  /** 0–100 */
  intensity: number;
  /** light comes from: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left */
  light: 0 | 1 | 2 | 3;
  shape: NeuShape;
  radius: number;
}

function shade(c: Rgb, dl: number): string {
  const [l, ch, h] = toOklch(c);
  return toHex(fromOklch([Math.min(1, Math.max(0, l + dl)), ch, Number.isNaN(h) ? 0 : h]));
}

export function neuCss(n: Neu): { background: string; boxShadow: string; dark: string; light: string } {
  const c = tryParse(n.color) ?? { r: 0.9, g: 0.9, b: 0.92, a: 1 };
  const k = n.intensity / 100;
  const dark = shade(c, -0.25 * k);
  const light = shade(c, 0.25 * k);
  // the shadow falls away from the light
  const sx = n.light === 0 || n.light === 3 ? 1 : -1;
  const sy = n.light === 0 || n.light === 1 ? 1 : -1;
  const d = n.distance;
  const inset = n.shape === 'pressed' ? 'inset ' : '';
  const boxShadow = `${inset}${px(sx * d)} ${px(sy * d)} ${px(n.blur)} ${dark}, ${inset}${px(-sx * d)} ${px(-sy * d)} ${px(n.blur)} ${light}`;
  const deg = n.light === 0 ? 145 : n.light === 1 ? 225 : n.light === 2 ? 315 : 45;
  const base = toHex(c);
  const background =
    n.shape === 'concave' ? `linear-gradient(${deg}deg, ${shade(c, -0.04 * k * 2)}, ${shade(c, 0.04 * k * 2)})` : n.shape === 'convex' ? `linear-gradient(${deg}deg, ${shade(c, 0.04 * k * 2)}, ${shade(c, -0.04 * k * 2)})` : base;
  return { background, boxShadow, dark, light };
}

// ---------- clamp()

export interface Fluid {
  minSize: number;
  maxSize: number;
  minVw: number;
  maxVw: number;
  /** px per rem */
  root: number;
  unit: 'rem' | 'px';
}

export function clampParts(f: Fluid): { slope: number; intercept: number; css: string } {
  const slope = (f.maxSize - f.minSize) / (f.maxVw - f.minVw);
  const intercept = f.minSize - slope * f.minVw;
  const u = (v: number) => (f.unit === 'rem' ? `${rd(v / f.root, 4)}rem` : `${rd(v, 2)}px`);
  const lo = Math.min(f.minSize, f.maxSize);
  const hi = Math.max(f.minSize, f.maxSize);
  const vw = rd(slope * 100, 4);
  const mid = intercept === 0 ? `${vw}vw` : `${u(intercept)} ${vw < 0 ? '-' : '+'} ${Math.abs(vw)}vw`;
  return { slope, intercept, css: `clamp(${u(lo)}, ${mid}, ${u(hi)})` };
}

/** What clamp() gives at a viewport width, in px. */
export function clampAt(f: Fluid, vw: number): number {
  const { slope, intercept } = clampParts(f);
  const v = intercept + slope * vw;
  return Math.min(Math.max(f.minSize, f.maxSize), Math.max(Math.min(f.minSize, f.maxSize), v));
}

// ---------- SVG blobs

/** A smooth closed shape through n points on a wobbly circle, as an SVG path in a size × size box. */
export function blobPath(seed: number, points: number, wobble: number, size = 400): string {
  const rnd = seeded(seed);
  const c = size / 2;
  const r = size * 0.4;
  const pts = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    const rr = r * (1 - (wobble / 100) * 0.5 + rnd() * (wobble / 100) * 0.5);
    return [c + Math.cos(a) * rr, c + Math.sin(a) * rr];
  });
  // Catmull-Rom through the points, written as cubic Béziers
  const p = (i: number) => pts[(i + points) % points];
  let d = `M${rd(p(0)[0], 1)},${rd(p(0)[1], 1)}`;
  for (let i = 0; i < points; i++) {
    const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${rd(c1[0], 1)},${rd(c1[1], 1)} ${rd(c2[0], 1)},${rd(c2[1], 1)} ${rd(p2[0], 1)},${rd(p2[1], 1)}`;
  }
  return d + 'Z';
}

// ---------- CSS patterns

export type PatternKind = 'stripes' | 'diagonal' | 'lines' | 'grid' | 'dots' | 'polka' | 'checks' | 'diamonds' | 'zigzag' | 'waves';
export const PATTERNS: { value: PatternKind; label: string }[] = [
  { value: 'stripes', label: 'Stripes' },
  { value: 'diagonal', label: 'Diagonal' },
  { value: 'lines', label: 'Lines' },
  { value: 'grid', label: 'Grid' },
  { value: 'dots', label: 'Dots' },
  { value: 'polka', label: 'Polka' },
  { value: 'checks', label: 'Checks' },
  { value: 'diamonds', label: 'Diamonds' },
  { value: 'zigzag', label: 'Zigzag' },
  { value: 'waves', label: 'Waves' },
];

export interface Pattern {
  kind: PatternKind;
  back: string;
  fore: string;
  /** Size of one tile, px. */
  size: number;
  /** Line width or dot radius, px. */
  weight: number;
}

export interface Layers {
  color: string;
  images: string[];
  sizes: string[];
  positions: string[];
}

export function patternLayers(p: Pattern): Layers {
  const f = p.fore;
  const S = p.size;
  const W = Math.min(p.weight, S);
  const t = 'transparent';
  const sz = `${S}px ${S}px`;
  const L: Layers = { color: p.back, images: [], sizes: [], positions: [] };
  const add = (img: string, size = sz, pos = '0 0') => {
    L.images.push(img);
    L.sizes.push(size);
    L.positions.push(pos);
  };
  switch (p.kind) {
    case 'stripes':
      add(`linear-gradient(90deg, ${f} ${W}px, ${t} ${W}px)`);
      break;
    case 'diagonal':
      add(`repeating-linear-gradient(45deg, ${f} 0 ${W}px, ${t} ${W}px ${S}px)`, 'auto', '0 0');
      break;
    case 'lines':
      add(`linear-gradient(${f} ${W}px, ${t} ${W}px)`);
      break;
    case 'grid':
      add(`linear-gradient(${f} ${W}px, ${t} ${W}px)`);
      add(`linear-gradient(90deg, ${f} ${W}px, ${t} ${W}px)`);
      break;
    case 'dots':
      add(`radial-gradient(circle, ${f} ${W}px, ${t} ${W + 0.5}px)`);
      break;
    case 'polka':
      add(`radial-gradient(circle, ${f} ${W}px, ${t} ${W + 0.5}px)`);
      add(`radial-gradient(circle, ${f} ${W}px, ${t} ${W + 0.5}px)`, sz, `${S / 2}px ${S / 2}px`);
      break;
    case 'checks':
      add(`conic-gradient(${f} 25%, ${t} 0 50%, ${f} 0 75%, ${t} 0)`);
      break;
    case 'diamonds':
      add(`linear-gradient(45deg, ${f} 25%, ${t} 25%, ${t} 75%, ${f} 75%)`);
      add(`linear-gradient(45deg, ${f} 25%, ${t} 25%, ${t} 75%, ${f} 75%)`, sz, `${S / 2}px ${S / 2}px`);
      break;
    case 'zigzag':
      add(`linear-gradient(135deg, ${f} 25%, ${t} 25%)`, sz, `${-S / 2}px 0`);
      add(`linear-gradient(225deg, ${f} 25%, ${t} 25%)`, sz, `${-S / 2}px 0`);
      add(`linear-gradient(315deg, ${f} 25%, ${t} 25%)`);
      add(`linear-gradient(45deg, ${f} 25%, ${t} 25%)`);
      break;
    case 'waves': {
      const a = Math.max(5, Math.min(40, (W / S) * 100));
      const ring = `${t} ${rd(30 - a / 2, 1)}%, ${f} ${rd(30 - a / 2 + 0.5, 1)}%, ${f} ${rd(30 + a / 2, 1)}%, ${t} ${rd(30 + a / 2 + 0.5, 1)}%`;
      add(`radial-gradient(circle at 100% 50%, ${ring})`, `${S}px ${S}px`);
      add(`radial-gradient(circle at 0% 50%, ${ring})`, `${S}px ${S}px`, `${S / 2}px ${S / 2}px`);
      break;
    }
  }
  return L;
}

export function patternCss(p: Pattern): string {
  const L = patternLayers(p);
  const lines = [`background-color: ${L.color};`, `background-image: ${L.images.join(',\n    ')};`];
  if (L.sizes.some((s) => s !== 'auto')) lines.push(`background-size: ${L.sizes.join(', ')};`);
  if (L.positions.some((s) => s !== '0 0')) lines.push(`background-position: ${L.positions.join(', ')};`);
  return lines.join('\n');
}

export const patternStyle = (p: Pattern) => {
  const L = patternLayers(p);
  return { backgroundColor: L.color, backgroundImage: L.images.join(', '), backgroundSize: L.sizes.join(', '), backgroundPosition: L.positions.join(', ') };
};

export { css as colorCss };
