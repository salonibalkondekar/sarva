import { useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { fromOklch, toHex, toOklch, tryParse } from '../../lib/design/color.ts';
import { cssRule, withAlpha } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool, Presets, Stage, type StageBg } from './common.tsx';

type Fill = 'solid' | 'gradient' | 'outline';
type Hover = 'darker' | 'lift' | 'glow';
type Depth = 'none' | 'soft' | 'strong';
interface Btn {
  text: string;
  size: number;
  weight: number;
  padX: number;
  padY: number;
  radius: number;
  fill: Fill;
  c1: string;
  c2: string;
  ink: string;
  border: number;
  depth: Depth;
  hover: Hover;
  speed: number;
}
const base: Btn = { text: 'Get started', size: 16, weight: 600, padX: 24, padY: 12, radius: 10, fill: 'solid', c1: '#4f46e5', c2: '#db2777', ink: '#ffffff', border: 0, depth: 'soft', hover: 'darker', speed: 150 };
const PRESETS: { name: string; value: Partial<Btn> }[] = [
  { name: 'Classic', value: {} },
  { name: 'Pill', value: { radius: 999, padX: 28, c1: '#0f766e' } },
  { name: 'Outline', value: { fill: 'outline', border: 2, ink: '#4f46e5', depth: 'none' } },
  { name: 'Sunset', value: { fill: 'gradient', c1: '#f97316', c2: '#db2777', radius: 12, hover: 'glow' } },
  { name: 'Dark', value: { c1: '#18181b', radius: 8, depth: 'strong', hover: 'lift' } },
  { name: 'Square', value: { radius: 0, c1: '#2563eb', weight: 700, depth: 'none' } },
  { name: 'Soft', value: { c1: '#e0e7ff', ink: '#3730a3', depth: 'none' } },
  { name: 'Ocean', value: { fill: 'gradient', c1: '#06b6d4', c2: '#4f46e5', radius: 999, hover: 'lift' } },
];

function shade(c: string, dl: number): string {
  const p = tryParse(c);
  if (!p) return c;
  const [l, ch, h] = toOklch(p);
  return toHex(fromOklch([Math.min(1, Math.max(0, l + dl)), ch, Number.isNaN(h) ? 0 : h]));
}

function buttonCss(b: Btn, sel = '.button', demo = false): string {
  const st = (state: string, cls: string) => (demo ? `${sel}:${state}, ${sel}.${cls}` : `${sel}:${state}`);
  const bg = b.fill === 'gradient' ? `linear-gradient(135deg, ${b.c1}, ${b.c2})` : b.fill === 'outline' ? 'transparent' : b.c1;
  const shadow = b.depth === 'soft' ? `0 1px 2px ${withAlpha('#000000', 12)}, 0 4px 12px ${withAlpha(b.c1, 25)}` : b.depth === 'strong' ? `0 2px 4px ${withAlpha('#000000', 20)}, 0 10px 24px ${withAlpha(b.c1, 40)}` : '';
  const border = b.fill === 'outline' ? Math.max(1, b.border) : b.border;
  const hover: string[] = [];
  if (b.hover === 'darker') hover.push(b.fill === 'gradient' ? 'filter: brightness(0.92);' : b.fill === 'outline' ? `background: ${withAlpha(b.c1, 10)};` : `background: ${shade(b.c1, -0.06)};`);
  if (b.hover === 'lift') hover.push('transform: translateY(-2px);', `box-shadow: 0 6px 16px ${withAlpha(b.c1, 35)};`);
  if (b.hover === 'glow') hover.push(`box-shadow: 0 0 0 4px ${withAlpha(b.c1, 25)}, 0 8px 24px ${withAlpha(b.c2, 40)};`);
  return [
    cssRule(sel, [
      'display: inline-flex;',
      'align-items: center;',
      'justify-content: center;',
      `padding: ${b.padY}px ${b.padX}px;`,
      `font: ${b.weight} ${b.size}px/1.2 system-ui, sans-serif;`,
      `color: ${b.ink};`,
      `background: ${bg};`,
      `border: ${border ? `${border}px solid ${b.fill === 'outline' ? b.c1 : shade(b.c1, -0.08)}` : '0'};`,
      `border-radius: ${b.radius}px;`,
      shadow && `box-shadow: ${shadow};`,
      'cursor: pointer;',
      b.speed > 0 && `transition: background ${b.speed}ms, transform ${b.speed}ms, box-shadow ${b.speed}ms, filter ${b.speed}ms;`,
    ]),
    cssRule(st('hover', 'is-hover'), hover),
    cssRule(st('focus-visible', 'is-focus'), [`outline: 2px solid ${b.fill === 'outline' ? b.c1 : shade(b.c1, -0.1)};`, 'outline-offset: 3px;']),
    cssRule(st('active', 'is-active'), ['transform: translateY(1px) scale(0.98);', b.depth !== 'none' && 'box-shadow: none;']),
    cssRule(`${sel}:disabled`, ['opacity: 0.5;', 'cursor: not-allowed;', 'transform: none;']),
  ].join('\n\n');
}

export default function ButtonGenerator() {
  const [s, set, reset] = useSaved('design-button', { ...base, bg: 'light' as StageBg });
  const b = { ...s, radius: s.radius >= 40 ? 999 : s.radius };
  const code = buttonCss(b);
  const ink = (fill: Fill) => (fill === 'outline' ? s.c1 : '#ffffff');
  return (
    <CssTool
      label="Button"
      code={() => code}
      onReset={reset}
      panel={
        <>
          <Presets items={PRESETS} onPick={(p) => set({ ...base, ...p })} render={(p) => {
            const b = { ...base, ...p };
            return <span className="px-2 py-1 text-[11px] font-semibold" style={{ background: b.fill === 'gradient' ? `linear-gradient(135deg, ${b.c1}, ${b.c2})` : b.fill === 'outline' ? 'transparent' : b.c1, color: b.ink, border: b.fill === 'outline' ? `1.5px solid ${b.c1}` : 0, borderRadius: Math.min(b.radius, 14) }}>Go</span>;
          }} />
          <Segmented label="Fill" name="bt-fill" value={s.fill} options={[{ value: 'solid', label: 'Solid' }, { value: 'gradient', label: 'Gradient' }, { value: 'outline', label: 'Outline' }]} onChange={(fill: Fill) => set({ fill, ink: ink(fill), border: fill === 'outline' ? Math.max(2, s.border) : s.border })} />
          <ColorIn compact label={s.fill === 'gradient' ? 'From' : 'Colour'} value={s.c1} onChange={(c1) => set({ c1 })} />
          {s.fill === 'gradient' && <ColorIn compact label="To" value={s.c2} onChange={(c2) => set({ c2 })} />}
          <ColorIn compact label="Text colour" value={s.ink} onChange={(v) => set({ ink: v })} />
          <Slider label="Corner radius" value={Math.min(s.radius, 40)} min={0} max={40} onChange={(radius) => set({ radius })} format={(v) => (v >= 40 ? 'Pill' : `${v}px`)} />
          <Segmented label="Weight" name="bt-weight" value={s.weight} options={[400, 500, 600, 700].map((v) => ({ value: v, label: String(v) }))} onChange={(weight) => set({ weight })} />
          <Slider label="Border" value={s.border} min={0} max={6} onChange={(border) => set({ border })} format={(v) => `${v}px`} />
          <Segmented label="Depth" name="bt-depth" value={s.depth} options={[{ value: 'none', label: 'Flat' }, { value: 'soft', label: 'Soft' }, { value: 'strong', label: 'Strong' }]} onChange={(depth: Depth) => set({ depth })} />
          <Segmented label="On hover" name="bt-hover" value={s.hover} options={[{ value: 'darker', label: 'Darker' }, { value: 'lift', label: 'Lift' }, { value: 'glow', label: 'Glow' }]} onChange={(hover: Hover) => set({ hover })} />
          <Slider label="Speed" value={s.speed} min={0} max={500} step={10} onChange={(speed) => set({ speed })} format={(v) => (v ? `${v}ms` : 'Instant')} />
        </>
      }
    >
      <style>{buttonCss(b, '.sarva-button', true)}</style>
      <Stage bg={s.bg} onBg={(bg) => set({ bg })} height={300}>
        <div className="flex flex-col items-center gap-6">
          <button type="button" className="sarva-button" data-preview>
            {s.text || 'Button'}
          </button>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[12px] text-muted" data-states>
            {[
              ['Hover', 'is-hover'],
              ['Focus', 'is-focus'],
              ['Pressed', 'is-active'],
            ].map(([l, c]) => (
              <span key={c} className="flex flex-col items-center gap-1.5">
                <span className={`sarva-button pointer-events-none ${c}`}>
                  {s.text || 'Button'}
                </span>
                <span className={s.bg === 'dark' ? 'text-zinc-300' : ''}>{l}</span>
              </span>
            ))}
          </div>
        </div>
      </Stage>
      <section className="card grid gap-3 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
          Words
          <input className="field" value={s.text} onChange={(e) => set({ text: e.target.value })} />
        </label>
        <Slider label="Text size" value={s.size} min={11} max={28} onChange={(size) => set({ size })} format={(v) => `${v}px`} />
        <Slider label="Side padding" value={s.padX} min={4} max={64} onChange={(padX) => set({ padX })} format={(v) => `${v}px`} />
        <Slider label="Top padding" value={s.padY} min={2} max={32} onChange={(padY) => set({ padY })} format={(v) => `${v}px`} />
      </section>
      <CodeBox code={code} />
    </CssTool>
  );
}
