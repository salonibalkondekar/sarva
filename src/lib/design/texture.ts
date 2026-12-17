// Seamless image textures painted from noise. The noise repeats exactly once across the
// picture (a periodic lattice), so the texture tiles without seams.

import { tryParse } from './color.ts';
import { seeded } from './extract.ts';

export type TexKind = 'grain' | 'clouds' | 'paper' | 'concrete' | 'marble' | 'wood';
export const TEX_KINDS: { value: TexKind; label: string }[] = [
  { value: 'grain', label: 'Film grain' },
  { value: 'clouds', label: 'Clouds' },
  { value: 'paper', label: 'Paper' },
  { value: 'concrete', label: 'Concrete' },
  { value: 'marble', label: 'Marble' },
  { value: 'wood', label: 'Wood' },
];

export interface Texture {
  kind: TexKind;
  dark: string;
  light: string;
  /** 1–10: bigger is larger features. */
  scale: number;
  /** 1–6 layers of detail. */
  detail: number;
  /** 0–100, 50 is as made. */
  contrast: number;
  /** 0–100 fine speckle on top. */
  grain: number;
  seed: number;
}

/** Gradient noise on a lattice that wraps every `period` cells. */
class PeriodicNoise {
  private p: Uint16Array;
  private gx: Float32Array;
  private gy: Float32Array;
  constructor(seed: number) {
    const rnd = seeded(seed);
    this.p = new Uint16Array(512);
    const base = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [base[i], base[j]] = [base[j], base[i]];
    }
    for (let i = 0; i < 512; i++) this.p[i] = base[i & 255];
    this.gx = new Float32Array(256);
    this.gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const a = rnd() * Math.PI * 2;
      this.gx[i] = Math.cos(a);
      this.gy[i] = Math.sin(a);
    }
  }
  /** About −0.7…0.7. x and y are in cells; repeats every px cells across and py down. */
  at(x: number, y: number, px: number, py: number): number {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const wx = (v: number) => ((v % px) + px) % px;
    const wy = (v: number) => ((v % py) + py) % py;
    const xi0 = wx(x0) & 255, xi1 = wx(x0 + 1) & 255, yi0 = wy(y0) & 255, yi1 = wy(y0 + 1) & 255;
    const g = (xi: number, yi: number, dx: number, dy: number) => {
      const h = this.p[this.p[xi] + yi];
      return this.gx[h] * dx + this.gy[h] * dy;
    };
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = g(xi0, yi0, fx, fy), b = g(xi1, yi0, fx - 1, fy), c = g(xi0, yi1, fx, fy - 1), d = g(xi1, yi1, fx - 1, fy - 1);
    return a + u * (b - a) + v * (c - a) + u * v * (a - b - c + d);
  }
  /** Layers of noise, each twice as fine; 0…1. Periods must be whole numbers. */
  fbm(x: number, y: number, px: number, py: number, octaves: number): number {
    let sum = 0, amp = 1, norm = 0, f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.at(x * f, y * f, px * f, py * f);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return 0.5 + (sum / norm) * 0.9;
  }
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Paint a size × size texture that tiles seamlessly. */
export function paintTexture(t: Texture, size: number): ImageData {
  const n = new PeriodicNoise(t.seed);
  const rnd = seeded(t.seed ^ 0x9e3779b9);
  const img = new ImageData(size, size);
  const d = img.data;
  const dark = tryParse(t.dark) ?? { r: 0.1, g: 0.1, b: 0.1, a: 1 };
  const light = tryParse(t.light) ?? { r: 0.95, g: 0.95, b: 0.95, a: 1 };
  // features: scale 1 is fine, 10 is large; the lattice period is a whole number of cells
  const P = Math.max(1, Math.round(26 - t.scale * 2.4));
  const oct = Math.max(1, Math.min(6, Math.round(t.detail)));
  const k = t.contrast / 50;
  const grain = t.grain / 100;
  const ringCount = Math.max(2, Math.round(P * 1.5));
  for (let y = 0; y < size; y++) {
    const v0 = (y / size) * P;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * P;
      let v: number;
      switch (t.kind) {
        case 'grain':
          v = 0.5 + (rnd() + rnd() + rnd() - 1.5) * 0.45;
          break;
        case 'clouds':
          v = n.fbm(u, v0, P, P, oct);
          break;
        case 'paper': {
          const fibre = n.fbm(u * 4, v0, P * 4, P, 2);
          v = 0.72 + 0.14 * (n.fbm(u * 2, v0 * 2, P * 2, P * 2, oct) - 0.5) * 2 + 0.06 * (fibre - 0.5) * 2 + (rnd() - 0.5) * 0.05;
          break;
        }
        case 'concrete': {
          v = 0.55 + 0.32 * (n.fbm(u * 2, v0 * 2, P * 2, P * 2, Math.max(oct, 4)) - 0.5) * 2 + (rnd() - 0.5) * 0.12;
          if (rnd() < 0.003) v -= 0.35;
          break;
        }
        case 'marble': {
          const turb = n.fbm(u, v0, P, P, oct);
          v = Math.pow(0.5 + 0.5 * Math.sin(((x + y) / size) * Math.PI * 2 * Math.max(1, Math.round(P / 4)) + turb * 9), 0.35);
          break;
        }
        case 'wood': {
          const turb = n.fbm(u, v0 * 2, P, P * 2, oct);
          const rings = (y / size) * ringCount + turb * 3;
          const f = rings - Math.floor(rings);
          v = 0.35 + 0.5 * Math.pow(f, 2.2) + 0.12 * (n.fbm(u * 8, v0, P * 8, P, 2) - 0.5);
          break;
        }
      }
      if (grain) v += (rnd() - 0.5) * grain * 0.35;
      v = clamp01(0.5 + (v - 0.5) * k);
      const i = (y * size + x) * 4;
      d[i] = Math.round(255 * (dark.r + (light.r - dark.r) * v));
      d[i + 1] = Math.round(255 * (dark.g + (light.g - dark.g) * v));
      d[i + 2] = Math.round(255 * (dark.b + (light.b - dark.b) * v));
      d[i + 3] = 255;
    }
  }
  return img;
}

export const TEX_START: Texture = { kind: 'paper', dark: '#c8bda8', light: '#fbf8f1', scale: 5, detail: 4, contrast: 50, grain: 20, seed: 7 };
