import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

type Kind = 'gaussian' | 'motion';

export default function BlurImage() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to blur it"
      initial={{ kind: 'gaussian' as Kind, radius: 8, angle: 0 }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Blur" name="kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'gaussian', label: 'Soft' }, { value: 'motion', label: 'Motion' }]} />
          <Slider label={s.kind === 'motion' ? 'Length' : 'Radius'} value={s.radius} min={1} max={s.kind === 'motion' ? 120 : 80} format={(v) => `${v} px`} onChange={(radius) => set({ radius })} />
          {s.kind === 'motion' && <Slider label="Direction" value={s.angle} min={0} max={179} format={(v) => `${v}°`} onChange={(angle) => set({ angle })} />}
        </>
      )}
      outName={(b) => `${b} (blurred)`}
      render={(src, s, { scale }) => fx.apply(src, (i) => (s.kind === 'motion' ? fx.motionBlur(i, s.radius * scale, s.angle) : fx.gaussianBlur(i, s.radius * scale)))}
    />
  );
}
