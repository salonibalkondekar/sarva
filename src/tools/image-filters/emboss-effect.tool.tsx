import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Emboss() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to emboss it"
      dropHint="A raised, stamped look."
      initial={{ strength: 60, angle: 135, grey: true }}
      panel={({ s, set }) => (
        <>
          <Slider label="Strength" value={s.strength} min={5} max={200} onChange={(strength) => set({ strength })} />
          <Slider label="Light direction" value={s.angle} min={0} max={359} format={(v) => `${v}°`} onChange={(angle) => set({ angle })} />
          <Check label="Grey (untick to keep colours)" checked={s.grey} onChange={(grey) => set({ grey })} />
        </>
      )}
      outName={(b) => `${b} (embossed)`}
      render={(src, s) => fx.apply(src, (i) => fx.emboss(i, s.strength, s.angle, s.grey))}
    />
  );
}
