// Type scales: sizes that grow by a fixed ratio, fixed or fluid, and the code for them.

import { rd } from './color.ts';
import { clampParts, type Fluid } from './css.ts';

export const RATIOS = [
  { value: '1.067', label: 'Minor second', ratio: 1.067 },
  { value: '1.125', label: 'Major second', ratio: 1.125 },
  { value: '1.2', label: 'Minor third', ratio: 1.2 },
  { value: '1.25', label: 'Major third', ratio: 1.25 },
  { value: '1.333', label: 'Perfect fourth', ratio: 1.333 },
  { value: '1.414', label: 'Augmented fourth', ratio: 1.414 },
  { value: '1.5', label: 'Perfect fifth', ratio: 1.5 },
  { value: '1.618', label: 'Golden ratio', ratio: 1.618 },
] as const;

const UP = ['lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl'];
const DOWN = ['sm', 'xs', '2xs', '3xs'];
export const stepName = (i: number) => (i === 0 ? 'base' : i > 0 ? UP[i - 1] : DOWN[-i - 1]);

/** Comfortable line height: looser for small text, tighter for big headings. */
export const leading = (px: number, base: number) => rd(Math.min(1.6, Math.max(1.1, 1.15 + 0.4 * (base / px))), 2);

export interface Step {
  i: number;
  name: string;
  /** px, on large screens when fluid */
  px: number;
  /** px on small screens, when fluid */
  minPx?: number;
  /** rem or px value, or a clamp() */
  value: string;
  lh: number;
}

export interface ScaleOpts {
  base: number;
  ratio: number;
  up: number;
  down: number;
  unit: 'rem' | 'px';
  root: number;
  fluid?: { minBase: number; minRatio: number; minVw: number; maxVw: number };
}

export function typeScale(o: ScaleOpts): Step[] {
  const out: Step[] = [];
  const u = (px: number) => (o.unit === 'rem' ? `${rd(px / o.root, 4)}rem` : `${rd(px, 2)}px`);
  for (let i = o.up; i >= -o.down; i--) {
    const px = o.base * o.ratio ** i;
    const step: Step = { i, name: stepName(i), px: rd(px, 2), value: u(px), lh: leading(px, o.base) };
    if (o.fluid) {
      const minPx = o.fluid.minBase * o.fluid.minRatio ** i;
      const f: Fluid = { minSize: minPx, maxSize: px, minVw: o.fluid.minVw, maxVw: o.fluid.maxVw, root: o.root, unit: o.unit };
      step.minPx = rd(minPx, 2);
      step.value = Math.abs(minPx - px) < 0.01 ? u(px) : clampParts(f).css;
    }
    out.push(step);
  }
  return out;
}

export type ScaleFormat = 'css' | 'tailwind4' | 'tailwind3' | 'scss' | 'json';
export const SCALE_FORMATS: { value: ScaleFormat; label: string }[] = [
  { value: 'css', label: 'CSS' },
  { value: 'tailwind4', label: 'Tailwind 4' },
  { value: 'tailwind3', label: 'Tailwind 3' },
  { value: 'scss', label: 'SCSS' },
  { value: 'json', label: 'JSON' },
];

export function scaleCode(steps: Step[], f: ScaleFormat, family?: string): string {
  switch (f) {
    case 'css':
      return [':root {', ...(family ? [`  --font-text: ${family};`] : []), ...steps.flatMap((s) => [`  --text-${s.name}: ${s.value};`, `  --leading-${s.name}: ${s.lh};`]), '}'].join('\n');
    case 'tailwind4':
      return ['@theme {', ...(family ? [`  --font-text: ${family};`] : []), ...steps.flatMap((s) => [`  --text-${s.name}: ${s.value};`, `  --text-${s.name}--line-height: ${s.lh};`]), '}'].join('\n');
    case 'tailwind3':
      return ['// tailwind.config.js → theme.extend', 'fontSize: {', ...steps.map((s) => `  '${s.name}': ['${s.value}', { lineHeight: '${s.lh}' }],`), '},'].join('\n');
    case 'scss':
      return [...(family ? [`$font-text: ${family};`] : []), ...steps.map((s) => `$text-${s.name}: ${s.value};`)].join('\n');
    case 'json':
      return JSON.stringify(Object.fromEntries(steps.map((s) => [s.name, { size: s.value, px: s.px, lineHeight: s.lh }])), null, 2);
  }
}
