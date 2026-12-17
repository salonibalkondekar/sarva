// Sarva's image filter library. Every function works on ImageData in place
// (or returns new ImageData) so tools, galleries and tests all share it.
// Pixel amounts (radius, block size…) are in full-size pixels; tools pass
// `scale` so the smaller on-screen preview looks the same as the saved file.
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';

export type Img = ImageData;
type Src = CanvasImageSource & { width: number; height: number };

export function readPixels(src: Src): Img {
  const c = makeCanvas(src.width, src.height);
  const g = ctx2d(c);
  g.drawImage(src, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

export function toCanvasFrom(img: Img): OffscreenCanvas {
  const c = makeCanvas(img.width, img.height);
  ctx2d(c).putImageData(img, 0, 0);
  return c;
}

/** Reads a picture, runs fn on its pixels, returns a canvas. */
export function apply(src: Src, fn: (img: Img) => Img | void): OffscreenCanvas {
  const img = readPixels(src);
  return toCanvasFrom(fn(img) ?? img);
}

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
export const hexRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '').padEnd(6, '0');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Blends the filtered pixels back with the original by amount (0–1). */
export function mix(orig: Img, out: Img, amount: number): Img {
  if (amount >= 1) return out;
  const a = Math.max(0, amount);
  const o = orig.data;
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = o[i] + (d[i] - o[i]) * a;
    d[i + 1] = o[i + 1] + (d[i + 1] - o[i + 1]) * a;
    d[i + 2] = o[i + 2] + (d[i + 2] - o[i + 2]) * a;
  }
  return out;
}

export const copy = (img: Img) => new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);

// ---- Colour --------------------------------------------------------------

export function grayscale(img: Img, amount = 1): Img {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = lum(d[i], d[i + 1], d[i + 2]);
    d[i] += (y - d[i]) * amount;
    d[i + 1] += (y - d[i + 1]) * amount;
    d[i + 2] += (y - d[i + 2]) * amount;
  }
  return img;
}

export function sepia(img: Img, amount = 1): Img {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const sr = 0.393 * r + 0.769 * g + 0.189 * b;
    const sg = 0.349 * r + 0.686 * g + 0.168 * b;
    const sb = 0.272 * r + 0.534 * g + 0.131 * b;
    d[i] = r + (sr - r) * amount;
    d[i + 1] = g + (sg - g) * amount;
    d[i + 2] = b + (sb - b) * amount;
  }
  return img;
}

export function invert(img: Img): Img {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
  }
  return img;
}

export interface Adjust {
  brightness?: number; // -100..100
  contrast?: number; // -100..100
  saturation?: number; // -100..100
  warmth?: number; // -100..100 (blue ↔ orange)
  tint?: number; // -100..100 (green ↔ magenta)
  fade?: number; // 0..100 lifts blacks
  exposure?: number; // -100..100
}

export function adjust(img: Img, a: Adjust): Img {
  const d = img.data;
  const br = (a.brightness ?? 0) * 1.28;
  const c = (a.contrast ?? 0) * 2.55;
  const cf = (259 * (c + 255)) / (255 * (259 - c));
  const sat = 1 + (a.saturation ?? 0) / 100;
  const warm = (a.warmth ?? 0) * 0.3;
  const tint = (a.tint ?? 0) * 0.3;
  const fade = (a.fade ?? 0) * 0.6;
  const exp = Math.pow(2, (a.exposure ?? 0) / 50);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * exp + br, g = d[i + 1] * exp + br, b = d[i + 2] * exp + br;
    r = cf * (r - 128) + 128;
    g = cf * (g - 128) + 128;
    b = cf * (b - 128) + 128;
    const y = lum(r, g, b);
    r = y + (r - y) * sat;
    g = y + (g - y) * sat;
    b = y + (b - y) * sat;
    r += warm;
    b -= warm;
    g -= tint;
    r += tint * 0.5;
    b += tint * 0.5;
    if (fade) {
      r = fade + (r * (255 - fade)) / 255;
      g = fade + (g * (255 - fade)) / 255;
      b = fade + (b * (255 - fade)) / 255;
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  return img;
}

export function duotone(img: Img, dark: string, light: string): Img {
  const [r1, g1, b1] = hexRgb(dark);
  const [r2, g2, b2] = hexRgb(light);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const t = lum(d[i], d[i + 1], d[i + 2]) / 255;
    d[i] = r1 + (r2 - r1) * t;
    d[i + 1] = g1 + (g2 - g1) * t;
    d[i + 2] = b1 + (b2 - b1) * t;
  }
  return img;
}

export function posterize(img: Img, levels: number): Img {
  const n = Math.max(2, Math.round(levels));
  const step = 255 / (n - 1);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.round(d[i] / step) * step;
    d[i + 1] = Math.round(d[i + 1] / step) * step;
    d[i + 2] = Math.round(d[i + 2] / step) * step;
  }
  return img;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function threshold(img: Img, level: number, dither: 'none' | 'floyd' | 'ordered' = 'none', dark = '#000000', light = '#ffffff'): Img {
  const { width: w, height: h, data: d } = img;
  const D = hexRgb(dark);
  const L = hexRgb(light);
  const g = new Float32Array(w * h);
  for (let i = 0, p = 0; p < g.length; i += 4, p += 1) g[p] = lum(d[i], d[i + 1], d[i + 2]);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = y * w + x;
      let t = level;
      if (dither === 'ordered') t = level + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 128;
      const on = g[p] >= t;
      if (dither === 'floyd') {
        const err = g[p] - (on ? 255 : 0);
        if (x + 1 < w) g[p + 1] += (err * 7) / 16;
        if (y + 1 < h) {
          if (x > 0) g[p + w - 1] += (err * 3) / 16;
          g[p + w] += (err * 5) / 16;
          if (x + 1 < w) g[p + w + 1] += err / 16;
        }
      }
      const c = on ? L : D;
      d[p * 4] = c[0];
      d[p * 4 + 1] = c[1];
      d[p * 4 + 2] = c[2];
    }
  }
  return img;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const dd = max - min;
  const s = l > 0.5 ? dd / (2 - max - min) : dd / (max + min);
  let h = max === r ? (g - b) / dd + (g < b ? 6 : 0) : max === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
  h /= 6;
  return [h, s, l];
}
function hue2rgb(p: number, q: number, t: number) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3) * 255, hue2rgb(p, q, h) * 255, hue2rgb(p, q, h - 1 / 3) * 255];
}

export function hueShift(img: Img, degrees: number, saturation = 0, lightness = 0): Img {
  const d = img.data;
  const dh = degrees / 360;
  const sk = 1 + saturation / 100;
  const lk = lightness / 100;
  for (let i = 0; i < d.length; i += 4) {
    let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
    h = (h + dh + 1) % 1;
    s = Math.min(1, s * sk);
    l = lk >= 0 ? l + (1 - l) * lk : l * (1 + lk);
    const [r, g, b] = hslToRgb(h, s, l);
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  return img;
}

/** Recolours with one hue, keeping light and dark. */
export function colorize(img: Img, hue: number, saturation: number, amount = 1): Img {
  const d = img.data;
  const h = hue / 360;
  const s = saturation / 100;
  for (let i = 0; i < d.length; i += 4) {
    const l = lum(d[i], d[i + 1], d[i + 2]) / 255;
    const [r, g, b] = hslToRgb(h, s, l);
    d[i] += (r - d[i]) * amount;
    d[i + 1] += (g - d[i + 1]) * amount;
    d[i + 2] += (b - d[i + 2]) * amount;
  }
  return img;
}

export function gamma(img: Img, r: number, g = r, b = r): Img {
  const lut = (gm: number) => Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * Math.pow(v / 255, 1 / Math.max(0.05, gm)));
  const R = lut(r), G = lut(g), B = lut(b);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = R[d[i]]; d[i + 1] = G[d[i + 1]]; d[i + 2] = B[d[i + 2]];
  }
  return img;
}

export function solarize(img: Img, level = 128): Img {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > level) d[i] = 255 - d[i];
    if (d[i + 1] > level) d[i + 1] = 255 - d[i + 1];
    if (d[i + 2] > level) d[i + 2] = 255 - d[i + 2];
  }
  return img;
}

// ---- Blur and kernels ------------------------------------------------------

function boxBlurH(src: Float32Array, dst: Float32Array, w: number, h: number, r: number) {
  const k = 1 / (r + r + 1);
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let c = 0; c < 4; c += 1) {
      let acc = 0;
      for (let x = -r; x <= r; x += 1) acc += src[(row + Math.min(w - 1, Math.max(0, x))) * 4 + c];
      for (let x = 0; x < w; x += 1) {
        dst[(row + x) * 4 + c] = acc * k;
        const add = Math.min(w - 1, x + r + 1);
        const sub = Math.max(0, x - r);
        acc += src[(row + add) * 4 + c] - src[(row + sub) * 4 + c];
      }
    }
  }
}
function boxBlurV(src: Float32Array, dst: Float32Array, w: number, h: number, r: number) {
  const k = 1 / (r + r + 1);
  for (let x = 0; x < w; x += 1) {
    for (let c = 0; c < 4; c += 1) {
      let acc = 0;
      for (let y = -r; y <= r; y += 1) acc += src[(Math.min(h - 1, Math.max(0, y)) * w + x) * 4 + c];
      for (let y = 0; y < h; y += 1) {
        dst[(y * w + x) * 4 + c] = acc * k;
        const add = Math.min(h - 1, y + r + 1);
        const sub = Math.max(0, y - r);
        acc += src[(add * w + x) * 4 + c] - src[(sub * w + x) * 4 + c];
      }
    }
  }
}

/** Gaussian-like blur from three box passes (fast at any radius). Alpha is premultiplied so edges stay clean. */
export function gaussianBlur(img: Img, radius: number): Img {
  if (radius < 0.5) return img;
  const { width: w, height: h, data: d } = img;
  const a = new Float32Array(d.length);
  for (let i = 0; i < d.length; i += 4) {
    const al = d[i + 3] / 255;
    a[i] = d[i] * al; a[i + 1] = d[i + 1] * al; a[i + 2] = d[i + 2] * al; a[i + 3] = d[i + 3];
  }
  const b = new Float32Array(d.length);
  // Box sizes for 3 passes approximating sigma = radius / 2 … use radius as sigma-ish.
  const sigma = radius / 2;
  const wIdeal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl -= 1;
  const m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
  for (let pass = 0; pass < 3; pass += 1) {
    const r = Math.max(0, ((pass < m ? wl : wl + 2) - 1) / 2);
    boxBlurH(a, b, w, h, r);
    boxBlurV(b, a, w, h, r);
  }
  for (let i = 0; i < d.length; i += 4) {
    const al = a[i + 3] / 255;
    d[i] = al ? a[i] / al : 0; d[i + 1] = al ? a[i + 1] / al : 0; d[i + 2] = al ? a[i + 2] / al : 0; d[i + 3] = a[i + 3];
  }
  return img;
}

export function motionBlur(img: Img, length: number, angleDeg: number): Img {
  const n = Math.max(1, Math.round(length));
  if (n < 2) return img;
  const { width: w, height: h } = img;
  const src = copy(img).data;
  const d = img.data;
  const dx = Math.cos((angleDeg * Math.PI) / 180);
  const dy = Math.sin((angleDeg * Math.PI) / 180);
  const steps = Math.min(n, 120);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let s = 0; s < steps; s += 1) {
        const t = (s / (steps - 1) - 0.5) * n;
        const sx = Math.min(w - 1, Math.max(0, Math.round(x + dx * t)));
        const sy = Math.min(h - 1, Math.max(0, Math.round(y + dy * t)));
        const j = (sy * w + sx) * 4;
        r += src[j]; g += src[j + 1]; b += src[j + 2]; a += src[j + 3];
      }
      const i = (y * w + x) * 4;
      d[i] = r / steps; d[i + 1] = g / steps; d[i + 2] = b / steps; d[i + 3] = a / steps;
    }
  }
  return img;
}

/** 3×3 convolution on colour channels (alpha kept). */
export function convolve(img: Img, k: number[], bias = 0, divisor = 1): Img {
  const { width: w, height: h } = img;
  const src = copy(img).data;
  const d = img.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        let acc = 0;
        for (let ky = -1; ky <= 1; ky += 1) {
          const sy = Math.min(h - 1, Math.max(0, y + ky));
          for (let kx = -1; kx <= 1; kx += 1) {
            const sx = Math.min(w - 1, Math.max(0, x + kx));
            acc += src[(sy * w + sx) * 4 + c] * k[(ky + 1) * 3 + kx + 1];
          }
        }
        d[(y * w + x) * 4 + c] = acc / divisor + bias;
      }
    }
  }
  return img;
}

/** Unsharp mask: adds back the difference from a blurred copy. */
export function sharpen(img: Img, amount: number, radius: number, thresh = 0): Img {
  const blurred = gaussianBlur(copy(img), Math.max(0.5, radius));
  const d = img.data;
  const b = blurred.data;
  const k = amount / 100;
  for (let i = 0; i < d.length; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      const diff = d[i + c] - b[i + c];
      if (Math.abs(diff) >= thresh) d[i + c] = clamp(d[i + c] + diff * k);
    }
  }
  return img;
}

export function emboss(img: Img, strength: number, angleDeg: number, grey = true): Img {
  const { width: w, height: h } = img;
  const src = copy(img).data;
  const d = img.data;
  const dx = Math.round(Math.cos((angleDeg * Math.PI) / 180) * 1.5);
  const dy = Math.round(-Math.sin((angleDeg * Math.PI) / 180) * 1.5);
  const k = strength / 50;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const ax = Math.min(w - 1, Math.max(0, x - dx)), ay = Math.min(h - 1, Math.max(0, y - dy));
      const bx = Math.min(w - 1, Math.max(0, x + dx)), by = Math.min(h - 1, Math.max(0, y + dy));
      const ja = (ay * w + ax) * 4, jb = (by * w + bx) * 4;
      if (grey) {
        const v = 128 + (lum(src[jb], src[jb + 1], src[jb + 2]) - lum(src[ja], src[ja + 1], src[ja + 2])) * k;
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        for (let c = 0; c < 3; c += 1) d[i + c] = src[i + c] + (src[jb + c] - src[ja + c]) * k;
      }
    }
  }
  return img;
}

export function edges(img: Img, method: 'sobel' | 'laplacian', strength = 1, invertOut = false, colour = false): Img {
  const { width: w, height: h } = img;
  const src = copy(img).data;
  const g = new Float32Array(w * h);
  for (let p = 0, i = 0; p < g.length; p += 1, i += 4) g[p] = lum(src[i], src[i + 1], src[i + 2]);
  const d = img.data;
  const at = (x: number, y: number) => g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let v: number;
      if (method === 'sobel') {
        const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
        const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
        v = Math.hypot(gx, gy) * strength;
      } else {
        v = Math.abs(4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1)) * 2 * strength;
      }
      v = Math.min(255, v);
      const i = (y * w + x) * 4;
      if (colour) {
        const k = v / 255;
        d[i] = src[i] * k; d[i + 1] = src[i + 1] * k; d[i + 2] = src[i + 2] * k;
        if (invertOut) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
      } else {
        const o = invertOut ? 255 - v : v;
        d[i] = d[i + 1] = d[i + 2] = o;
      }
    }
  }
  return img;
}

/** Pencil drawing: colour-dodge of the grey picture with its blurred negative. */
export function pencil(img: Img, radius: number, darkness: number, colour: boolean): Img {
  const orig = copy(img);
  const grey = grayscale(copy(img));
  const inv = gaussianBlur(invert(copy(grey)), Math.max(1, radius));
  const d = img.data, gd = grey.data, id = inv.data, od = orig.data;
  const k = 1 + darkness / 50;
  for (let i = 0; i < d.length; i += 4) {
    const base = gd[i];
    const top = id[i];
    let v = top >= 255 ? 255 : Math.min(255, (base * 255) / (255 - top));
    v = 255 - (255 - v) * k;
    v = clamp(v);
    if (colour) {
      const t = v / 255;
      d[i] = clamp(255 - (255 - od[i]) * (1 - t) * 1.1);
      d[i + 1] = clamp(255 - (255 - od[i + 1]) * (1 - t) * 1.1);
      d[i + 2] = clamp(255 - (255 - od[i + 2]) * (1 - t) * 1.1);
    } else {
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }
  return img;
}

export function pixelate(img: Img, block: number, rect?: { x: number; y: number; w: number; h: number }): Img {
  const n = Math.max(1, Math.round(block));
  if (n < 2) return img;
  const { width: W, height: H, data: d } = img;
  const x0 = rect ? Math.max(0, Math.floor(rect.x * W)) : 0;
  const y0 = rect ? Math.max(0, Math.floor(rect.y * H)) : 0;
  const x1 = rect ? Math.min(W, Math.ceil((rect.x + rect.w) * W)) : W;
  const y1 = rect ? Math.min(H, Math.ceil((rect.y + rect.h) * H)) : H;
  for (let by = y0; by < y1; by += n) {
    for (let bx = x0; bx < x1; bx += n) {
      const ex = Math.min(x1, bx + n), ey = Math.min(y1, by + n);
      let r = 0, g = 0, b = 0, a = 0, c = 0;
      for (let y = by; y < ey; y += 1) for (let x = bx; x < ex; x += 1) {
        const i = (y * W + x) * 4;
        r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; c += 1;
      }
      r /= c; g /= c; b /= c; a /= c;
      for (let y = by; y < ey; y += 1) for (let x = bx; x < ex; x += 1) {
        const i = (y * W + x) * 4;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
      }
    }
  }
  return img;
}

export function vignette(img: Img, amount: number, size: number, softness: number, color = '#000000'): Img {
  const { width: w, height: h, data: d } = img;
  const [cr, cg, cb] = hexRgb(color);
  const cx = w / 2, cy = h / 2;
  const maxD = Math.hypot(cx, cy);
  const inner = Math.max(0, size / 100) * 0.9;
  const soft = Math.max(0.02, softness / 100);
  const k = amount / 100;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dist = Math.hypot((x - cx) / cx, (y - cy) / cy) / Math.SQRT2 * (maxD / maxD);
      let t = (dist - inner) / soft;
      t = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      t *= k;
      const i = (y * w + x) * 4;
      d[i] += (cr - d[i]) * t;
      d[i + 1] += (cg - d[i + 1]) * t;
      d[i + 2] += (cb - d[i + 2]) * t;
    }
  }
  return img;
}

/** Repeatable noise for a cell: same seed and position → same value. */
function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

/** Film grain. `scale` keeps the grain pattern the same in preview and full size. */
export function grain(img: Img, amount: number, size: number, mono: boolean, seed: number, scale = 1): Img {
  const { width: w, height: h, data: d } = img;
  const cell = Math.max(1, size) * scale;
  const k = amount * 1.2;
  for (let y = 0; y < h; y += 1) {
    const gy = Math.floor(y / cell);
    for (let x = 0; x < w; x += 1) {
      const gx = Math.floor(x / cell);
      const i = (y * w + x) * 4;
      // Grain shows most in the mid-tones, as on film.
      const l = lum(d[i], d[i + 1], d[i + 2]) / 255;
      const m = 0.4 + 2.4 * l * (1 - l);
      if (mono) {
        const n = hash(gx, gy, seed) * k * m;
        d[i] += n; d[i + 1] += n; d[i + 2] += n;
      } else {
        d[i] += hash(gx, gy, seed) * k * m;
        d[i + 1] += hash(gx, gy, seed + 7) * k * m;
        d[i + 2] += hash(gx, gy, seed + 13) * k * m;
      }
    }
  }
  return img;
}

export function rgbSplit(img: Img, offset: number, angleDeg = 0): Img {
  const { width: w, height: h } = img;
  const src = copy(img).data;
  const d = img.data;
  const dx = Math.round(Math.cos((angleDeg * Math.PI) / 180) * offset);
  const dy = Math.round(Math.sin((angleDeg * Math.PI) / 180) * offset);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const rx = Math.min(w - 1, Math.max(0, x + dx)), ry = Math.min(h - 1, Math.max(0, y + dy));
      const bx = Math.min(w - 1, Math.max(0, x - dx)), by = Math.min(h - 1, Math.max(0, y - dy));
      d[i] = src[(ry * w + rx) * 4];
      d[i + 2] = src[(by * w + bx) * 4 + 2];
    }
  }
  return img;
}

// ---- Halftone (drawn as shapes) ---------------------------------------------

export type DotShape = 'circle' | 'square' | 'line' | 'diamond';

/** Halftone print look. Draws dots on a new canvas; `dot` is the cell size in full-size pixels. */
export function halftone(src: Src, dot: number, angleDeg: number, shape: DotShape, mode: 'mono' | 'cmyk', ink = '#111111', paper = '#ffffff'): OffscreenCanvas {
  const w = src.width, h = src.height;
  const img = readPixels(src);
  const out = makeCanvas(w, h);
  const g = ctx2d(out);
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  const cell = Math.max(2, dot);
  const sample = (x: number, y: number) => {
    const sx = Math.min(w - 1, Math.max(0, Math.round(x)));
    const sy = Math.min(h - 1, Math.max(0, Math.round(y)));
    const i = (sy * w + sx) * 4;
    return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
  };
  const screens: { angle: number; color: string; value: (p: number[]) => number; op: GlobalCompositeOperation }[] =
    mode === 'cmyk'
      ? [
          { angle: angleDeg + 15, color: '#00aeef', value: (p) => cmyk(p)[0], op: 'multiply' },
          { angle: angleDeg + 75, color: '#ec008c', value: (p) => cmyk(p)[1], op: 'multiply' },
          { angle: angleDeg, color: '#fff200', value: (p) => cmyk(p)[2], op: 'multiply' },
          { angle: angleDeg + 45, color: '#231f20', value: (p) => cmyk(p)[3], op: 'multiply' },
        ]
      : [{ angle: angleDeg + 45, color: ink, value: (p) => 1 - lum(p[0], p[1], p[2]) / 255, op: 'source-over' }];
  const diag = Math.hypot(w, h);
  for (const sc of screens) {
    g.globalCompositeOperation = sc.op;
    g.fillStyle = sc.color;
    g.strokeStyle = sc.color;
    const a = (sc.angle * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    for (let v = -diag; v < diag; v += cell) {
      for (let u = -diag; u < diag; u += cell) {
        // Grid point in rotated space → image space.
        const x = w / 2 + u * cos - v * sin;
        const y = h / 2 + u * sin + v * cos;
        if (x < -cell || y < -cell || x > w + cell || y > h + cell) continue;
        const p = sample(x, y);
        if (p[3] < 8) continue;
        const t = Math.max(0, Math.min(1, sc.value(p)));
        if (t < 0.02) continue;
        g.beginPath();
        if (shape === 'circle') {
          g.arc(x, y, (cell / 2) * Math.sqrt(t) * 1.42, 0, Math.PI * 2);
          g.fill();
        } else if (shape === 'square' || shape === 'diamond') {
          const s = cell * Math.sqrt(t);
          g.save();
          g.translate(x, y);
          g.rotate(a + (shape === 'diamond' ? Math.PI / 4 : 0));
          g.fillRect(-s / 2, -s / 2, s, s);
          g.restore();
        } else {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          g.fillRect(-cell / 2, (-cell / 2) * t, cell, cell * t);
          g.restore();
        }
      }
    }
  }
  g.globalCompositeOperation = 'source-over';
  return out;
}

function cmyk(p: number[]): [number, number, number, number] {
  const r = p[0] / 255, g = p[1] / 255, b = p[2] / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}

// ---- Colour vision ----------------------------------------------------------

export type Vision = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

// Machado, Oliveira & Fernandes (2009), severity 1.0, for linear RGB.
const MACHADO: Record<string, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

const toLin = Float32Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});
const toSrgb = (c: number) => clamp(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055));

export function simulateVision(img: Img, type: Vision): Img {
  if (type === 'normal') return img;
  const d = img.data;
  const m = MACHADO[type];
  for (let i = 0; i < d.length; i += 4) {
    const r = toLin[d[i]], g = toLin[d[i + 1]], b = toLin[d[i + 2]];
    if (type === 'achromatopsia') {
      const y = toSrgb(0.2126 * r + 0.7152 * g + 0.0722 * b);
      d[i] = d[i + 1] = d[i + 2] = y;
    } else {
      d[i] = toSrgb(m[0] * r + m[1] * g + m[2] * b);
      d[i + 1] = toSrgb(m[3] * r + m[4] * g + m[5] * b);
      d[i + 2] = toSrgb(m[6] * r + m[7] * g + m[8] * b);
    }
  }
  return img;
}

// ---- Blends used by presets ---------------------------------------------------

/** Duotone mixed over the original by amount. */
export function duotoneBlend(img: Img, dark: string, light: string, amount: number): Img {
  const orig = copy(img);
  duotone(img, dark, light);
  return mix(orig, img, amount);
}

/** Maps brightness to a colour gradient (dark → light). */
export function gradientMap(img: Img, stops: string[]): Img {
  const cols = stops.map(hexRgb);
  const lut = new Uint8ClampedArray(256 * 3);
  for (let v = 0; v < 256; v += 1) {
    const t = (v / 255) * (cols.length - 1);
    const a = Math.floor(t), b = Math.min(cols.length - 1, a + 1), f = t - a;
    for (let c = 0; c < 3; c += 1) lut[v * 3 + c] = cols[a][c] + (cols[b][c] - cols[a][c]) * f;
  }
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.round(lum(d[i], d[i + 1], d[i + 2]));
    d[i] = lut[v * 3]; d[i + 1] = lut[v * 3 + 1]; d[i + 2] = lut[v * 3 + 2];
  }
  return img;
}

/** Screen blend of `top` onto img (lightens). */
export function screen(img: Img, top: Img): Img {
  const d = img.data, t = top.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 255 - ((255 - d[i]) * (255 - t[i])) / 255;
    d[i + 1] = 255 - ((255 - d[i + 1]) * (255 - t[i + 1])) / 255;
    d[i + 2] = 255 - ((255 - d[i + 2]) * (255 - t[i + 2])) / 255;
  }
  return img;
}
