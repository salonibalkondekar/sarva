import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField, Slider, TextField } from '../../ui/fields.tsx';
import { MultiImageTool } from './common.tsx';
import { encodeCanvas } from '../../lib/image/convert.ts';
import { baseName } from '../../lib/format.ts';
import type { ImageItem } from '../../ui/image/useImages.tsx';

type Pack = 'packed' | 'grid' | 'row' | 'column';
interface S {
  pack: Pack;
  columns: number;
  padding: number;
  powerOfTwo: boolean;
  prefix: string;
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function packSprites(sizes: { width: number; height: number }[], s: S): { width: number; height: number; rects: Rect[] } {
  const p = Math.max(0, s.padding);
  const rects: Rect[] = sizes.map((z) => ({ x: 0, y: 0, w: z.width, h: z.height }));
  let W = 0;
  let H = 0;
  if (s.pack === 'row' || s.pack === 'column') {
    let at = p;
    for (const r of rects) {
      if (s.pack === 'row') {
        r.x = at;
        r.y = p;
        at += r.w + p;
      } else {
        r.x = p;
        r.y = at;
        at += r.h + p;
      }
    }
    W = s.pack === 'row' ? at : Math.max(...rects.map((r) => r.w)) + 2 * p;
    H = s.pack === 'row' ? Math.max(...rects.map((r) => r.h)) + 2 * p : at;
  } else if (s.pack === 'grid') {
    const cols = Math.max(1, Math.min(rects.length, Math.round(s.columns)));
    const cw = Math.max(...rects.map((r) => r.w));
    const ch = Math.max(...rects.map((r) => r.h));
    rects.forEach((r, i) => {
      r.x = p + (i % cols) * (cw + p);
      r.y = p + Math.floor(i / cols) * (ch + p);
    });
    W = p + cols * (cw + p);
    H = p + Math.ceil(rects.length / cols) * (ch + p);
  } else {
    // Shelf packing: tallest first, rows about as wide as a square of the total area.
    const area = rects.reduce((n, r) => n + (r.w + p) * (r.h + p), 0);
    const target = Math.max(Math.max(...rects.map((r) => r.w)) + 2 * p, Math.ceil(Math.sqrt(area) * 1.05));
    const order = rects.map((_, i) => i).sort((a, b) => rects[b].h - rects[a].h);
    let x = p;
    let y = p;
    let shelf = 0;
    for (const i of order) {
      const r = rects[i];
      if (x + r.w + p > target && x > p) {
        x = p;
        y += shelf + p;
        shelf = 0;
      }
      r.x = x;
      r.y = y;
      x += r.w + p;
      shelf = Math.max(shelf, r.h);
      W = Math.max(W, x);
    }
    H = y + shelf + p;
  }
  if (s.powerOfTwo) {
    W = 2 ** Math.ceil(Math.log2(W));
    H = 2 ** Math.ceil(Math.log2(H));
  }
  return { width: W, height: H, rects };
}

const slugName = (n: string) => baseName(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sprite';

function names(items: ImageItem[]): string[] {
  const used = new Map<string, number>();
  return items.map((it) => {
    const b = slugName(it.file.name);
    const k = (used.get(b) ?? 0) + 1;
    used.set(b, k);
    return k > 1 ? `${b}-${k}` : b;
  });
}

function draw(bitmaps: ImageBitmap[], s: S, scale: number) {
  const P = packSprites(bitmaps, s);
  const c = new OffscreenCanvas(Math.max(1, Math.round(P.width * scale)), Math.max(1, Math.round(P.height * scale)));
  const g = c.getContext('2d')!;
  P.rects.forEach((r, i) => g.drawImage(bitmaps[i], r.x * scale, r.y * scale, r.w * scale, r.h * scale));
  return c;
}

export default function SpriteSheet() {
  return (
    <MultiImageTool<S>
      dropTitle="Drop images to pack into a sprite sheet"
      dropHint="Get one PNG plus the position of each image as JSON and CSS."
      action="Make sprite sheet"
      minImages={1}
      initial={{ pack: 'packed', columns: 4, padding: 2, powerOfTwo: false, prefix: 'sprite' }}
      outName="sprites"
      formats={['png']}
      size={(b, s) => packSprites(b, s)}
      compose={(b, s, scale) => draw(b, s, scale)}
      save={async ({ bitmaps, items, s }, progress) => {
        progress('Packing…');
        const P = packSprites(bitmaps, s);
        const png = await encodeCanvas(draw(bitmaps, s, 1), 'png');
        const ns = names(items);
        const frames: Record<string, Rect> = {};
        ns.forEach((n, i) => (frames[n] = { x: P.rects[i].x, y: P.rects[i].y, w: P.rects[i].w, h: P.rects[i].h }));
        const json = JSON.stringify({ image: 'sprites.png', width: P.width, height: P.height, frames }, null, 2);
        const pre = s.prefix.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'sprite';
        const css =
          `.${pre} { background-image: url("sprites.png"); background-repeat: no-repeat; display: inline-block; }\n` +
          ns.map((n, i) => `.${pre}-${n} { width: ${P.rects[i].w}px; height: ${P.rects[i].h}px; background-position: -${P.rects[i].x}px -${P.rects[i].y}px; }`).join('\n') +
          '\n';
        return [
          { name: 'sprites.png', blob: png },
          { name: 'sprites.json', blob: new Blob([json], { type: 'application/json' }) },
          { name: 'sprites.css', blob: new Blob([css], { type: 'text/css' }) },
        ];
      }}
      panel={({ s, set }) => (
        <>
          <Segmented<Pack> label="Arrangement" name="pack" columns={2} value={s.pack} onChange={(pack) => set({ pack })} options={[{ value: 'packed', label: 'Tight' }, { value: 'grid', label: 'Grid' }, { value: 'row', label: 'Row' }, { value: 'column', label: 'Column' }]} />
          {s.pack === 'grid' && <NumberField label="Columns" value={s.columns} min={1} max={50} onChange={(columns) => set({ columns })} />}
          <Slider label="Space between" value={s.padding} min={0} max={32} format={(v) => `${v} px`} onChange={(padding) => set({ padding })} />
          <Check label="Power-of-two size" hint="For game engines that need 256, 512, 1024…" checked={s.powerOfTwo} onChange={(powerOfTwo) => set({ powerOfTwo })} />
          <TextField label="CSS class name" value={s.prefix} onChange={(prefix) => set({ prefix })} />
        </>
      )}
    />
  );
}
