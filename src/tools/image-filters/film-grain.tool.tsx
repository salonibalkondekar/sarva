import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function FilmGrain() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to add film grain"
      initial={{ amount: 30, size: 1.5, mono: true, seed: 7 }}
      panel={({ s, set }) => (
        <>
          <Slider label="Amount" value={s.amount} min={0} max={100} onChange={(amount) => set({ amount })} />
          <Slider label="Grain size" value={s.size} min={1} max={6} step={0.5} format={(v) => `${v} px`} onChange={(size) => set({ size })} />
          <Check label="Black and white grain" checked={s.mono} onChange={(mono) => set({ mono })} />
          <button type="button" className="btn btn-ghost" onClick={() => set({ seed: Math.floor(Math.random() * 100000) })}>New pattern</button>
        </>
      )}
      outName={(b) => `${b} (grain)`}
      render={(src, s, { scale }) => fx.apply(src, (i) => fx.grain(i, s.amount, s.size, s.mono, s.seed, scale))}
    />
  );
}
