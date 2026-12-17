import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Solarize() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to solarize it"
      dropHint="The darkroom effect: bright parts flip to their negative."
      initial={{ level: 128, amount: 100 }}
      panel={({ s, set }) => (
        <>
          <Slider label="Threshold" value={s.level} min={0} max={255} onChange={(level) => set({ level })} />
          <Slider label="Strength" value={s.amount} min={0} max={100} format={(v) => `${v}%`} onChange={(amount) => set({ amount })} />
        </>
      )}
      outName={(b) => `${b} (solarized)`}
      render={(src, s) => fx.apply(src, (i) => { const o = fx.copy(i); fx.solarize(i, s.level); return fx.mix(o, i, s.amount / 100); })}
    />
  );
}
