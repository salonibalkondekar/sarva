// Geometry operations shared by the resize, crop, rotate and frame tools.
import { ctx2d, makeCanvas, type AnyCanvas } from '../../lib/image/canvas.ts';

type Src = CanvasImageSource & { width: number; height: number };

export type FitMode = 'fit' | 'fill' | 'stretch' | 'pad';

/** Resizes to w×h. fit: keep ratio inside (result may be smaller on one side); pad: keep ratio, fill the rest with bg; fill: cover and crop; stretch: ignore ratio. */
export function resizeTo(src: Src, w: number, h: number, mode: FitMode, bg: string | null = null): OffscreenCanvas {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (mode === 'fit') {
    const k = Math.min(w / src.width, h / src.height);
    return scaleHQ(src, src.width * k, src.height * k);
  }
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  if (mode === 'stretch') {
    g.drawImage(scaleHQ(src, w, h), 0, 0);
    return c;
  }
  const k = mode === 'fill' ? Math.max(w / src.width, h / src.height) : Math.min(w / src.width, h / src.height);
  const sw = src.width * k;
  const sh = src.height * k;
  g.drawImage(scaleHQ(src, sw, sh), Math.round((w - sw) / 2), Math.round((h - sh) / 2));
  return c;
}

/** Good-quality downscaling: halves in steps so big reductions stay sharp, not jagged. */
export function scaleHQ(src: Src, w: number, h: number): OffscreenCanvas {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  let cur: Src = src;
  let cw = src.width;
  let ch = src.height;
  while (cw / 2 >= w && ch / 2 >= h) {
    cw = Math.round(cw / 2);
    ch = Math.round(ch / 2);
    const step = makeCanvas(cw, ch);
    const g = ctx2d(step);
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, cw, ch);
    cur = step;
  }
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, w, h);
  return c;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function crop(src: Src, r: Rect): OffscreenCanvas {
  const x = Math.max(0, Math.round(r.x));
  const y = Math.max(0, Math.round(r.y));
  const w = Math.max(1, Math.min(src.width - x, Math.round(r.w)));
  const h = Math.max(1, Math.min(src.height - y, Math.round(r.h)));
  const c = makeCanvas(w, h);
  ctx2d(c).drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}

/** The largest w:h rectangle that fits, centred or around the most detailed area. */
export function ratioRect(src: Src, ratio: number, mode: 'center' | 'smart' = 'center'): Rect {
  let w = src.width;
  let h = w / ratio;
  if (h > src.height) {
    h = src.height;
    w = h * ratio;
  }
  if (mode === 'center') return { x: (src.width - w) / 2, y: (src.height - h) / 2, w, h };
  // Smart: measure edge energy on a small copy, slide the window to the busiest spot.
  const k = Math.min(1, 160 / Math.max(src.width, src.height));
  const sw = Math.max(1, Math.round(src.width * k));
  const sh = Math.max(1, Math.round(src.height * k));
  const small = scaleHQ(src, sw, sh);
  const d = ctx2d(small).getImageData(0, 0, sw, sh).data;
  const lum = new Float32Array(sw * sh);
  for (let i = 0; i < sw * sh; i += 1) lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const energy = new Float32Array(sw * sh);
  for (let y = 1; y < sh - 1; y += 1)
    for (let x = 1; x < sw - 1; x += 1) {
      const i = y * sw + x;
      energy[i] = Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + sw] - lum[i - sw]);
    }
  // Summed-area table for fast window sums.
  const sat = new Float64Array((sw + 1) * (sh + 1));
  for (let y = 0; y < sh; y += 1) {
    let row = 0;
    for (let x = 0; x < sw; x += 1) {
      row += energy[y * sw + x];
      sat[(y + 1) * (sw + 1) + x + 1] = sat[y * (sw + 1) + x + 1] + row;
    }
  }
  const ww = Math.max(1, Math.round(w * k));
  const wh = Math.max(1, Math.round(h * k));
  let best = -1;
  let bx = 0;
  let by = 0;
  for (let y = 0; y + wh <= sh; y += 1)
    for (let x = 0; x + ww <= sw; x += 1) {
      const s = sat[(y + wh) * (sw + 1) + x + ww] - sat[y * (sw + 1) + x + ww] - sat[(y + wh) * (sw + 1) + x] + sat[y * (sw + 1) + x];
      // Slight pull to the centre so flat images still crop sensibly.
      const centre = 1 - 0.15 * (Math.abs(x + ww / 2 - sw / 2) / sw + Math.abs(y + wh / 2 - sh / 2) / sh);
      if (s * centre > best) {
        best = s * centre;
        bx = x;
        by = y;
      }
    }
  return { x: Math.min(src.width - w, bx / k), y: Math.min(src.height - h, by / k), w, h };
}

/** Rotates by any angle. expand: grow the canvas to show every corner; otherwise keep the size (corners cut). */
export function rotate(src: Src, deg: number, expand = true, bg: string | null = null): OffscreenCanvas {
  const a = (((deg % 360) + 360) % 360) * (Math.PI / 180);
  const cos = Math.abs(Math.cos(a));
  const sin = Math.abs(Math.sin(a));
  const exact = Math.abs(deg % 90) < 1e-9;
  let w = expand ? src.width * cos + src.height * sin : src.width;
  let h = expand ? src.width * sin + src.height * cos : src.height;
  if (exact) {
    w = Math.round(w);
    h = Math.round(h);
  }
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
  }
  g.translate(c.width / 2, c.height / 2);
  g.rotate(a);
  g.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

export function flip(src: Src, h: boolean, v: boolean): OffscreenCanvas {
  const c = makeCanvas(src.width, src.height);
  const g = ctx2d(c);
  g.translate(h ? src.width : 0, v ? src.height : 0);
  g.scale(h ? -1 : 1, v ? -1 : 1);
  g.drawImage(src, 0, 0);
  return c;
}

/** A rounded rectangle path with a radius per corner (tl, tr, br, bl). */
export function roundRectPath(g: OffscreenCanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: [number, number, number, number]) {
  const max = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = r.map((v) => Math.max(0, Math.min(max, v)));
  g.beginPath();
  g.moveTo(x + tl, y);
  g.lineTo(x + w - tr, y);
  g.arcTo(x + w, y, x + w, y + tr, tr);
  g.lineTo(x + w, y + h - br);
  g.arcTo(x + w, y + h, x + w - br, y + h, br);
  g.lineTo(x + bl, y + h);
  g.arcTo(x, y + h, x, y + h - bl, bl);
  g.lineTo(x, y + tl);
  g.arcTo(x, y, x + tl, y, tl);
  g.closePath();
}

/** Raises contrast and turns near-white paper pure white (for scanned signatures). */
export function cleanSignature(src: Src, strength: number): OffscreenCanvas {
  const c = makeCanvas(src.width, src.height);
  const g = ctx2d(c);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  // Paper level: a bright percentile of the brightness.
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])] += 1;
  let acc = 0;
  let paper = 255;
  const total = d.length / 4;
  for (let v = 255; v >= 0; v -= 1) {
    acc += hist[v];
    if (acc > total * 0.4) {
      paper = v;
      break;
    }
  }
  const white = Math.max(60, paper - 10 - strength * 0.3);
  const black = Math.max(0, white * (0.35 - strength / 400));
  for (let i = 0; i < d.length; i += 4) {
    for (let k = 0; k < 3; k += 1) {
      const v = (d[i + k] - black) / (white - black);
      d[i + k] = Math.max(0, Math.min(255, v * 255));
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export type { AnyCanvas };

/** Size of the largest upright rectangle inside a w×h picture turned by deg (no empty corners). */
export function innerRect(w: number, h: number, deg: number): { w: number; h: number } {
  const a = Math.abs((((deg % 180) + 180) % 180) * (Math.PI / 180));
  const angle = a > Math.PI / 2 ? Math.PI - a : a;
  if (angle < 1e-9) return { w, h };
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  let wr: number;
  let hr: number;
  if (short <= 2 * sin * cos * long || Math.abs(sin - cos) < 1e-10) {
    const x = 0.5 * short;
    [wr, hr] = w >= h ? [x / sin, x / cos] : [x / cos, x / sin];
  } else {
    const cos2 = cos * cos - sin * sin;
    wr = (w * cos - h * sin) / cos2;
    hr = (h * cos - w * sin) / cos2;
  }
  return { w: Math.floor(Math.abs(wr)), h: Math.floor(Math.abs(hr)) };
}

/** Turn by any angle: expand (whole picture, corners filled), straighten (crop to remove corners), keep (same size). */
export function rotateMode(src: { width: number; height: number } & CanvasImageSource, deg: number, mode: 'expand' | 'straighten' | 'keep', bg: string | null): OffscreenCanvas {
  if (mode === 'straighten') {
    const big = rotate(src, deg, true, null);
    const r = innerRect(src.width, src.height, deg);
    return crop(big, { x: (big.width - r.w) / 2, y: (big.height - r.h) / 2, w: r.w, h: r.h });
  }
  return rotate(src, deg, mode === 'expand', bg);
}
