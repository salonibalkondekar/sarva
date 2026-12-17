import { useRef } from 'react';
import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, SelectField, Slider, TextField } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas, toCanvas } from '../../lib/image/canvas.ts';
import { decodeImage } from '../../lib/image/decode.ts';
import { ensureFonts, FONT_CHOICES, fontString } from './shared.tsx';

type Spot = 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br';
interface S {
  kind: 'text' | 'logo';
  text: string;
  font: string;
  bold: boolean;
  color: string;
  outline: boolean;
  logo: ImageBitmap | null;
  logoName: string;
  opacity: number;
  /** Width of the mark, % of the picture width. */
  size: number;
  rotation: number;
  layout: 'spot' | 'tile' | 'custom';
  spot: Spot;
  x: number;
  y: number;
  margin: number;
  gap: number;
}

const SPOTS: { v: Spot; label: string }[] = [
  { v: 'tl', label: 'Top left' }, { v: 't', label: 'Top' }, { v: 'tr', label: 'Top right' },
  { v: 'l', label: 'Left' }, { v: 'c', label: 'Centre' }, { v: 'r', label: 'Right' },
  { v: 'bl', label: 'Bottom left' }, { v: 'b', label: 'Bottom' }, { v: 'br', label: 'Bottom right' },
];

/** Draws the mark once, unrotated, on its own canvas. */
function makeMark(s: S, W: number): OffscreenCanvas | null {
  const target = Math.max(4, (s.size / 100) * W);
  if (s.kind === 'logo') {
    if (!s.logo) return null;
    const h = (target / s.logo.width) * s.logo.height;
    return toCanvas(s.logo, target, h);
  }
  if (!s.text.trim()) return null;
  const g0 = ctx2d(makeCanvas(4, 4));
  const style = { font: s.font, size: 100, bold: s.bold, italic: false };
  g0.font = fontString(style);
  const lines = s.text.split('\n');
  const w100 = Math.max(...lines.map((l) => g0.measureText(l).width), 1);
  const px = (target / w100) * 100;
  const lh = px * 1.2;
  const pad = s.outline ? px * 0.12 : px * 0.04;
  const c = makeCanvas(target + pad * 2, lines.length * lh + pad * 2);
  const g = ctx2d(c);
  g.font = fontString({ ...style, size: px });
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((ln, i) => {
    const y = pad + lh * i + lh / 2;
    if (s.outline) {
      g.lineJoin = 'round';
      g.lineWidth = px * 0.1;
      g.strokeStyle = luminance(s.color) > 0.5 ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.75)';
      g.strokeText(ln, c.width / 2, y);
    }
    g.fillStyle = s.color;
    g.fillText(ln, c.width / 2, y);
  });
  return c;
}

const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16) || 0;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

export async function watermark(src: ImageBitmap, s: S) {
  if (s.kind === 'text') await ensureFonts();
  const c = toCanvas(src);
  const g = ctx2d(c);
  const W = c.width;
  const H = c.height;
  const mark = makeMark(s, W);
  if (!mark) return c;
  const rot = (s.rotation * Math.PI) / 180;
  g.globalAlpha = s.opacity / 100;
  const stamp = (cx: number, cy: number) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.drawImage(mark, -mark.width / 2, -mark.height / 2);
    g.restore();
  };
  if (s.layout === 'tile') {
    const stepX = mark.width * (1 + s.gap / 100);
    const stepY = mark.height * (1 + s.gap / 50) + mark.width * 0.15;
    const R = Math.hypot(W, H);
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(rot);
    let row = 0;
    for (let y = -R / 2; y <= R / 2 + stepY; y += stepY, row += 1) {
      const off = row % 2 ? stepX / 2 : 0;
      for (let x = -R / 2 - stepX + off; x <= R / 2 + stepX; x += stepX) g.drawImage(mark, x - mark.width / 2, y - mark.height / 2);
    }
    g.restore();
    return c;
  }
  // Size of the rotated mark, so it stays inside the picture.
  const bw = Math.abs(mark.width * Math.cos(rot)) + Math.abs(mark.height * Math.sin(rot));
  const bh = Math.abs(mark.width * Math.sin(rot)) + Math.abs(mark.height * Math.cos(rot));
  if (s.layout === 'custom') {
    stamp((s.x / 100) * W, (s.y / 100) * H);
    return c;
  }
  const m = (s.margin / 100) * Math.min(W, H);
  const col = s.spot.includes('l') ? 0 : s.spot.includes('r') ? 2 : 1;
  const row = s.spot.startsWith('t') ? 0 : s.spot.startsWith('b') ? 2 : 1;
  const cx = [m + bw / 2, W / 2, W - m - bw / 2][col];
  const cy = [m + bh / 2, H / 2, H - m - bh / 2][row];
  stamp(cx, cy);
  return c;
}

function SpotPicker({ value, onChange }: { value: Spot; onChange: (v: Spot) => void }) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Position</legend>
      <div className="grid w-[132px] grid-cols-3 gap-1 rounded-lg border border-line bg-surface2 p-1">
        {SPOTS.map((sp) => (
          <label key={sp.v} className={`flex h-9 cursor-pointer items-center justify-center rounded-md ${value === sp.v ? 'bg-[var(--accent)]' : 'hover:bg-surface'}`} title={sp.label}>
            <input type="radio" name="spot" className="sr-only" aria-label={sp.label} checked={value === sp.v} onChange={() => onChange(sp.v)} />
            <span className={`h-2 w-2 rounded-full ${value === sp.v ? 'bg-on-accent' : 'bg-muted'}`} aria-hidden="true" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function LogoPicker({ s, set }: { s: S; set: (p: Partial<S>) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-2">
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Logo file"
        data-logo
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const d = await decodeImage(f);
          d.frames.slice(1).forEach((fr) => fr.bitmap.close());
          set({ logo: d.frames[0].bitmap, logoName: f.name });
        }}
      />
      <span className="min-w-0 flex-1 truncate text-[13px] text-ink2">{s.logoName || 'No logo yet'}</span>
      <button type="button" className="btn btn-ghost" onClick={() => ref.current?.click()}>{s.logo ? 'Change' : 'Choose logo'}</button>
    </div>
  );
}

export default function ImageWatermark() {
  return (
    <ImageBatchTool<S>
      dropTitle="Drop pictures to watermark"
      dropHint="One or many. Each keeps its format."
      action="Watermark"
      initial={{ kind: 'text', text: '© Your name', font: 'noto', bold: true, color: '#ffffff', outline: true, logo: null, logoName: '', opacity: 60, size: 30, rotation: 0, layout: 'spot', spot: 'br', x: 50, y: 50, margin: 3, gap: 60 }}
      outName={(b) => `${b} (watermarked)`}
      zipName="watermarked.zip"
      render={(src, s) => watermark(src, s)}
      panel={({ s, set }) => (
        <>
          <Segmented label="Watermark" name="kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'text', label: 'Text' }, { value: 'logo', label: 'Logo' }]} />
          {s.kind === 'text' ? (
            <>
              <TextField label="Text" value={s.text} onChange={(text) => set({ text })} />
              <SelectField label="Font" value={s.font} onChange={(font) => set({ font })} options={FONT_CHOICES.map((f) => ({ value: f.value, label: f.label }))} />
              <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />
              <div className="flex gap-4">
                <Check label="Bold" checked={s.bold} onChange={(bold) => set({ bold })} />
                <Check label="Outline" checked={s.outline} onChange={(outline) => set({ outline })} />
              </div>
            </>
          ) : (
            <LogoPicker s={s} set={set} />
          )}
          <Slider label="Opacity" value={s.opacity} min={5} max={100} format={(v) => `${v}%`} onChange={(opacity) => set({ opacity })} />
          <Slider label="Size" value={s.size} min={3} max={100} format={(v) => `${v}% wide`} onChange={(size) => set({ size })} />
          <Slider label="Rotation" value={s.rotation} min={-90} max={90} format={(v) => `${v}°`} onChange={(rotation) => set({ rotation })} />
          <Segmented label="Layout" name="layout" value={s.layout} onChange={(layout) => set({ layout })} options={[{ value: 'spot', label: 'One' }, { value: 'tile', label: 'Tiled' }, { value: 'custom', label: 'Custom' }]} />
          {s.layout === 'spot' && (
            <>
              <SpotPicker value={s.spot} onChange={(spot) => set({ spot })} />
              <Slider label="Margin" value={s.margin} min={0} max={15} step={0.5} format={(v) => `${v}%`} onChange={(margin) => set({ margin })} />
            </>
          )}
          {s.layout === 'tile' && <Slider label="Spacing" value={s.gap} min={10} max={200} format={(v) => `${v}%`} onChange={(gap) => set({ gap })} />}
          {s.layout === 'custom' && (
            <>
              <Slider label="Across" value={s.x} min={0} max={100} format={(v) => `${v}%`} onChange={(x) => set({ x })} />
              <Slider label="Down" value={s.y} min={0} max={100} format={(v) => `${v}%`} onChange={(y) => set({ y })} />
            </>
          )}
        </>
      )}
    />
  );
}
