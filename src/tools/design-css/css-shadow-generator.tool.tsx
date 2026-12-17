import { useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { shadowCss, smoothShadow, twValue, type Shadow } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool, Presets, ShadowLayers, Stage, TW_TABS, type StageBg } from './common.tsx';

const one = (p: Partial<Shadow>): Shadow => ({ x: 0, y: 8, blur: 24, spread: 0, color: '#000000', alpha: 15, inset: false, ...p });
const FRESH = one({});
const PRESETS: { name: string; value: Shadow[] }[] = [
  { name: 'Soft', value: [one({ y: 8, blur: 24, alpha: 12 })] },
  { name: 'Small', value: [one({ y: 1, blur: 3, alpha: 12 }), one({ y: 1, blur: 2, alpha: 24 })] },
  { name: 'Lifted', value: [one({ y: 20, blur: 40, spread: -12, alpha: 30 })] },
  { name: 'Floating', value: [one({ y: 2, blur: 4, alpha: 6 }), one({ y: 8, blur: 16, alpha: 8 }), one({ y: 24, blur: 48, alpha: 12 })] },
  { name: 'Hard', value: [one({ x: 6, y: 6, blur: 0, alpha: 100 })] },
  { name: 'Outline', value: [one({ y: 0, blur: 0, spread: 2, color: '#4f46e5', alpha: 100 })] },
  { name: 'Glow', value: [one({ y: 0, blur: 32, spread: 4, color: '#8b5cf6', alpha: 60 })] },
  { name: 'Pressed', value: [one({ y: 2, blur: 6, alpha: 25, inset: true })] },
];

type Mode = 'layers' | 'smooth';
const START = {
  mode: 'layers' as Mode,
  layers: PRESETS[0].value,
  sel: 0,
  smooth: { distance: 48, angle: 180, softness: 100, darkness: 40, layers: 5, color: '#000000' },
  box: '#ffffff',
  radius: 16,
  bg: 'light' as StageBg,
  out: 'css' as 'css' | 'tailwind',
};

export default function ShadowGenerator() {
  const [s, set, reset] = useSaved('design-box-shadow', START);
  const layers = s.mode === 'smooth' ? smoothShadow(s.smooth) : s.layers;
  const value = shadowCss(layers);
  const code = s.out === 'css' ? `box-shadow: ${value};` : `shadow-[${twValue(value)}]`;
  const sm = (p: Partial<typeof s.smooth>) => set({ smooth: { ...s.smooth, ...p } });

  return (
    <CssTool
      label="Box shadow"
      code={() => code}
      onReset={reset}
      panel={
        <>
          <Segmented label="Build it from" name="sh-mode" value={s.mode} options={[{ value: 'layers', label: 'Layers' }, { value: 'smooth', label: 'Smooth light' }]} onChange={(mode: Mode) => set({ mode })} />
          {s.mode === 'layers' ? (
            <ShadowLayers layers={s.layers} sel={s.sel} fresh={FRESH} onSel={(sel) => set({ sel })} onChange={(l, sel) => set({ layers: l, ...(sel !== undefined ? { sel } : {}) })} />
          ) : (
            <>
              <Slider label="Distance" value={s.smooth.distance} min={2} max={160} onChange={(distance) => sm({ distance })} format={(v) => `${v}px`} />
              <Slider label="Direction" value={s.smooth.angle} min={0} max={359} onChange={(angle) => sm({ angle })} format={(v) => `${v}°`} />
              <Slider label="Softness" value={s.smooth.softness} min={0} max={200} onChange={(softness) => sm({ softness })} format={(v) => `${v}%`} />
              <Slider label="Darkness" value={s.smooth.darkness} min={1} max={100} onChange={(darkness) => sm({ darkness })} format={(v) => `${v}%`} />
              <Slider label="Layers" value={s.smooth.layers} min={1} max={8} onChange={(n) => sm({ layers: n })} />
              <ColorIn compact label="Shadow colour" value={s.smooth.color} onChange={(color) => sm({ color })} />
            </>
          )}
          <Presets items={PRESETS} onPick={(l) => set({ mode: 'layers', layers: l, sel: 0 })} render={(l) => <span className="h-6 w-8 rounded bg-white" style={{ boxShadow: shadowCss(l.map((x) => ({ ...x, x: x.x / 3, y: x.y / 3, blur: x.blur / 3, spread: x.spread / 3 }))) }} />} />
          <ColorIn compact label="Box colour" value={s.box} onChange={(box) => set({ box })} />
          <Slider label="Corner radius" value={s.radius} min={0} max={100} onChange={(radius) => set({ radius })} format={(v) => `${v}px`} />
        </>
      }
    >
      <Stage bg={s.bg} onBg={(bg) => set({ bg })} height={360}>
        <div className="h-[180px] w-[220px]" style={{ background: s.box, borderRadius: s.radius, boxShadow: value }} data-preview />
      </Stage>
      <CodeBox code={code} tabs={TW_TABS} tab={s.out} onTab={(out) => set({ out })} />
    </CssTool>
  );
}
