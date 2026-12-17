// The main colours of a picture: k-means in OKLab, the same answer every time.

import { fromOklab, toGamut, toOklab, type Rgb } from './color.ts';

export function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Found {
  color: Rgb;
  /** Share of the picture, 0–1. */
  share: number;
}

/** pixels: RGBA bytes. Transparent pixels are skipped. */
export function extract(pixels: Uint8ClampedArray, k: number, maxSamples = 20000): Found[] {
  // cluster finely, then merge look-alikes, so small accent colours aren't swallowed by big areas
  const fine = cluster(pixels, Math.min(32, k * 3), maxSamples);
  if (!fine.length) return [];
  const merged: { lab: number[]; share: number }[] = [];
  for (const f of fine) {
    const lab = toOklab(f.color);
    const near = merged.find((m) => Math.hypot(m.lab[0] - lab[0], m.lab[1] - lab[1], m.lab[2] - lab[2]) < 0.06);
    if (near) near.share += f.share;
    else merged.push({ lab, share: f.share });
  }
  merged.sort((a, b) => b.share - a.share);
  // take the biggest, then keep adding the colour that is both common and most unlike those taken
  const picked = [merged.shift()!];
  while (picked.length < k && merged.length) {
    let best = 0;
    let score = -1;
    merged.forEach((m, i) => {
      const d = Math.min(...picked.map((p) => Math.hypot(p.lab[0] - m.lab[0], p.lab[1] - m.lab[1], p.lab[2] - m.lab[2])));
      const sc = d * Math.sqrt(m.share);
      if (sc > score) [best, score] = [i, sc];
    });
    picked.push(merged.splice(best, 1)[0]);
  }
  return picked.map((m) => ({ color: toGamut(fromOklab(m.lab as [number, number, number])), share: m.share })).sort((a, b) => b.share - a.share);
}

function cluster(pixels: Uint8ClampedArray, k: number, maxSamples: number): Found[] {
  const n = pixels.length / 4;
  const step = Math.max(1, Math.floor(n / maxSamples));
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i += step) {
    if (pixels[i * 4 + 3] < 128) continue;
    pts.push(toOklab({ r: pixels[i * 4] / 255, g: pixels[i * 4 + 1] / 255, b: pixels[i * 4 + 2] / 255, a: 1 }));
  }
  if (!pts.length) return [];
  const rnd = seeded(42);
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // k-means++ start
  const centres: number[][] = [pts[Math.floor(rnd() * pts.length)]];
  const dist = pts.map((p) => d2(p, centres[0]));
  while (centres.length < Math.min(k, pts.length)) {
    const total = dist.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let r = rnd() * total;
    let i = 0;
    while (r > dist[i] && i < dist.length - 1) r -= dist[i++];
    centres.push(pts[i]);
    pts.forEach((p, j) => (dist[j] = Math.min(dist[j], d2(p, pts[i]))));
  }
  const owner = new Int32Array(pts.length);
  for (let iter = 0; iter < 16; iter++) {
    let moved = false;
    pts.forEach((p, j) => {
      let best = 0;
      let bd = Infinity;
      centres.forEach((c, ci) => {
        const d = d2(p, c);
        if (d < bd) [best, bd] = [ci, d];
      });
      if (owner[j] !== best) moved = true;
      owner[j] = best;
    });
    const sum = centres.map(() => [0, 0, 0, 0]);
    pts.forEach((p, j) => {
      const s = sum[owner[j]];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    sum.forEach((s, ci) => s[3] && (centres[ci] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]));
    if (!moved && iter > 0) break;
  }
  const count = centres.map(() => 0);
  owner.forEach((o) => count[o]++);
  return centres
    .map((c, i) => ({ color: toGamut(fromOklab(c as [number, number, number])), share: count[i] / pts.length }))
    .filter((f) => f.share > 0)
    .sort((a, b) => b.share - a.share);
}
