// Random palettes and writing a palette out as code.

import { fromOklch, toGamut, toHex, type Rgb } from './color.ts';
import { seeded } from './extract.ts';

/** n colours that sit well together: one base hue, spread lightness, modest chroma. */
export function randomColors(seed: number, n: number): Rgb[] {
  const rnd = seeded(seed);
  const base = rnd() * 360;
  const schemes = [
    [0, 30, 60, 180, 210, 240, 300, 330],
    [0, 120, 240, 20, 140, 260, 40, 160],
    [0, 150, 210, 20, 170, 230, 40, 190],
    [0, 15, 30, 45, 60, 75, 90, 105],
    [0, 180, 0, 180, 30, 210, 60, 240],
  ];
  const offsets = schemes[Math.floor(rnd() * schemes.length)];
  const lights = Array.from({ length: n }, (_, i) => 0.3 + (0.62 * (i + 0.5)) / n);
  // shuffle lightness so dark and light colours mix along the row
  for (let i = lights.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [lights[i], lights[j]] = [lights[j], lights[i]];
  }
  return Array.from({ length: n }, (_, i) => {
    const l = lights[i];
    const c = 0.04 + rnd() * 0.15 * (1 - Math.abs(l - 0.62));
    return toGamut(fromOklch([l, c, (base + offsets[i % offsets.length] + rnd() * 12) % 360]));
  });
}

export type ExportFormat = 'css' | 'tailwind' | 'scss' | 'json' | 'hex';
export const EXPORTS: { value: ExportFormat; label: string }[] = [
  { value: 'css', label: 'CSS' },
  { value: 'tailwind', label: 'Tailwind' },
  { value: 'scss', label: 'SCSS' },
  { value: 'json', label: 'JSON' },
  { value: 'hex', label: 'Hex' },
];

/** A safe token name: "Brand Blue" → "brand-blue". */
export const tokenName = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'color';

/** keys are step names (50, 100…) or 1, 2, 3… */
export function exportPalette(items: { key: string | number; color: Rgb }[], f: ExportFormat, name: string): string {
  const n = tokenName(name);
  const rows = items.map((x) => [`${n}-${x.key}`, toHex(x.color)] as const);
  switch (f) {
    case 'css':
      return `:root {\n${rows.map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}`;
    case 'tailwind':
      return `@theme {\n${rows.map(([k, v]) => `  --color-${k}: ${v};`).join('\n')}\n}`;
    case 'scss':
      return rows.map(([k, v]) => `$${k}: ${v};`).join('\n');
    case 'json':
      return JSON.stringify(Object.fromEntries(items.map((x) => [String(x.key), toHex(x.color)])), null, 2);
    case 'hex':
      return rows.map(([, v]) => v).join('\n');
  }
}
