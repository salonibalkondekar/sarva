import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Sepia() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to give it a sepia tone"
      initial={{ amount: 100, fade: 0 }}
      panel={({ s, set }) => (
        <>
          <Slider label="Strength" value={s.amount} min={0} max={100} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />
          <Slider label="Faded look" value={s.fade} min={0} max={60} onChange={(fade) => set({ fade })} />
        </>
      )}
      outName={(b) => `${b} (sepia)`}
      render={(src, s) => fx.apply(src, (i) => { fx.sepia(i, s.amount / 100); if (s.fade) fx.adjust(i, { fade: s.fade }); })}
    />
  );
}
