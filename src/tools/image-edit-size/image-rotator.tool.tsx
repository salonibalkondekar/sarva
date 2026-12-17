import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, Slider } from '../../ui/fields.tsx';
import { rotateMode } from './ops.ts';

interface S {
  angle: number;
  mode: 'expand' | 'straighten' | 'keep';
  fill: boolean;
  bg: string;
}

const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

export default function ImageRotator() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop an image to rotate"
      dropHint="Turn it by 90° steps or any angle, or straighten a tilted photo."
      action="Save image"
      initial={{ angle: 90, mode: 'expand', fill: false, bg: '#ffffff' }}
      panel={({ s, set }) => (
        <>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" className="btn btn-ghost px-2" onClick={() => set({ angle: norm(s.angle - 90) })}>↺ 90°</button>
            <button type="button" className="btn btn-ghost px-2" onClick={() => set({ angle: norm(s.angle + 90) })}>↻ 90°</button>
            <button type="button" className="btn btn-ghost px-2" onClick={() => set({ angle: norm(s.angle + 180) })}>180°</button>
          </div>
          <Slider label="Angle" value={s.angle} min={-180} max={180} step={0.5} format={(v) => `${v}°`} onChange={(angle) => set({ angle })} />
          {s.angle % 90 !== 0 && (
            <>
              <Segmented label="Corners" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'expand', label: 'Show all' }, { value: 'straighten', label: 'Crop' }, { value: 'keep', label: 'Same size' }]} />
              {s.mode !== 'straighten' && <Check label="Fill empty corners with a colour" checked={s.fill} onChange={(fill) => set({ fill })} />}
              {s.mode !== 'straighten' && s.fill && <ColorField label="Corner colour" value={s.bg} onChange={(bg) => set({ bg })} />}
            </>
          )}
        </>
      )}
      outName={(b) => `${b} (rotated)`}
      background={(s) => (s.fill ? s.bg : null)}
      render={(src, s) => rotateMode(src, s.angle, s.angle % 90 === 0 ? 'expand' : s.mode, s.fill ? s.bg : null)}
    />
  );
}
