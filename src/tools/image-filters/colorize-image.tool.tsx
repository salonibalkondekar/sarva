import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Colorize() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to tint it with one colour"
      dropHint="Keeps light and shade, swaps all colours for one."
      initial={{ hue: 200, saturation: 60, amount: 100 }}
      panel={({ s, set }) => (
        <>
          <div className="flex flex-col gap-1">
            <Slider label="Colour" value={s.hue} min={0} max={359} format={(v) => `${v}°`} onChange={(hue) => set({ hue })} />
            <div className="h-2 rounded" style={{ background: 'linear-gradient(90deg,hsl(0 80% 50%),hsl(60 80% 50%),hsl(120 80% 50%),hsl(180 80% 50%),hsl(240 80% 50%),hsl(300 80% 50%),hsl(360 80% 50%))' }} aria-hidden="true" />
          </div>
          <Slider label="Saturation" value={s.saturation} min={0} max={100} onChange={(saturation) => set({ saturation })} />
          <Slider label="Strength" value={s.amount} min={0} max={100} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />
        </>
      )}
      outName={(b) => `${b} (colorized)`}
      render={(src, s) => fx.apply(src, (i) => fx.colorize(i, s.hue, s.saturation, s.amount / 100))}
    />
  );
}
