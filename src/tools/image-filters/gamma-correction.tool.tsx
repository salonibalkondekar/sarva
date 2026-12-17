import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Gamma() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to correct its gamma"
      dropHint="Brightens or darkens the mid-tones without clipping whites or blacks."
      initial={{ linked: true, all: 1, r: 1, g: 1, b: 1 }}
      panel={({ s, set }) => (
        <>
          <Check label="Same for all colours" checked={s.linked} onChange={(linked) => set({ linked })} />
          {s.linked ? (
            <Slider label="Gamma" value={s.all} min={0.2} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={(all) => set({ all })} />
          ) : (
            <>
              <Slider label="Red" value={s.r} min={0.2} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={(r) => set({ r })} />
              <Slider label="Green" value={s.g} min={0.2} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={(g) => set({ g })} />
              <Slider label="Blue" value={s.b} min={0.2} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={(b) => set({ b })} />
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => set({ all: 1, r: 1, g: 1, b: 1 })}>Reset</button>
        </>
      )}
      outName={(b) => `${b} (gamma)`}
      render={(src, s) => fx.apply(src, (i) => (s.linked ? fx.gamma(i, s.all) : fx.gamma(i, s.r, s.g, s.b)))}
    />
  );
}
