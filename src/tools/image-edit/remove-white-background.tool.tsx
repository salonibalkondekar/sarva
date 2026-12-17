import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import { ctx2d, toCanvas } from '../../lib/image/canvas.ts';
import { blurChannel, unmix } from './shared.tsx';

interface S {
  tolerance: number;
  soft: number;
  smooth: number;
  edgesOnly: boolean;
}

export function removeWhite(src: ImageBitmap, s: S, scale: number) {
  const c = toCanvas(src);
  const g = ctx2d(c);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const w = c.width;
  const h = c.height;
  const n = w * h;
  const T = (s.tolerance / 100) * 160;
  const S = 1 + (s.soft / 100) * 80;
  const alpha = new Float32Array(n).fill(1);
  const dist = (p: number) => Math.max(255 - d[p * 4], 255 - d[p * 4 + 1], 255 - d[p * 4 + 2]);
  const level = (v: number) => (v <= T ? 0 : v >= T + S ? 1 : (v - T) / S);
  if (s.edgesOnly) {
    // Only white areas reachable from the picture's border.
    const seen = new Uint8Array(n);
    const stack: number[] = [];
    const push = (p: number) => {
      if (!seen[p] && dist(p) < T + S) {
        seen[p] = 1;
        stack.push(p);
      }
    };
    for (let x = 0; x < w; x += 1) {
      push(x);
      push((h - 1) * w + x);
    }
    for (let y = 0; y < h; y += 1) {
      push(y * w);
      push(y * w + w - 1);
    }
    while (stack.length) {
      const p = stack.pop()!;
      alpha[p] = level(dist(p));
      if (dist(p) > T) continue; // partial edge pixels don't spread further
      const x = p % w;
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (p >= w) push(p - w);
      if (p < n - w) push(p + w);
    }
  } else {
    for (let p = 0; p < n; p += 1) alpha[p] = level(dist(p));
  }
  if (s.smooth) blurChannel(alpha, w, h, (s.smooth / 10) * Math.max(1, Math.min(w, h) / 500) * Math.max(scale, 0.25), 1);
  for (let p = 0; p < n; p += 1) {
    const a = Math.min(alpha[p], d[p * 4 + 3] / 255);
    unmix(d, p * 4, a, [255, 255, 255]);
    d[p * 4 + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return c;
}

export default function RemoveWhiteBackground() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop an image to remove its white background"
      dropHint="Logos, product shots and scans on white become see-through."
      action="Save image"
      formats={['png', 'webp']}
      defaultFormat="png"
      initial={{ tolerance: 12, soft: 20, smooth: 2, edgesOnly: true }}
      panel={({ s, set }) => (
        <>
          <Slider label="How white counts as background" value={s.tolerance} min={0} max={60} onChange={(tolerance) => set({ tolerance })} />
          <Slider label="Soft edge" value={s.soft} min={0} max={100} onChange={(soft) => set({ soft })} />
          <Slider label="Smooth edges" value={s.smooth} min={0} max={10} onChange={(smooth) => set({ smooth })} />
          <Check label="Only white touching the edges" hint="Keeps white parts inside the picture, like eyes or text." checked={s.edgesOnly} onChange={(edgesOnly) => set({ edgesOnly })} />
        </>
      )}
      outName={(b) => `${b} (no background)`}
      render={(src, s, info) => removeWhite(src, s, info.scale)}
    />
  );
}
