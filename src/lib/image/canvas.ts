// Small canvas helpers shared by the image tools.
import type { AnyCanvas } from './convert.ts';

export function makeCanvas(w: number, h: number): OffscreenCanvas {
  return new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

export function ctx2d(c: OffscreenCanvas): OffscreenCanvasRenderingContext2D {
  return c.getContext('2d', { willReadFrequently: true })!;
}

/** Copies a picture onto a new canvas, optionally scaled. */
export function toCanvas(src: CanvasImageSource & { width: number; height: number }, w = src.width, h = src.height): OffscreenCanvas {
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Runs a per-pixel function over a picture: fn gets [r,g,b,a] views into the data. */
export function mapPixels(src: CanvasImageSource & { width: number; height: number }, fn: (d: Uint8ClampedArray, i: number) => void): OffscreenCanvas {
  const c = toCanvas(src);
  const g = ctx2d(c);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) fn(d, i);
  g.putImageData(img, 0, 0);
  return c;
}

/** Uses a CSS filter string (e.g. "blur(4px) contrast(120%)"); fast, done by the browser. */
export function cssFilter(src: CanvasImageSource & { width: number; height: number }, filter: string): OffscreenCanvas {
  const c = makeCanvas(src.width, src.height);
  const g = ctx2d(c);
  g.filter = filter;
  g.drawImage(src, 0, 0);
  return c;
}

export type { AnyCanvas };
