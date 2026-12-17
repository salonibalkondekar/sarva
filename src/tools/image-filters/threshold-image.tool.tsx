import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

type Dither = 'none' | 'floyd' | 'ordered';

export default function Threshold() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to turn it pure black and white"
      dropHint="Every pixel becomes black or white. Good for scans, stamps and line art."
      initial={{ level: 128, dither: 'none' as Dither, dark: '#000000', light: '#ffffff' }}
      panel={({ s, set }) => (
        <>
          <Slider label="Threshold" value={s.level} min={1} max={254} onChange={(level) => set({ level })} />
          <Segmented label="Dithering" name="dither" value={s.dither} onChange={(dither) => set({ dither })} options={[{ value: 'none', label: 'None' }, { value: 'floyd', label: 'Diffusion' }, { value: 'ordered', label: 'Pattern' }]} />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Dark" value={s.dark} onChange={(dark) => set({ dark })} />
            <ColorField label="Light" value={s.light} onChange={(light) => set({ light })} />
          </div>
        </>
      )}
      defaultFormat="png"
      outName={(b) => `${b} (black and white)`}
      render={(src, s) => fx.apply(src, (i) => fx.threshold(i, s.level, s.dither, s.dark, s.light))}
    />
  );
}
