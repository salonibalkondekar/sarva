import { useEffect, useRef, useState } from 'react';
import { useSaved } from '../../ui/calc/kit.tsx';
import { Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { withAlpha } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool } from './common.tsx';

const SCENES = {
  sunset: 'radial-gradient(at 20% 25%, #ff7a59 0, transparent 45%), radial-gradient(at 80% 20%, #ffd166 0, transparent 40%), radial-gradient(at 70% 85%, #c13584 0, transparent 50%), radial-gradient(at 15% 90%, #5b5bd6 0, transparent 45%), #2b1b4a',
  ocean: 'radial-gradient(at 25% 30%, #22d3ee 0, transparent 45%), radial-gradient(at 80% 30%, #6366f1 0, transparent 45%), radial-gradient(at 50% 90%, #10b981 0, transparent 50%), #0c1a3a',
  candy: 'radial-gradient(at 20% 20%, #f9a8d4 0, transparent 45%), radial-gradient(at 85% 35%, #a5b4fc 0, transparent 45%), radial-gradient(at 40% 90%, #fde68a 0, transparent 50%), #fdf2f8',
} as const;
type Scene = keyof typeof SCENES | 'picture';

const START = { scene: 'sunset' as Scene, blur: 16, alpha: 20, saturate: 160, tint: '#ffffff', border: 30, radius: 20, shadow: true, tab: 'css' as 'css' | 'tailwind' };

export default function Glassmorphism() {
  const [s, set, reset] = useSaved('design-glass', START);
  const [pic, setPic] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (pic && URL.revokeObjectURL(pic)), [pic]);
  const take = (f: File[]) => {
    const img = f.find((x) => x.type.startsWith('image/'));
    if (!img) return;
    setPic(URL.createObjectURL(img));
    set({ scene: 'picture' });
  };
  const scene = s.scene === 'picture' && pic ? `center / cover no-repeat url("${pic}")` : SCENES[s.scene === 'picture' ? 'sunset' : s.scene];
  const filter = `blur(${s.blur}px)${s.saturate !== 100 ? ` saturate(${s.saturate}%)` : ''}`;
  const style = {
    background: withAlpha(s.tint, s.alpha),
    backdropFilter: filter,
    WebkitBackdropFilter: filter,
    border: s.border ? `1px solid ${withAlpha('#ffffff', s.border)}` : undefined,
    borderRadius: s.radius,
    boxShadow: s.shadow ? `0 8px 32px ${withAlpha('#000000', 18)}` : undefined,
  };
  const lines = [
    `background: ${style.background};`,
    `backdrop-filter: ${filter};`,
    `-webkit-backdrop-filter: ${filter};`,
    s.border ? `border: ${style.border};` : '',
    `border-radius: ${s.radius}px;`,
    s.shadow ? `box-shadow: ${style.boxShadow};` : '',
  ].filter(Boolean);
  const tw = [
    `bg-[${style.background.replace(/ /g, '_')}]`,
    `backdrop-blur-[${s.blur}px]`,
    s.saturate !== 100 ? `backdrop-saturate-[${s.saturate}%]` : '',
    s.border ? `border border-white/${s.border}` : '',
    `rounded-[${s.radius}px]`,
    s.shadow ? `shadow-[0_8px_32px_rgb(0_0_0/0.18)]` : '',
  ].filter(Boolean);
  const code = s.tab === 'css' ? lines.join('\n') : tw.join(' ');
  return (
    <CssTool
      label="Glass"
      code={() => code}
      onReset={() => {
        reset();
        setPic(null);
      }}
      onFiles={take}
      overlayText="Drop a picture to put behind the glass"
      actions={
        <button type="button" className="btn" onClick={() => file.current?.click()}>
          <Icon d="M4 16l4-4 4 4 4-6 4 6M4 4h16v16H4z" />
          Use a picture
        </button>
      }
      panel={
        <>
          <Slider label="Blur" value={s.blur} min={0} max={40} onChange={(blur) => set({ blur })} format={(v) => `${v}px`} />
          <Slider label="Tint strength" value={s.alpha} min={0} max={100} onChange={(alpha) => set({ alpha })} format={(v) => `${v}%`} />
          <Slider label="Colour boost" value={s.saturate} min={50} max={250} step={5} onChange={(saturate) => set({ saturate })} format={(v) => `${v}%`} />
          <ColorIn compact label="Tint" value={s.tint} onChange={(tint) => set({ tint })} />
          <Slider label="Edge" value={s.border} min={0} max={100} onChange={(border) => set({ border })} format={(v) => (v ? `${v}%` : 'None')} />
          <Slider label="Corner radius" value={s.radius} min={0} max={48} onChange={(radius) => set({ radius })} format={(v) => `${v}px`} />
          <Segmented label="Shadow" name="gl-shadow" value={s.shadow ? 'on' : 'off'} options={[{ value: 'on', label: 'Soft' }, { value: 'off', label: 'None' }]} onChange={(v) => set({ shadow: v === 'on' })} />
          <Segmented label="Behind" name="gl-scene" columns={2} value={s.scene === 'picture' && !pic ? 'sunset' : s.scene} options={[{ value: 'sunset', label: 'Sunset' }, { value: 'ocean', label: 'Ocean' }, { value: 'candy', label: 'Candy' }, ...(pic ? [{ value: 'picture' as Scene, label: 'Your picture' }] : [])]} onChange={(scene: Scene) => set({ scene })} />
        </>
      }
    >
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (take([...(e.target.files ?? [])]), (e.target.value = ''))} />
      <section className="relative flex min-h-[380px] items-center justify-center overflow-hidden rounded-xl border border-line p-6" style={{ background: scene }} data-stage>
        <div className="pointer-events-none absolute top-10 left-[18%] h-28 w-28 rounded-full bg-white/70" />
        <div className="pointer-events-none absolute right-[16%] bottom-10 h-20 w-36 rotate-12 rounded-2xl bg-black/40" />
        <div className="relative flex w-[320px] max-w-full flex-col gap-2 p-6 text-white" style={style} data-preview>
          <span className="text-[13px] font-medium opacity-80">Frosted card</span>
          <span className="text-[26px] font-semibold leading-tight">Glass that shows what’s behind it</span>
          <span className="text-[13px] opacity-80">Move the sliders to change the frost.</span>
        </div>
      </section>
      <CodeBox code={code} tabs={[{ value: 'css', label: 'CSS' }, { value: 'tailwind', label: 'Tailwind' }]} tab={s.tab} onTab={(tab) => set({ tab })} />
    </CssTool>
  );
}
