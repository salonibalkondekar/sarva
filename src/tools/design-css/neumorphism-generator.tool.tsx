import { useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { neuCss, type Neu, type NeuShape } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool } from './common.tsx';

const START: Neu & { size: number } = { color: '#e0e5ec', distance: 12, blur: 24, intensity: 60, light: 0, shape: 'flat', radius: 32, size: 200 };
const LIGHTS = [
  { value: 0, label: '↖ Top left' },
  { value: 1, label: '↗ Top right' },
  { value: 3, label: '↙ Bottom left' },
  { value: 2, label: '↘ Bottom right' },
] as const;

export default function Neumorphism() {
  const [s, set, reset] = useSaved('design-neu', START);
  const n = neuCss(s);
  const code = [`background: ${n.background};`, `border-radius: ${s.radius}px;`, `box-shadow: ${n.boxShadow};`].join('\n');
  const full = `/* page background */\nbackground: ${s.color};\n\n/* the element */\n${code}`;
  return (
    <CssTool
      label="Soft UI"
      code={() => full}
      onReset={reset}
      panel={
        <>
          <ColorIn compact label="Colour" value={s.color} onChange={(color) => set({ color })} />
          <Segmented label="Shape" name="neu-shape" value={s.shape} options={[{ value: 'flat', label: 'Flat' }, { value: 'concave', label: 'Dip' }, { value: 'convex', label: 'Dome' }, { value: 'pressed', label: 'Pressed' }]} onChange={(shape: NeuShape) => set({ shape })} />
          <Segmented label="Light comes from" name="neu-light" columns={2} value={s.light} options={LIGHTS.map((l) => ({ ...l }))} onChange={(light) => set({ light: light as Neu['light'] })} />
          <Slider label="Size" value={s.size} min={60} max={320} onChange={(size) => set({ size, distance: Math.round(size * 0.06), blur: Math.round(size * 0.12) })} format={(v) => `${v}px`} />
          <Slider label="Corner radius" value={s.radius} min={0} max={Math.round(s.size / 2)} onChange={(radius) => set({ radius })} format={(v) => `${v}px`} />
          <Slider label="Distance" value={s.distance} min={1} max={50} onChange={(distance) => set({ distance })} format={(v) => `${v}px`} />
          <Slider label="Blur" value={s.blur} min={0} max={100} onChange={(blur) => set({ blur })} format={(v) => `${v}px`} />
          <Slider label="Strength" value={s.intensity} min={5} max={100} onChange={(intensity) => set({ intensity })} format={(v) => `${v}%`} />
        </>
      }
    >
      <section className="flex min-h-[380px] items-center justify-center rounded-xl border border-line p-6" style={{ background: s.color }} data-stage>
        <div style={{ width: s.size, height: s.size, borderRadius: Math.min(s.radius, s.size / 2), background: n.background, boxShadow: n.boxShadow }} data-preview />
      </section>
      <CodeBox code={full} />
    </CssTool>
  );
}
