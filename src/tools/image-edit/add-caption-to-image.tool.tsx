import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, SelectField, Slider, TextArea } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';
import { ensureFonts, FONT_CHOICES, fontString, wrapLines } from './shared.tsx';

interface S {
  text: string;
  place: 'below' | 'above' | 'over-bottom' | 'over-top';
  size: number;
  font: string;
  bold: boolean;
  italic: boolean;
  color: string;
  bg: string;
  bgOpacity: number;
  align: 'left' | 'center' | 'right';
  padding: number;
}

export async function caption(src: ImageBitmap, s: S) {
  await ensureFonts();
  const W = src.width;
  const H = src.height;
  const px = Math.max(1, (s.size / 100) * W);
  const pad = (s.padding / 100) * W;
  const scratch = ctx2d(makeCanvas(4, 4));
  scratch.font = fontString({ font: s.font, size: px, bold: s.bold, italic: s.italic });
  const lines = s.text.trim() ? wrapLines(scratch, s.text.trim(), Math.max(px, W - pad * 2)) : [];
  const lh = px * 1.3;
  const barH = lines.length ? Math.round(lines.length * lh + pad * 2) : 0;
  const over = s.place.startsWith('over');
  const c = makeCanvas(W, over ? H : H + barH);
  const g = ctx2d(c);
  const imgY = s.place === 'above' ? barH : 0;
  g.drawImage(src, 0, imgY);
  if (!barH) return c;
  const barY = s.place === 'above' || s.place === 'over-top' ? 0 : over ? H - barH : H;
  g.save();
  g.globalAlpha = over ? s.bgOpacity / 100 : 1;
  g.fillStyle = s.bg;
  g.fillRect(0, barY, W, barH);
  g.restore();
  g.font = scratch.font;
  g.fillStyle = s.color;
  g.textAlign = s.align;
  g.textBaseline = 'middle';
  const x = s.align === 'left' ? pad : s.align === 'right' ? W - pad : W / 2;
  lines.forEach((ln, i) => g.fillText(ln, x, barY + pad + lh * i + lh / 2));
  return c;
}

export default function AddCaption() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop a picture to caption"
      action="Save image"
      initial={{ text: 'Write your caption here', place: 'below', size: 5, font: 'noto', bold: false, italic: false, color: '#111111', bg: '#ffffff', bgOpacity: 60, align: 'center', padding: 3 }}
      outName={(b) => `${b} (caption)`}
      render={(src, s) => caption(src, s)}
      panel={({ s, set }) => (
        <>
          <TextArea label="Caption" value={s.text} rows={3} onChange={(text) => set({ text })} />
          <Segmented
            label="Place"
            name="place"
            columns={2}
            value={s.place}
            onChange={(place) => {
              // Light bar for a bar outside the picture, dark see-through over it.
              const wasOver = s.place.startsWith('over');
              const isOver = place.startsWith('over');
              set(wasOver === isOver ? { place } : isOver ? { place, bg: '#000000', color: '#ffffff' } : { place, bg: '#ffffff', color: '#111111' });
            }}
            options={[{ value: 'below', label: 'Bar below' }, { value: 'above', label: 'Bar above' }, { value: 'over-bottom', label: 'On, bottom' }, { value: 'over-top', label: 'On, top' }]}
          />
          <SelectField label="Font" value={s.font} onChange={(font) => set({ font })} options={FONT_CHOICES.map((f) => ({ value: f.value, label: f.label }))} />
          <Slider label="Text size" value={s.size} min={1} max={15} step={0.5} onChange={(size) => set({ size })} />
          <div className="flex gap-4">
            <Check label="Bold" checked={s.bold} onChange={(bold) => set({ bold })} />
            <Check label="Italic" checked={s.italic} onChange={(italic) => set({ italic })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Text" value={s.color} onChange={(color) => set({ color })} />
            <ColorField label="Bar" value={s.bg} onChange={(bg) => set({ bg })} />
          </div>
          {s.place.startsWith('over') && <Slider label="Bar opacity" value={s.bgOpacity} min={0} max={100} format={(v) => `${v}%`} onChange={(bgOpacity) => set({ bgOpacity })} />}
          <Segmented label="Align" name="align" value={s.align} onChange={(align) => set({ align })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }]} />
          <Slider label="Padding" value={s.padding} min={0} max={10} step={0.5} onChange={(padding) => set({ padding })} />
        </>
      )}
    />
  );
}
