// Layout maths: spacing scales, CSS unit conversion, viewport units, grids and the golden ratio.

import { rd } from './color.ts';
import { clampParts } from './css.ts';

// ---------- spacing scales

export type SpaceMethod = 'linear' | 'ratio' | 'fibonacci';
export type SpaceNames = 'numbers' | 'sizes';
export interface SpaceOpts {
  base: number;
  steps: number;
  method: SpaceMethod;
  ratio: number;
  names: SpaceNames;
  unit: 'px' | 'rem';
  root: number;
  /** Grow between screen sizes: the base on small screens and the widths. */
  fluid?: { minBase: number; minVw: number; maxVw: number };
}
export interface SpaceStep {
  name: string;
  px: number;
  minPx?: number;
  value: string;
}
const SIZE_NAMES = ['3xs', '2xs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl'];

export function spaceScale(o: SpaceOpts): SpaceStep[] {
  const mult: number[] = [];
  if (o.method === 'linear') for (let i = 1; i <= o.steps; i++) mult.push(i);
  else if (o.method === 'ratio') for (let i = 0; i < o.steps; i++) mult.push(o.ratio ** (i - Math.min(2, Math.floor(o.steps / 4))));
  else {
    let a = 1, b = 2;
    for (let i = 0; i < o.steps; i++) {
      mult.push(a / 2);
      [a, b] = [b, a + b];
    }
  }
  const u = (px: number) => (o.unit === 'rem' ? `${rd(px / o.root, 4)}rem` : `${rd(px, 2)}px`);
  // sizes are named around the base (m)
  const mid = mult.findIndex((m) => Math.abs(m - 1) < 1e-9);
  const offset = 4 - (mid >= 0 ? mid : 0);
  return mult.map((m, i) => {
    const px = o.base * m;
    const name = o.names === 'numbers' ? String(o.method === 'linear' ? i + 1 : i) : (SIZE_NAMES[i + offset] ?? `${i + offset - 5}xl`);
    const st: SpaceStep = { name, px: rd(px, 2), value: u(px) };
    if (o.fluid) {
      const minPx = o.fluid.minBase * m;
      st.minPx = rd(minPx, 2);
      st.value = Math.abs(minPx - px) < 0.01 ? u(px) : clampParts({ minSize: minPx, maxSize: px, minVw: o.fluid.minVw, maxVw: o.fluid.maxVw, root: o.root, unit: o.unit }).css;
    }
    return st;
  });
}

export type TokenFormat = 'css' | 'tailwind4' | 'tailwind3' | 'scss' | 'json';
export function spaceCode(steps: SpaceStep[], f: TokenFormat): string {
  switch (f) {
    case 'css':
      return [':root {', ...steps.map((s) => `  --space-${s.name}: ${s.value};`), '}'].join('\n');
    case 'tailwind4':
      return ['@theme {', ...steps.map((s) => `  --spacing-${s.name}: ${s.value};`), '}'].join('\n');
    case 'tailwind3':
      return ['// tailwind.config.js → theme.extend', 'spacing: {', ...steps.map((s) => `  '${s.name}': '${s.value}',`), '},'].join('\n');
    case 'scss':
      return steps.map((s) => `$space-${s.name}: ${s.value};`).join('\n');
    case 'json':
      return JSON.stringify(Object.fromEntries(steps.map((s) => [s.name, s.value])), null, 2);
  }
}

// ---------- CSS units

export type CssUnit = 'px' | 'rem' | 'em' | 'pt' | '%' | 'vw' | 'vh' | 'pc' | 'in' | 'cm' | 'mm';
export interface UnitCtx {
  /** px per rem */
  root: number;
  /** px per em: the parent's font size */
  parent: number;
  vw: number;
  vh: number;
}
const ABS: Partial<Record<CssUnit, number>> = { px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };

export function toPx(v: number, u: CssUnit, c: UnitCtx): number {
  if (ABS[u]) return v * ABS[u]!;
  switch (u) {
    case 'rem':
      return v * c.root;
    case 'em':
      return v * c.parent;
    case '%':
      return (v / 100) * c.parent;
    case 'vw':
      return (v / 100) * c.vw;
    case 'vh':
      return (v / 100) * c.vh;
  }
  return v;
}
export function fromPx(px: number, u: CssUnit, c: UnitCtx): number {
  return px / toPx(1, u, c);
}

/** Change px values in CSS to rem (or em). Values below `skipBelow` px (like 1px borders) stay. */
export function cssPxTo(css: string, to: 'rem' | 'em', base: number, skipBelow: number, places = 4): { css: string; changed: number } {
  let changed = 0;
  // leave comments, strings and url() alone
  const out = css.replace(/(\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\([^)]*\))|(-?\d*\.?\d+)px\b/gi, (m, keep: string | undefined, num: string | undefined) => {
    if (keep) return m;
    const v = Number(num);
    if (v !== 0 && Math.abs(v) < skipBelow) return m;
    changed++;
    return v === 0 ? '0' : `${rd(v / base, places)}${to}`;
  });
  return { css: out, changed };
}

// ---------- viewport

export interface Device {
  name: string;
  w: number;
  h: number;
  /** Height of browser bars that come and go, in px (phones). */
  bars: number;
}
export const DEVICES: Device[] = [
  { name: 'Small phone', w: 360, h: 780, bars: 110 },
  { name: 'iPhone', w: 393, h: 852, bars: 140 },
  { name: 'Large phone', w: 430, h: 932, bars: 140 },
  { name: 'Tablet', w: 820, h: 1180, bars: 80 },
  { name: 'Laptop', w: 1366, h: 768, bars: 0 },
  { name: 'Desktop', w: 1920, h: 1080, bars: 0 },
  { name: 'Wide screen', w: 2560, h: 1440, bars: 0 },
];

// ---------- grids

export type Snap = 'nearest' | 'down' | 'up';
export function snap(v: number, grid: number, how: Snap): number {
  const q = v / grid;
  const n = how === 'down' ? Math.floor(q + 1e-9) : how === 'up' ? Math.ceil(q - 1e-9) : Math.round(q);
  return rd(n * grid, 4);
}
export const numbersIn = (text: string) => [...text.matchAll(/-?\d*\.?\d+/g)].map((m) => Number(m[0])).filter(Number.isFinite);

export interface Columns {
  width: number;
  columns: number;
  gutter: number;
  margin: number;
}
/** Column width for a layout, and whether things land on the grid. */
export function columnLayout(c: Columns, grid: number) {
  const inner = c.width - 2 * c.margin;
  const col = (inner - c.gutter * (c.columns - 1)) / c.columns;
  const onGrid = (v: number) => Math.abs(v / grid - Math.round(v / grid)) < 1e-6;
  // a width that makes the columns land on the grid
  const fitCol = Math.max(grid, Math.round(col / grid) * grid);
  const fitWidth = fitCol * c.columns + c.gutter * (c.columns - 1) + 2 * c.margin;
  return { inner, col, ok: col > 0, colOnGrid: onGrid(col), gutterOnGrid: onGrid(c.gutter), marginOnGrid: onGrid(c.margin), fitCol, fitWidth };
}

// ---------- golden ratio

export const PHI = (1 + Math.sqrt(5)) / 2;
export type GoldenFrom = 'total' | 'long' | 'short';
/** Split or grow a length by the golden ratio. */
export function golden(v: number, from: GoldenFrom) {
  const total = from === 'total' ? v : from === 'long' ? v * PHI : v * PHI * PHI;
  return { total, long: total / PHI, short: total / (PHI * PHI), bigger: total * PHI };
}
/** Golden typography: a line height and best line width from the font size and line width. */
export function goldenType(fontPx: number, widthPx: number) {
  const ideal = (fontPx * PHI) ** 2;
  const lh = PHI - (1 / (2 * PHI)) * (1 - widthPx / ideal);
  return { lineHeight: rd(lh * fontPx, 2), ratio: rd(lh, 3), idealWidth: rd(ideal, 1) };
}
