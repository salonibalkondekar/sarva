import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField, Slider, TextField } from '../../ui/fields.tsx';
import { flip, scaleHQ } from '../image-edit-size/ops.ts';

type Size = 'keep' | 'long' | 'width' | 'percent';
type Corner = 'br' | 'bl' | 'tr' | 'tl' | 'c';

interface S {
  size: Size;
  long: number;
  width: number;
  percent: number;
  grow: boolean;
  mark: boolean;
  text: string;
  corner: Corner;
  opacity: number;
  markSize: number;
  rename: boolean;
  pattern: string;
}

/** The size an image should become. */
function target(w: number, h: number, s: S): [number, number] {
  let k = 1;
  if (s.size === 'long') k = s.long / Math.max(w, h);
  else if (s.size === 'width') k = s.width / w;
  else if (s.size === 'percent') k = s.percent / 100;
  if (!s.grow) k = Math.min(1, k);
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

export default function BatchImageProcessor() {
  return (
    <ImageBatchTool<S>
      dropTitle="Drop images to resize, mark and rename"
      dropHint="One set of steps for every image: size, watermark, name and format."
      action="Process all"
      initial={{ size: 'long', long: 1600, width: 1200, percent: 50, grow: false, mark: false, text: '© ', corner: 'br', opacity: 60, markSize: 4, rename: false, pattern: 'photo-{n}' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Size" name="size" value={s.size} onChange={(size) => set({ size })} options={[{ value: 'keep', label: 'Keep' }, { value: 'long', label: 'Longest' }, { value: 'width', label: 'Width' }, { value: 'percent', label: '%' }]} />
          {s.size === 'long' && <NumberField label="Longest side" unit="px" value={s.long} min={16} onChange={(long) => set({ long })} />}
          {s.size === 'width' && <NumberField label="Width" unit="px" value={s.width} min={16} onChange={(width) => set({ width })} />}
          {s.size === 'percent' && <NumberField label="Scale" unit="%" value={s.percent} min={1} max={400} onChange={(percent) => set({ percent })} />}
          {s.size !== 'keep' && <Check label="Allow making images bigger" checked={s.grow} onChange={(grow) => set({ grow })} />}
          <Check label="Add a text watermark" checked={s.mark} onChange={(mark) => set({ mark })} />
          {s.mark && (
            <>
              <TextField label="Watermark" value={s.text} onChange={(text) => set({ text })} />
              <Segmented label="Place" name="corner" columns={5} value={s.corner} onChange={(corner) => set({ corner })} options={[{ value: 'tl', label: '↖' }, { value: 'tr', label: '↗' }, { value: 'c', label: '•' }, { value: 'bl', label: '↙' }, { value: 'br', label: '↘' }]} />
              <Slider label="Text size" value={s.markSize} min={2} max={12} format={(v) => `${v}%`} onChange={(markSize) => set({ markSize })} />
              <Slider label="Strength" value={s.opacity} min={10} max={100} step={5} format={(v) => `${v}%`} onChange={(opacity) => set({ opacity })} />
            </>
          )}
          <Check label="Rename" checked={s.rename} onChange={(rename) => set({ rename })} />
          {s.rename && <TextField label="New name" value={s.pattern} onChange={(pattern) => set({ pattern })} hint="{n} is the number, {name} the old name" />}
        </>
      )}
      outName={(base, s, n) => (s.rename ? (s.pattern || '{name}').replace(/\{name\}/g, base).replace(/\{n\}/g, String(n).padStart(2, '0')).replace(/[\\/:*?"<>|]/g, '-') : base)}
      describe={(it, s) => {
        const [w, h] = target(it.width, it.height, s);
        return w !== it.width ? `→ ${w}×${h}` : null;
      }}
      zipName="processed images.zip"
      render={(src, s, { scale }) => {
        // Previews get a smaller picture; scale says by how much.
        const [w, h] = target(Math.round(src.width / scale), Math.round(src.height / scale), s);
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));
        const c: OffscreenCanvas = tw === src.width && th === src.height ? flip(src, false, false) : scaleHQ(src, tw, th);
        if (s.mark && s.text.trim()) {
          const g = c.getContext('2d')!;
          const px = Math.max(10, Math.round((Math.min(c.width, c.height) * s.markSize) / 100));
          const pad = Math.round(px * 0.8);
          g.font = `600 ${px}px Inter, system-ui, sans-serif`;
          g.textBaseline = s.corner[0] === 't' ? 'top' : s.corner === 'c' ? 'middle' : 'bottom';
          g.textAlign = s.corner === 'c' ? 'center' : s.corner[1] === 'l' ? 'left' : 'right';
          const x = s.corner === 'c' ? c.width / 2 : s.corner[1] === 'l' ? pad : c.width - pad;
          const y = s.corner === 'c' ? c.height / 2 : s.corner[0] === 't' ? pad : c.height - pad;
          g.globalAlpha = s.opacity / 100;
          g.lineWidth = Math.max(1, px / 10);
          g.strokeStyle = 'rgba(0,0,0,0.55)';
          g.strokeText(s.text, x, y);
          g.fillStyle = '#fff';
          g.fillText(s.text, x, y);
          g.globalAlpha = 1;
        }
        return c;
      }}
    />
  );
}
