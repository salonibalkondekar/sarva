import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Vignette() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to add a vignette"
      dropHint="Darkens (or lightens) the edges to draw the eye to the middle."
      initial={{ amount: 60, size: 45, softness: 60, color: '#000000' }}
      panel={({ s, set }) => (
        <>
          <Slider label="Strength" value={s.amount} min={0} max={100} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />
          <Slider label="Clear centre" value={s.size} min={0} max={100} format={(v) => `${v}%`} onChange={(size) => set({ size })} />
          <Slider label="Softness" value={s.softness} min={5} max={100} onChange={(softness) => set({ softness })} />
          <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />
        </>
      )}
      outName={(b) => `${b} (vignette)`}
      render={(src, s) => fx.apply(src, (i) => fx.vignette(i, s.amount, s.size, s.softness, s.color))}
    />
  );
}
