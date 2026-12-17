import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, Slider, TextField } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';
import { roundRectPath } from './ops.ts';

type Style = 'solid' | 'double' | 'gradient' | 'polaroid';

interface S {
  style: Style;
  /** Border width as % of the shorter side, so it looks the same on any size. */
  width: number;
  color: string;
  color2: string;
  padding: number;
  padColor: string;
  radius: number;
  shadow: boolean;
  caption: string;
}

export default function ImageBorder() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop an image to add a border or frame"
      action="Save image"
      initial={{ style: 'solid', width: 3, color: '#111827', color2: '#0f766e', padding: 0, padColor: '#ffffff', radius: 0, shadow: false, caption: '' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Style" name="style" columns={4} value={s.style} onChange={(style) => set({ style, ...(style === 'polaroid' ? { color: '#ffffff' } : {}) })} options={[{ value: 'solid', label: 'Solid' }, { value: 'double', label: 'Double' }, { value: 'gradient', label: 'Gradient' }, { value: 'polaroid', label: 'Photo' }]} />
          <Slider label="Border width" value={s.width} min={0} max={20} step={0.5} format={(v) => `${v}%`} onChange={(width) => set({ width })} />
          <ColorField label={s.style === 'gradient' ? 'Colour 1' : 'Border colour'} value={s.color} onChange={(color) => set({ color })} />
          {s.style === 'gradient' && <ColorField label="Colour 2" value={s.color2} onChange={(color2) => set({ color2 })} />}
          {s.style === 'polaroid' && <TextField label="Caption" value={s.caption} placeholder="Optional" onChange={(caption) => set({ caption })} />}
          <Slider label="Inner space" value={s.padding} min={0} max={15} step={0.5} format={(v) => `${v}%`} onChange={(padding) => set({ padding })} />
          {s.padding > 0 && <ColorField label="Inner space colour" value={s.padColor} onChange={(padColor) => set({ padColor })} />}
          <Slider label="Rounded corners" value={s.radius} min={0} max={30} format={(v) => `${v}%`} onChange={(radius) => set({ radius })} />
          <Check label="Shadow" checked={s.shadow} onChange={(shadow) => set({ shadow })} />
        </>
      )}
      outName={(b) => `${b} (framed)`}
      render={(src, s) => {
        const unit = Math.min(src.width, src.height) / 100;
        const bw = s.width * unit;
        const pad = s.padding * unit;
        const bottomExtra = s.style === 'polaroid' ? Math.max(bw * 3, unit * 14) : 0;
        const shadow = s.shadow ? unit * 4 : 0;
        const innerW = src.width + pad * 2;
        const innerH = src.height + pad * 2;
        const fw = innerW + bw * 2;
        const fh = innerH + bw * 2 + bottomExtra;
        const c = makeCanvas(fw + shadow * 2, fh + shadow * 2);
        const g = ctx2d(c);
        const r = s.radius * unit;
        const ox = shadow;
        const oy = shadow * 0.6;
        // Frame
        g.save();
        if (s.shadow) {
          g.shadowColor = 'rgba(0,0,0,0.35)';
          g.shadowBlur = shadow;
          g.shadowOffsetY = shadow * 0.4;
        }
        roundRectPath(g, ox, oy, fw, fh, [r, r, r, r]);
        if (s.style === 'gradient') {
          const grad = g.createLinearGradient(ox, oy, ox + fw, oy + fh);
          grad.addColorStop(0, s.color);
          grad.addColorStop(1, s.color2);
          g.fillStyle = grad;
        } else g.fillStyle = s.color;
        g.fill();
        g.restore();
        if (s.style === 'double' && bw > 3) {
          g.fillStyle = s.padding > 0 ? s.padColor : '#ffffff';
          const t = bw / 3;
          roundRectPath(g, ox + t, oy + t, fw - 2 * t, fh - 2 * t, [Math.max(0, r - t), Math.max(0, r - t), Math.max(0, r - t), Math.max(0, r - t)]);
          g.fill();
          g.fillStyle = s.color;
          roundRectPath(g, ox + 2 * t, oy + 2 * t, fw - 4 * t, fh - 4 * t, [Math.max(0, r - 2 * t), Math.max(0, r - 2 * t), Math.max(0, r - 2 * t), Math.max(0, r - 2 * t)]);
          g.fill();
        }
        const ir = Math.max(0, r - bw);
        if (pad > 0) {
          g.fillStyle = s.padColor;
          roundRectPath(g, ox + bw, oy + bw, innerW, innerH, [ir, ir, ir, ir]);
          g.fill();
        }
        g.save();
        const pr = Math.max(0, ir - pad);
        roundRectPath(g, ox + bw + pad, oy + bw + pad, src.width, src.height, [pr, pr, pr, pr]);
        g.clip();
        g.drawImage(src, ox + bw + pad, oy + bw + pad);
        g.restore();
        if (s.style === 'polaroid' && s.caption.trim()) {
          g.fillStyle = '#333';
          const size = Math.max(10, bottomExtra * 0.35);
          g.font = `${size}px "Segoe Print", "Bradley Hand", cursive`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(s.caption, ox + fw / 2, oy + bw + innerH + (bw + bottomExtra) / 2, fw - bw * 2);
        }
        return c;
      }}
    />
  );
}
