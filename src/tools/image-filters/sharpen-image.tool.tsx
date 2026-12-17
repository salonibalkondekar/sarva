import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function SharpenImage() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to sharpen it"
      initial={{ amount: 80, radius: 1.5, threshold: 2 }}
      panel={({ s, set }) => (
        <>
          <Slider label="Amount" value={s.amount} min={0} max={300} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />
          <Slider label="Radius" value={s.radius} min={0.5} max={8} step={0.5} format={(v) => `${v} px`} onChange={(radius) => set({ radius })} />
          <Slider label="Ignore small changes" value={s.threshold} min={0} max={40} onChange={(threshold) => set({ threshold })} />
        </>
      )}
      outName={(b) => `${b} (sharpened)`}
      render={(src, s, { scale }) => fx.apply(src, (i) => fx.sharpen(i, s.amount, Math.max(0.5, s.radius * scale), s.threshold))}
    />
  );
}
