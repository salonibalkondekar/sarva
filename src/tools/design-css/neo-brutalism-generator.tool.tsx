import { useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { cssRule } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool, Presets, Stage, type StageBg } from './common.tsx';

interface Look {
  fill: string;
  ink: string;
  line: string;
  width: number;
  x: number;
  y: number;
  radius: number;
}
const PRESETS: { name: string; value: Look }[] = [
  { name: 'Lemon', value: { fill: '#fde047', ink: '#000000', line: '#000000', width: 3, x: 6, y: 6, radius: 0 } },
  { name: 'Mint', value: { fill: '#86efac', ink: '#000000', line: '#000000', width: 3, x: 5, y: 5, radius: 8 } },
  { name: 'Pink', value: { fill: '#f9a8d4', ink: '#000000', line: '#000000', width: 4, x: 8, y: 8, radius: 12 } },
  { name: 'Sky', value: { fill: '#93c5fd', ink: '#000000', line: '#000000', width: 2, x: 4, y: 4, radius: 6 } },
  { name: 'Coral', value: { fill: '#fb923c', ink: '#000000', line: '#000000', width: 3, x: -6, y: 6, radius: 0 } },
  { name: 'Ink', value: { fill: '#18181b', ink: '#ffffff', line: '#18181b', width: 3, x: 6, y: 6, radius: 4 } },
  { name: 'Paper', value: { fill: '#fffbeb', ink: '#000000', line: '#000000', width: 2, x: 3, y: 3, radius: 16 } },
  { name: 'Lilac', value: { fill: '#c4b5fd', ink: '#000000', line: '#000000', width: 3, x: 6, y: 6, radius: 999 } },
];
type Press = 'press' | 'lift' | 'none';
const START = { ...PRESETS[0].value, shadow: '#000000', press: 'press' as Press, bg: 'light' as StageBg };

function brutalCss(s: typeof START, sel = '.card'): string {
  const px = (v: number) => (v ? `${v}px` : '0');
  const shadow = (k: number) => `${px(Math.round(s.x * k))} ${px(Math.round(s.y * k))} 0 ${s.shadow}`;
  const out = [
    cssRule(sel, [`background: ${s.fill};`, `color: ${s.ink};`, `border: ${s.width}px solid ${s.line};`, `border-radius: ${s.radius}px;`, `box-shadow: ${shadow(1)};`, s.press !== 'none' && 'transition: transform 0.12s, box-shadow 0.12s;']),
  ];
  if (s.press === 'press') {
    out.push(cssRule(`${sel}:hover`, [`transform: translate(${px(Math.round(s.x / 2))}, ${px(Math.round(s.y / 2))});`, `box-shadow: ${shadow(0.5)};`]));
    out.push(cssRule(`${sel}:active`, [`transform: translate(${px(s.x)}, ${px(s.y)});`, 'box-shadow: none;']));
  }
  if (s.press === 'lift') out.push(cssRule(`${sel}:hover`, [`transform: translate(${px(-Math.round(s.x / 3))}, ${px(-Math.round(s.y / 3))});`, `box-shadow: ${shadow(1.5)};`]));
  return out.join('\n\n');
}

export default function NeoBrutalism() {
  const [s, set, reset] = useSaved('design-brutal', START);
  const code = brutalCss(s);
  const live = brutalCss(s, '.sarva-brutal');
  return (
    <CssTool
      label="Neo-brutalism"
      code={() => code}
      onReset={reset}
      panel={
        <>
          <Presets items={PRESETS} onPick={(p) => set(p)} render={(p) => <span className="h-6 w-9" style={{ background: p.fill, border: `2px solid ${p.line}`, borderRadius: Math.min(p.radius, 12), boxShadow: `${Math.sign(p.x) * 3}px 3px 0 #000` }} />} />
          <ColorIn compact label="Fill" value={s.fill} onChange={(fill) => set({ fill })} />
          <ColorIn compact label="Text" value={s.ink} onChange={(ink) => set({ ink })} />
          <ColorIn compact label="Border and shadow" value={s.line} onChange={(line) => set({ line, shadow: line })} />
          <Slider label="Border" value={s.width} min={0} max={8} onChange={(width) => set({ width })} format={(v) => `${v}px`} />
          <Slider label="Shadow across" value={s.x} min={-16} max={16} onChange={(x) => set({ x })} format={(v) => `${v}px`} />
          <Slider label="Shadow down" value={s.y} min={-16} max={16} onChange={(y) => set({ y })} format={(v) => `${v}px`} />
          <Slider label="Corner radius" value={Math.min(s.radius, 40)} min={0} max={40} onChange={(radius) => set({ radius })} format={(v) => `${v}px`} />
          <Segmented label="On hover" name="nb-press" value={s.press} options={[{ value: 'press', label: 'Press in' }, { value: 'lift', label: 'Lift' }, { value: 'none', label: 'Nothing' }]} onChange={(press: Press) => set({ press })} />
        </>
      }
    >
      <style>{live}</style>
      <Stage bg={s.bg} onBg={(bg) => set({ bg })} height={340} options={['light', 'dark', 'colour', 'checks']}>
        <div className="flex flex-wrap items-center justify-center gap-6">
          <div className="sarva-brutal flex w-[260px] flex-col gap-2 p-5" data-preview>
            <span className="text-[22px] font-extrabold leading-tight">Bold and blocky</span>
            <span className="text-[14px]">Thick lines, flat colour and a hard shadow.</span>
          </div>
          <button type="button" className="sarva-brutal cursor-pointer px-5 py-2.5 text-[15px] font-bold" data-button>
            Press me
          </button>
        </div>
      </Stage>
      <CodeBox code={code} />
    </CssTool>
  );
}
