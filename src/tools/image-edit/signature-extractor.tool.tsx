import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, Slider } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas, toCanvas } from '../../lib/image/canvas.ts';
import { hexRgb } from './shared.tsx';

type Ink = 'original' | 'black' | 'blue' | 'custom';
interface S {
  sensitivity: number;
  ink: Ink;
  color: string;
  crop: boolean;
  thicken: number;
}

/** Otsu's method: the brightness that best splits ink from paper. */
function otsu(hist: number[], total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i += 1) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let thr = 128;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      // Halfway between the ink and paper averages, not the edge of the ink class.
      thr = (mB + mF) / 2;
    }
  }
  return thr;
}

function extract(src: ImageBitmap, s: S) {
  const c = toCanvas(src);
  const g = ctx2d(c);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const n = c.width * c.height;
  const lum = new Float32Array(n);
  const hist = new Array(256).fill(0);
  for (let p = 0; p < n; p += 1) {
    const l = 0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2];
    lum[p] = l;
    hist[Math.round(l)] += 1;
  }
  const thr = Math.min(250, Math.max(10, otsu(hist, n) + (s.sensitivity - 50) * 1.2));
  const soft = 28;
  // Paper colour: average of pixels clearly brighter than the threshold.
  let pr = 0, pg = 0, pb = 0, pc = 0;
  for (let p = 0; p < n; p += 7) if (lum[p] > thr + soft) { pr += d[p * 4]; pg += d[p * 4 + 1]; pb += d[p * 4 + 2]; pc += 1; }
  const paper = pc ? [pr / pc, pg / pc, pb / pc] : [255, 255, 255];
  const fixed = s.ink === 'black' ? [17, 17, 17] : s.ink === 'blue' ? [22, 52, 160] : s.ink === 'custom' ? hexRgb(s.color) : null;
  let minX = c.width, minY = c.height, maxX = -1, maxY = -1;
  const boost = 1 + s.thicken / 5;
  for (let p = 0; p < n; p += 1) {
    let a = Math.min(1, Math.max(0, ((thr - lum[p]) / soft + 0.5) * boost));
    a *= d[p * 4 + 3] / 255;
    const i = p * 4;
    if (fixed) {
      d[i] = fixed[0]; d[i + 1] = fixed[1]; d[i + 2] = fixed[2];
    } else if (a > 0 && a < 1) {
      for (let k = 0; k < 3; k += 1) d[i + k] = Math.max(0, Math.min(255, (d[i + k] - paper[k] * (1 - a)) / a));
    }
    d[i + 3] = Math.round(a * 255);
    if (a > 0.15) {
      const x = p % c.width, y = (p / c.width) | 0;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  g.putImageData(img, 0, 0);
  if (!s.crop || maxX < 0) return c;
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04) + 2;
  const x0 = Math.max(0, minX - pad), y0 = Math.max(0, minY - pad);
  const x1 = Math.min(c.width, maxX + pad + 1), y1 = Math.min(c.height, maxY + pad + 1);
  const out = makeCanvas(x1 - x0, y1 - y0);
  ctx2d(out).drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
  return out;
}

export default function SignatureExtractor() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop a photo of your signature"
      dropHint="Sign on plain paper, take a photo, and get a clean see-through signature."
      action="Save signature"
      formats={['png', 'webp']}
      defaultFormat="png"
      initial={{ sensitivity: 50, ink: 'original', color: '#1a237e', crop: true, thicken: 0 }}
      panel={({ s, set }) => (
        <>
          <Slider label="Pick up fainter ink" value={s.sensitivity} min={0} max={100} onChange={(sensitivity) => set({ sensitivity })} />
          <Slider label="Thicker lines" value={s.thicken} min={0} max={10} onChange={(thicken) => set({ thicken })} />
          <Segmented label="Ink colour" name="ink" columns={4} value={s.ink} onChange={(ink) => set({ ink })} options={[{ value: 'original', label: 'As is' }, { value: 'black', label: 'Black' }, { value: 'blue', label: 'Blue' }, { value: 'custom', label: 'Other' }]} />
          {s.ink === 'custom' && <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />}
          <Check label="Crop to the signature" checked={s.crop} onChange={(crop) => set({ crop })} />
        </>
      )}
      outName={(b) => `${b} (signature)`}
      render={(src, s) => extract(src, s)}
    />
  );
}
