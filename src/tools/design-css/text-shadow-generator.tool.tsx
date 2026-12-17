import { useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import { shadowCss, twValue, type Shadow } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool, Presets, ShadowLayers, Stage, TW_TABS, type StageBg } from './common.tsx';

const one = (p: Partial<Shadow>): Shadow => ({ x: 2, y: 2, blur: 4, spread: 0, color: '#000000', alpha: 30, inset: false, ...p });
const FRESH = one({});
type Look = { layers: Shadow[]; text: string; bg: StageBg };
const PRESETS: { name: string; value: Look }[] = [
  { name: 'Soft', value: { layers: [one({})], text: '#18181b', bg: 'light' } },
  { name: 'Glow', value: { layers: [one({ x: 0, y: 0, blur: 12, color: '#facc15', alpha: 90 }), one({ x: 0, y: 0, blur: 30, color: '#f97316', alpha: 60 })], text: '#fffbeb', bg: 'dark' } },
  { name: 'Neon', value: { layers: [one({ x: 0, y: 0, blur: 4, color: '#ffffff', alpha: 100 }), one({ x: 0, y: 0, blur: 12, color: '#22d3ee', alpha: 100 }), one({ x: 0, y: 0, blur: 28, color: '#22d3ee', alpha: 100 }), one({ x: 0, y: 0, blur: 56, color: '#0891b2', alpha: 100 })], text: '#ecfeff', bg: 'dark' } },
  { name: '3D', value: { layers: [1, 2, 3, 4, 5].map((i) => one({ x: i, y: i, blur: 0, color: '#9f1239', alpha: 100 })), text: '#fb7185', bg: 'light' } },
  { name: 'Outline', value: { layers: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [2, 0], [0, -2], [-2, 0]].map(([x, y]) => one({ x, y, blur: 0, color: '#18181b', alpha: 100 })), text: '#ffffff', bg: 'light' } },
  { name: 'Retro', value: { layers: [one({ x: 3, y: 3, blur: 0, color: '#f59e0b', alpha: 100 }), one({ x: 6, y: 6, blur: 0, color: '#0ea5e9', alpha: 100 })], text: '#18181b', bg: 'light' } },
  { name: 'Lifted', value: { layers: [one({ x: 0, y: 1, blur: 1, alpha: 25 }), one({ x: 0, y: 6, blur: 14, alpha: 25 })], text: '#ffffff', bg: 'colour' } },
  { name: 'Engraved', value: { layers: [one({ x: 0, y: 1, blur: 0, color: '#ffffff', alpha: 80 })], text: '#a1a1aa', bg: 'light' } },
];

const START = { layers: PRESETS[0].value.layers, sel: 0, words: 'Sarva', size: 96, weight: 800, text: '#18181b', bg: 'light' as StageBg, out: 'css' as 'css' | 'tailwind' };

export default function TextShadowGenerator() {
  const [s, set, reset] = useSaved('design-text-shadow', START);
  const value = shadowCss(s.layers, true);
  const code = s.out === 'css' ? `text-shadow: ${value};` : `[text-shadow:${twValue(value)}]`;
  return (
    <CssTool
      label="Text shadow"
      code={() => code}
      onReset={reset}
      panel={
        <>
          <ShadowLayers text layers={s.layers} sel={s.sel} fresh={FRESH} onSel={(sel) => set({ sel })} onChange={(l, sel) => set({ layers: l, ...(sel !== undefined ? { sel } : {}) })} />
          <Presets items={PRESETS} onPick={(p) => set({ ...p, sel: 0 })} render={(p) => <span className="text-[20px] font-extrabold" style={{ color: p.text, textShadow: shadowCss(p.layers.map((x) => ({ ...x, blur: x.blur / 2 })), true), background: p.bg === 'dark' ? '#18181b' : p.bg === 'colour' ? '#a78bfa' : undefined, padding: '0 6px', borderRadius: 4 }}>Aa</span>} />
        </>
      }
    >
      <Stage bg={s.bg} onBg={(bg) => set({ bg })} height={300}>
        <p className="m-0 max-w-full text-center leading-tight break-words" style={{ fontSize: s.size, fontWeight: s.weight, color: s.text, textShadow: value }} data-preview>
          {s.words || 'Sarva'}
        </p>
      </Stage>
      <section className="card grid gap-3 p-3.5 sm:grid-cols-[1fr_1fr_1fr]">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          Words
          <input className="field" value={s.words} onChange={(e) => set({ words: e.target.value })} />
        </label>
        <Slider label="Size" value={s.size} min={16} max={180} onChange={(size) => set({ size })} format={(v) => `${v}px`} />
        <Slider label="Weight" value={s.weight} min={100} max={900} step={100} onChange={(weight) => set({ weight })} />
        <div className="sm:col-span-3 sm:max-w-[320px]">
          <ColorIn compact label="Text colour" value={s.text} onChange={(text) => set({ text })} />
        </div>
      </section>
      <CodeBox code={code} tabs={TW_TABS} tab={s.out} onTab={(out) => set({ out })} />
    </CssTool>
  );
}
