import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

type Method = 'sobel' | 'laplacian';

export default function EdgeDetection() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to find its edges"
      initial={{ method: 'sobel' as Method, strength: 100, invert: false, colour: false }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Method" name="method" value={s.method} onChange={(method) => set({ method })} options={[{ value: 'sobel', label: 'Sobel' }, { value: 'laplacian', label: 'Laplacian' }]} />
          <Slider label="Strength" value={s.strength} min={20} max={400} format={(v) => `${v}%`} onChange={(strength) => set({ strength })} />
          <Check label="Dark lines on white" checked={s.invert} onChange={(invert) => set({ invert })} />
          <Check label="Keep colours" checked={s.colour} onChange={(colour) => set({ colour })} />
        </>
      )}
      outName={(b) => `${b} (edges)`}
      render={(src, s) => fx.apply(src, (i) => fx.edges(i, s.method, s.strength / 100, s.invert, s.colour))}
    />
  );
}
