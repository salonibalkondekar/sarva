import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, Slider } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';
import { roundRectPath } from './ops.ts';

interface S {
  unit: 'pct' | 'px';
  radius: number;
  tl: boolean;
  tr: boolean;
  br: boolean;
  bl: boolean;
  bgOn: boolean;
  bg: string;
}

export default function RoundedCorners() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop an image to round its corners"
      action="Save image"
      initial={{ unit: 'pct', radius: 8, tl: true, tr: true, br: true, bl: true, bgOn: false, bg: '#ffffff' }}
      formats={['png', 'webp', 'jpg']}
      defaultFormat="png"
      background={(s) => (s.bgOn ? s.bg : null)}
      panel={({ s, set }) => (
        <>
          <Segmented label="Radius in" name="unit" value={s.unit} onChange={(unit) => set({ unit, radius: unit === 'pct' ? 8 : 40 })} options={[{ value: 'pct', label: '% of side' }, { value: 'px', label: 'Pixels' }]} />
          <Slider label="Radius" value={s.radius} min={0} max={s.unit === 'pct' ? 50 : 500} format={(v) => (s.unit === 'pct' ? `${v}%` : `${v}px`)} onChange={(radius) => set({ radius })} />
          <fieldset className="m-0 grid grid-cols-2 gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Corners</legend>
            <Check label="Top left" checked={s.tl} onChange={(tl) => set({ tl })} />
            <Check label="Top right" checked={s.tr} onChange={(tr) => set({ tr })} />
            <Check label="Bottom left" checked={s.bl} onChange={(bl) => set({ bl })} />
            <Check label="Bottom right" checked={s.br} onChange={(br) => set({ br })} />
          </fieldset>
          <Check label="Fill corners with a colour" hint="Otherwise they are see-through (PNG and WebP)." checked={s.bgOn} onChange={(bgOn) => set({ bgOn })} />
          {s.bgOn && <ColorField label="Corner colour" value={s.bg} onChange={(bg) => set({ bg })} />}
        </>
      )}
      outName={(b) => `${b} (rounded)`}
      render={(src, s, { scale }) => {
        const c = makeCanvas(src.width, src.height);
        const g = ctx2d(c);
        const r = s.unit === 'pct' ? (Math.min(src.width, src.height) * s.radius) / 100 : s.radius * scale;
        if (s.bgOn) {
          g.fillStyle = s.bg;
          g.fillRect(0, 0, c.width, c.height);
        }
        g.save();
        roundRectPath(g, 0, 0, c.width, c.height, [s.tl ? r : 0, s.tr ? r : 0, s.br ? r : 0, s.bl ? r : 0]);
        g.clip();
        g.drawImage(src, 0, 0);
        g.restore();
        return c;
      }}
    />
  );
}
