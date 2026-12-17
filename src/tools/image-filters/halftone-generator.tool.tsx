import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import * as fx from './fx.ts';

export default function Halftone() {
  return (
    <SingleImageTool
      dropTitle="Drop an image to make a halftone"
      dropHint="The dotted look of printed newspapers and comics."
      initial={{ dot: 6, angle: 0, shape: 'circle' as fx.DotShape, mode: 'mono' as 'mono' | 'cmyk', ink: '#111111', paper: '#ffffff' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Colours" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'mono', label: 'One ink' }, { value: 'cmyk', label: 'CMYK' }]} />
          <Segmented label="Dot shape" name="shape" columns={4} value={s.shape} onChange={(shape) => set({ shape })} options={[{ value: 'circle', label: 'Round' }, { value: 'square', label: 'Square' }, { value: 'diamond', label: 'Diamond' }, { value: 'line', label: 'Lines' }]} />
          <Slider label="Dot size" value={s.dot} min={3} max={60} format={(v) => `${v} px`} onChange={(dot) => set({ dot })} />
          <Slider label="Screen angle" value={s.angle} min={0} max={90} format={(v) => `${v}°`} onChange={(angle) => set({ angle })} />
          {s.mode === 'mono' && (
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Ink" value={s.ink} onChange={(ink) => set({ ink })} />
              <ColorField label="Paper" value={s.paper} onChange={(paper) => set({ paper })} />
            </div>
          )}
        </>
      )}
      outName={(b) => `${b} (halftone)`}
      render={(src, s, { scale }) => fx.halftone(src, Math.max(2, s.dot * scale), s.angle, s.shape, s.mode, s.ink, s.paper)}
    />
  );
}
