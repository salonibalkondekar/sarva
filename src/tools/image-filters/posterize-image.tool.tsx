import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Posterize() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to posterize it"
      dropHint="Fewer colour steps, for a bold poster look."
      initial={{ levels: 4, smooth: 0 }}
      panel={({ s, set }) => (
        <>
          <Slider label="Colour levels" value={s.levels} min={2} max={16} onChange={(levels) => set({ levels })} />
          <Slider label="Smooth first" value={s.smooth} min={0} max={10} onChange={(smooth) => set({ smooth })} />
        </>
      )}
      outName={(b) => `${b} (posterized)`}
      render={(src, s, { scale }) => fx.apply(src, (i) => { if (s.smooth) fx.gaussianBlur(i, s.smooth * scale); fx.posterize(i, s.levels); })}
    />
  );
}
