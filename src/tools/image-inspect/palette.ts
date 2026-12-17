import type { RGB } from './colour.ts';

export interface Swatch { c: RGB; share: number }

/** Opaque pixels of a bitmap, scaled down to at most ~maxPx pixels. */
export function samplePixels(bmp: ImageBitmap, maxPx = 40000): Float32Array {
  const s = Math.min(1, Math.sqrt(maxPx / (bmp.width * bmp.height)));
  const w = Math.max(1, Math.round(bmp.width * s));
  const h = Math.max(1, Math.round(bmp.height * s));
  const c = new OffscreenCanvas(w, h);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(bmp, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h * 3);
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    out[n++] = d[i];
    out[n++] = d[i + 1];
    out[n++] = d[i + 2];
  }
  return out.subarray(0, n);
}

/** k-means with k-means++ seeding. Deterministic: the same picture gives the same palette. */
export function kmeans(px: Float32Array, k: number, iters = 16): Swatch[] {
  const n = px.length / 3;
  if (!n) return [];
  k = Math.min(k, n);
  let seed = 12345;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const cent = new Float32Array(k * 3);
  const first = Math.floor(rand() * n);
  cent.set(px.subarray(first * 3, first * 3 + 3), 0);
  const dist = new Float32Array(n).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const dr = px[i * 3] - cent[(c - 1) * 3], dg = px[i * 3 + 1] - cent[(c - 1) * 3 + 1], db = px[i * 3 + 2] - cent[(c - 1) * 3 + 2];
      dist[i] = Math.min(dist[i], dr * dr + dg * dg + db * db);
      sum += dist[i];
    }
    let t = rand() * sum, pick = 0;
    for (let i = 0; i < n; i++) { t -= dist[i]; if (t <= 0) { pick = i; break; } }
    cent.set(px.subarray(pick * 3, pick * 3 + 3), c * 3);
  }
  const label = new Uint16Array(n);
  const count = new Float64Array(k);
  for (let it = 0; it < iters; it++) {
    const sum = new Float64Array(k * 3);
    count.fill(0);
    let moved = 0;
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = px[i * 3] - cent[c * 3], dg = px[i * 3 + 1] - cent[c * 3 + 1], db = px[i * 3 + 2] - cent[c * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bd) { bd = d; best = c; }
      }
      if (label[i] !== best) moved++;
      label[i] = best;
      count[best]++;
      sum[best * 3] += px[i * 3]; sum[best * 3 + 1] += px[i * 3 + 1]; sum[best * 3 + 2] += px[i * 3 + 2];
    }
    for (let c = 0; c < k; c++) if (count[c]) for (let j = 0; j < 3; j++) cent[c * 3 + j] = sum[c * 3 + j] / count[c];
    if (it > 0 && moved === 0) break;
  }
  const out: Swatch[] = [];
  for (let c = 0; c < k; c++) if (count[c]) out.push({ c: [Math.round(cent[c * 3]), Math.round(cent[c * 3 + 1]), Math.round(cent[c * 3 + 2])], share: count[c] / n });
  return out.sort((a, b) => b.share - a.share);
}
