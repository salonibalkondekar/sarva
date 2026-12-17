import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import { ctx2d, toCanvas } from '../../lib/image/canvas.ts';
import { hexRgb, rgbHex, samplePixel, Stage } from './shared.tsx';

interface S {
  key: string; // '' = automatic
  tolerance: number;
  soft: number;
  spill: number;
  bg: 'none' | 'color';
  bgColor: string;
}

const cbcr = (r: number, g: number, b: number) => [-0.1687 * r - 0.3313 * g + 0.5 * b, 0.5 * r - 0.4187 * g - 0.0813 * b];

/** The background colour, guessed from the most colourful pixels along the border. */
export function autoKey(src: CanvasImageSource & { width: number; height: number }): [number, number, number] {
  const w = 64;
  const h = Math.max(1, Math.round((src.height / src.width) * 64));
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const px: [number, number, number, number][] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (x > 1 && y > 1 && x < w - 2 && y < h - 2) continue;
    const i = (y * w + x) * 4;
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    px.push([r, gg, b, Math.max(r, gg, b) - Math.min(r, gg, b)]);
  }
  px.sort((a, b) => b[3] - a[3]);
  const top = px.slice(0, Math.max(1, Math.floor(px.length / 2)));
  const avg = [0, 1, 2].map((k) => top.reduce((s, p) => s + p[k], 0) / top.length);
  return [avg[0], avg[1], avg[2]];
}

function key(src: ImageBitmap, s: S) {
  const k = s.key ? hexRgb(s.key) : autoKey(src);
  const [kcb, kcr] = cbcr(...k);
  const dom = k.indexOf(Math.max(...k));
  const others = [0, 1, 2].filter((i) => i !== dom);
  const c = toCanvas(src);
  const g = ctx2d(c);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const T = (s.tolerance / 100) * 110;
  const S = 1 + (s.soft / 100) * 70;
  const sp = s.spill / 100;
  for (let i = 0; i < d.length; i += 4) {
    const [cb, cr] = cbcr(d[i], d[i + 1], d[i + 2]);
    const dist = Math.hypot(cb - kcb, cr - kcr);
    const a = dist <= T ? 0 : dist >= T + S ? 1 : (dist - T) / S;
    if (a > 0 && sp > 0) {
      const m = Math.max(d[i + others[0]], d[i + others[1]]);
      if (d[i + dom] > m) d[i + dom] = m + (d[i + dom] - m) * (1 - sp);
    }
    d[i + 3] = Math.round(a * d[i + 3]);
  }
  g.putImageData(img, 0, 0);
  if (s.bg === 'color') {
    const out = toCanvas(c);
    const og = ctx2d(out);
    og.globalCompositeOperation = 'destination-over';
    og.fillStyle = s.bgColor;
    og.fillRect(0, 0, out.width, out.height);
    return out;
  }
  return c;
}

export default function GreenScreenRemover() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop a green screen photo"
      dropHint="Green, blue or any solid colour backdrop becomes see-through."
      action="Save image"
      formats={['png', 'webp', 'jpg']}
      defaultFormat="png"
      initial={{ key: '', tolerance: 30, soft: 30, spill: 60, bg: 'none', bgColor: '#ffffff' }}
      panel={({ s, set, bitmap }) => {
        const current = s.key || rgbHex(...autoKey(bitmap));
        return (
          <>
            <div className="flex items-center gap-2 text-[13px] text-ink2">
              <span className="h-6 w-6 flex-none rounded-md border border-line" style={{ background: current }} data-key={current} />
              <span className="flex-1">{s.key ? 'Picked colour' : 'Found automatically'} · click the picture to pick</span>
              {s.key && <button type="button" className="border-0 bg-transparent p-0 text-xs font-medium text-accent-strong underline" onClick={() => set({ key: '' })}>Auto</button>}
            </div>
            <Slider label="Tolerance" value={s.tolerance} min={0} max={100} onChange={(tolerance) => set({ tolerance })} />
            <Slider label="Soft edge" value={s.soft} min={0} max={100} onChange={(soft) => set({ soft })} />
            <Slider label="Remove colour spill" value={s.spill} min={0} max={100} onChange={(spill) => set({ spill })} />
            <Segmented label="New background" name="bg" value={s.bg} onChange={(bg) => set({ bg })} options={[{ value: 'none', label: 'Clear' }, { value: 'color', label: 'Colour' }]} />
            {s.bg === 'color' && <ColorField label="Colour" value={s.bgColor} onChange={(bgColor) => set({ bgColor })} />}
          </>
        );
      }}
      outName={(b) => `${b} (keyed)`}
      main={({ preview, bitmap, set }) => (
        <Stage canvas={preview} cursor="crosshair" label="Result: click to pick the backdrop colour" onPointerDown={(p) => set({ key: rgbHex(...samplePixel(bitmap, p.x, p.y)) })} />
      )}
      render={(src, s) => key(src, s)}
    />
  );
}
