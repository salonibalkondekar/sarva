// Hitting a file size: try qualities (binary search), then make the picture smaller if needed.
import { encodeCanvas, type AnyCanvas } from '../../lib/image/convert.ts';
import type { OutFormat } from '../../lib/image/formats.ts';
import { scaleHQ } from './ops.ts';
import { zlibSync } from 'fflate';

export interface Squeezed {
  blob: Blob;
  quality: number;
  width: number;
  height: number;
  /** True when the target was met. */
  ok: boolean;
}

export async function encodeToTarget(
  canvas: AnyCanvas,
  format: OutFormat,
  maxBytes: number,
  opts: { minBytes?: number; allowShrink?: boolean; minQuality?: number; background?: string | null; progress?: (m: string) => void } = {},
): Promise<Squeezed> {
  const minQ = opts.minQuality ?? 8;
  let cur: AnyCanvas = canvas;
  for (let round = 0; round < 8; round += 1) {
    let lo = minQ;
    let hi = 98;
    let best: { blob: Blob; q: number } | null = null;
    let smallest: { blob: Blob; q: number } | null = null;
    // Quick exit: highest quality already fits.
    const top = await encodeCanvas(cur, format, { quality: hi, background: opts.background });
    if (top.size <= maxBytes) best = { blob: top, q: hi };
    else {
      for (let i = 0; i < 7 && lo <= hi; i += 1) {
        const q = Math.round((lo + hi) / 2);
        opts.progress?.(`Trying quality ${q}…`);
        const b = await encodeCanvas(cur, format, { quality: q, background: opts.background });
        if (!smallest || b.size < smallest.blob.size) smallest = { blob: b, q };
        if (b.size <= maxBytes) {
          best = { blob: b, q };
          lo = q + 1;
        } else hi = q - 1;
      }
      if (!best) {
        const b = await encodeCanvas(cur, format, { quality: minQ, background: opts.background });
        if (b.size <= maxBytes) best = { blob: b, q: minQ };
        else if (!smallest || b.size < smallest.blob.size) smallest = { blob: b, q: minQ };
      }
    }
    if (best) {
      // Too small for a required minimum? Use the highest quality that still fits (already chosen), else report.
      return { blob: best.blob, quality: best.q, width: cur.width, height: cur.height, ok: !opts.minBytes || best.blob.size >= opts.minBytes };
    }
    if (!opts.allowShrink || cur.width < 16 || cur.height < 16) {
      return { blob: smallest!.blob, quality: smallest!.q, width: cur.width, height: cur.height, ok: false };
    }
    const k = Math.max(0.5, Math.min(0.92, Math.sqrt(maxBytes / smallest!.blob.size) * 0.95));
    opts.progress?.('Making the picture smaller to reach the size…');
    cur = scaleHQ(cur, cur.width * k, cur.height * k);
  }
  const b = await encodeCanvas(cur, format, { quality: minQ, background: opts.background });
  return { blob: b, quality: minQ, width: cur.width, height: cur.height, ok: b.size <= maxBytes };
}

/** PNG with at most `colors` colours (8-bit palette). Often 60–80% smaller for graphics and screenshots. */
export async function palettePng(canvas: AnyCanvas, colors = 256): Promise<Blob> {
  // @ts-ignore gifenc ships no type declarations
  const { quantize, applyPalette } = await import('gifenc');
  const c = new OffscreenCanvas(canvas.width, canvas.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(canvas, 0, 0);
  const { width: w, height: h } = c;
  const rgba = new Uint8Array(g.getImageData(0, 0, w, h).data.buffer);
  const palette: number[][] = quantize(rgba, colors, { format: 'rgba4444' });
  const index: Uint8Array = applyPalette(rgba, palette, 'rgba4444');
  const raw = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w + 1)] = 0;
    raw.set(index.subarray(y * w, y * w + w), y * (w + 1) + 1);
  }
  const plte = new Uint8Array(palette.length * 3);
  palette.forEach((p, i) => plte.set([p[0], p[1], p[2]], i * 3));
  const hasAlpha = palette.some((p) => p.length > 3 && p[3] < 255);
  const trns = hasAlpha ? new Uint8Array(palette.map((p) => (p.length > 3 ? p[3] : 255))) : null;
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 3;
  const parts: Uint8Array[] = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('PLTE', plte)];
  if (trns) parts.push(chunk('tRNS', trns));
  parts.push(chunk('IDAT', zlibSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0)));
  return new Blob(parts as BlobPart[], { type: 'image/png' });
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let c = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i += 1) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  dv.setUint32(8 + data.length, (c ^ 0xffffffff) >>> 0);
  return out;
}

/** Similarity of two pictures, 0–1 (1 = identical): a simple SSIM on 8×8 blocks of brightness, at a reduced size. */
export async function similarity(a: AnyCanvas, b: Blob | AnyCanvas): Promise<number> {
  const side = 512;
  const k = Math.min(1, side / Math.max(a.width, a.height));
  const w = Math.max(8, Math.round(a.width * k));
  const h = Math.max(8, Math.round(a.height * k));
  const luma = async (src: CanvasImageSource) => {
    const c = new OffscreenCanvas(w, h);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.drawImage(src, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const y = new Float32Array(w * h);
    for (let i = 0; i < w * h; i += 1) y[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return y;
  };
  const bmp = b instanceof Blob ? await createImageBitmap(b) : b;
  const [x, y] = [await luma(a), await luma(bmp)];
  if (bmp instanceof ImageBitmap) bmp.close();
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  let sum = 0;
  let n = 0;
  for (let by = 0; by + 8 <= h; by += 8)
    for (let bx = 0; bx + 8 <= w; bx += 8) {
      let mx = 0, my = 0;
      for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) { const p = (by + j) * w + bx + i; mx += x[p]; my += y[p]; }
      mx /= 64; my /= 64;
      let vx = 0, vy = 0, cov = 0;
      for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) { const p = (by + j) * w + bx + i; const dx = x[p] - mx, dy = y[p] - my; vx += dx * dx; vy += dy * dy; cov += dx * dy; }
      vx /= 63; vy /= 63; cov /= 63;
      sum += ((2 * mx * my + C1) * (2 * cov + C2)) / ((mx * mx + my * my + C1) * (vx + vy + C2));
      n += 1;
    }
  return n ? sum / n : 1;
}
