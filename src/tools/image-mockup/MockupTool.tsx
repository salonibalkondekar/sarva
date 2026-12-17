import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, Slider, TextField } from '../../ui/fields.tsx';
import { defaults, GRADIENTS, renderMockup, type BgKind, type Frame, type MockOpts } from './mockup.ts';

interface Props {
  dropTitle: string;
  dropHint?: string;
  /** Fixed frame, or null to let the user choose (Screenshot Studio). */
  frame: Frame | null;
  initial?: Partial<MockOpts>;
  outSuffix: string;
}

const DEVICE_COLOURS = [
  { value: '#1d1f23', label: 'Black' },
  { value: '#e4e5e7', label: 'Silver' },
  { value: '#5b5e66', label: 'Graphite' },
  { value: '#24324a', label: 'Navy' },
  { value: '#e9d8c4', label: 'Gold' },
];

export default function MockupTool({ dropTitle, dropHint, frame, initial, outSuffix }: Props) {
  const start: MockOpts = { ...defaults, ...(frame ? { frame } : {}), ...initial };
  return (
    <SingleImageTool<MockOpts>
      dropTitle={dropTitle}
      dropHint={dropHint ?? 'PNG, JPG, WebP and more. Your screenshot stays on this device.'}
      action="Save image"
      initial={start}
      formats={['png', 'jpg', 'webp']}
      defaultFormat="png"
      previewSize={1200}
      outName={(b) => `${b} (${outSuffix})`}
      render={(src, s, info) => renderMockup(src, s, info.preview ? 1 : s.res)}
      panel={({ s, set, bitmap }) => {
        const f = s.frame;
        const windowish = f === 'browser' || f === 'mac' || f === 'windows';
        return (
          <>
            {frame === null && (
              <Segmented<Frame>
                label="Frame"
                name="frame"
                columns={4}
                value={f}
                onChange={(v) => set({ frame: v })}
                options={[{ value: 'none', label: 'None' }, { value: 'browser', label: 'Browser' }, { value: 'mac', label: 'macOS' }, { value: 'windows', label: 'Windows' }]}
              />
            )}
            {windowish && <Segmented label="Window style" name="theme" value={s.theme} onChange={(theme) => set({ theme })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />}
            {f === 'browser' && (
              <>
                <TextField label="Address" value={s.url} onChange={(url) => set({ url })} />
                <Check label="Show a tab" checked={s.tabs} onChange={(tabs) => set({ tabs })} />
              </>
            )}
            {(f === 'mac' || f === 'windows' || (f === 'browser' && s.tabs)) && <TextField label={f === 'browser' ? 'Tab title' : 'Window title'} value={s.title} onChange={(title) => set({ title })} />}
            {(f === 'none' || windowish) && <Slider label="Corner radius" value={s.radius} min={0} max={48} onChange={(radius) => set({ radius })} />}
            {f === 'phone' && (
              <>
                <Segmented label="Orientation" name="orientation" value={s.orientation} onChange={(orientation) => set({ orientation })} options={[{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
                <Segmented label="Camera" name="notch" columns={4} value={s.notch} onChange={(notch) => set({ notch })} options={[{ value: 'island', label: 'Pill' }, { value: 'notch', label: 'Notch' }, { value: 'hole', label: 'Dot' }, { value: 'none', label: 'None' }]} />
              </>
            )}
            {(f === 'phone' || f === 'laptop') && (
              <>
                <Segmented label="Body colour" name="device" columns={5} value={s.device} onChange={(device) => set({ device })} options={DEVICE_COLOURS} />
                <Segmented label="Screenshot" name="fit" value={s.fit} onChange={(fit) => set({ fit })} options={[{ value: 'fill', label: 'Fill screen' }, { value: 'fit', label: 'Show all' }]} />
              </>
            )}
            <Segmented<BgKind>
              label="Background"
              name="bg"
              columns={4}
              value={s.bg}
              onChange={(bg) => set({ bg })}
              options={[{ value: 'none', label: 'None' }, { value: 'solid', label: 'Colour' }, { value: 'gradient', label: 'Gradient' }, { value: 'blur', label: 'Blur' }]}
            />
            {s.bg === 'solid' && <ColorField label="Colour" value={s.color} onChange={(color) => set({ color })} />}
            {s.bg === 'gradient' && (
              <fieldset className="m-0 border-0 p-0">
                <legend className="sr-only">Gradient</legend>
                <div className="grid grid-cols-8 gap-1.5">
                  {GRADIENTS.map((g, i) => (
                    <label key={g.name} title={g.name} className={`block aspect-square cursor-pointer rounded-md border-2 ${s.gradient === i ? 'border-accent-strong' : 'border-transparent'}`} style={{ background: `linear-gradient(${g.angle}deg, ${g.stops.join(',')})` }}>
                      <input type="radio" className="sr-only" name="gradient" aria-label={g.name} checked={s.gradient === i} onChange={() => set({ gradient: i })} />
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <Slider label="Padding" value={s.padding} min={0} max={30} format={(v) => `${v}%`} onChange={(padding) => set({ padding })} />
            <Slider label="Shadow" value={s.shadow} min={0} max={100} onChange={(shadow) => set({ shadow })} />
            <Segmented
              label="Shape"
              name="aspect"
              columns={4}
              value={s.aspect}
              onChange={(aspect) => set({ aspect })}
              options={[{ value: 'auto', label: 'Auto' }, { value: '16:9', label: '16:9' }, { value: '1:1', label: '1:1' }, { value: '4:5', label: '4:5' }, { value: '9:16', label: '9:16' }, { value: '1.91:1', label: 'Link card' }, { value: '4:3', label: '4:3' }]}
            />
            {s.aspect !== 'auto' && <Slider label="Size inside" value={s.scale} min={40} max={100} format={(v) => `${v}%`} onChange={(scale) => set({ scale })} />}
            <Segmented label="Export size" name="res" value={s.res} onChange={(res) => set({ res })} options={[1, 2, 3].map((r) => ({ value: r, label: `${r}× · ${Math.round(bitmap.width * r)}px` }))} />
          </>
        );
      }}
    />
  );
}
