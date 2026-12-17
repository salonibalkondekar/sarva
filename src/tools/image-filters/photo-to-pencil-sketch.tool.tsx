import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function PencilSketch() {
  return (
    <SingleImageTool
      dropTitle="Drop a photo to turn it into a pencil sketch"
      initial={{ colour: false, detail: 12, darkness: 20 }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Pencil" name="colour" value={s.colour ? 'colour' : 'grey'} onChange={(v) => set({ colour: v === 'colour' })} options={[{ value: 'grey', label: 'Graphite' }, { value: 'colour', label: 'Colour' }]} />
          <Slider label="Stroke width" value={s.detail} min={2} max={40} onChange={(detail) => set({ detail })} />
          <Slider label="Darkness" value={s.darkness} min={0} max={100} onChange={(darkness) => set({ darkness })} />
        </>
      )}
      outName={(b) => `${b} (sketch)`}
      render={(src, s, { scale }) => fx.apply(src, (i) => fx.pencil(i, s.detail * scale, s.darkness, s.colour))}
    />
  );
}
