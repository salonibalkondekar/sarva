import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function HueShift() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to shift its colours"
      initial={{ hue: 90, saturation: 0, lightness: 0 }}
      panel={({ s, set }) => (
        <>
          <Slider label="Hue" value={s.hue} min={-180} max={180} format={(v) => `${v}°`} onChange={(hue) => set({ hue })} />
          <Slider label="Saturation" value={s.saturation} min={-100} max={100} onChange={(saturation) => set({ saturation })} />
          <Slider label="Lightness" value={s.lightness} min={-100} max={100} onChange={(lightness) => set({ lightness })} />
          <button type="button" className="btn btn-ghost" onClick={() => set({ hue: 0, saturation: 0, lightness: 0 })}>Reset</button>
        </>
      )}
      outName={(b) => `${b} (hue)`}
      render={(src, s) => fx.apply(src, (i) => fx.hueShift(i, s.hue, s.saturation, s.lightness))}
    />
  );
}
