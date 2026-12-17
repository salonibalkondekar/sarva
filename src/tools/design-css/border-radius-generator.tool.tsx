import { useSaved } from '../../ui/calc/kit.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { blobRadius, radiusCss, twValue, type Radius } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool, Presets, Stage, TW_TABS, type StageBg } from './common.tsx';

type Four = [number, number, number, number];
const r = (h: Four, v: Four = h, unit: Radius['unit'] = 'px', elliptical = false): Radius => ({ h, v, unit, elliptical });
const PRESETS: { name: string; value: Radius }[] = [
  { name: 'Rounded', value: r([16, 16, 16, 16]) },
  { name: 'Pill', value: r([999, 999, 999, 999]) },
  { name: 'Circle', value: r([50, 50, 50, 50], undefined, '%') },
  { name: 'Leaf', value: r([0, 80, 0, 80]) },
  { name: 'Tab', value: r([20, 20, 0, 0]) },
  { name: 'Speech', value: r([24, 24, 24, 0]) },
  { name: 'Egg', value: r([50, 50, 50, 50], [60, 60, 40, 40], '%', true) },
  { name: 'Blob', value: blobRadius(7) },
];
const CORNERS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

const START = { ...r([16, 16, 16, 16]), linked: true, w: 260, hgt: 200, fill: '#6366f1', bg: 'light' as StageBg, out: 'css' as 'css' | 'tailwind' };

export default function BorderRadius() {
  const [s, set, reset] = useSaved('design-radius', START);
  const value = radiusCss(s);
  const code = s.out === 'css' ? `border-radius: ${value};` : value === '9999px' || value === '999px' ? 'rounded-full' : `rounded-[${twValue(value)}]`;
  const max = s.unit === '%' ? 100 : 200;
  const setCorner = (key: 'h' | 'v', i: number, val: number) => {
    const next = (s.linked ? [val, val, val, val] : s[key].map((x, j) => (j === i ? val : x))) as Four;
    set(key === 'h' && !s.elliptical ? { h: next, v: next } : { [key]: next });
  };
  const corner = (key: 'h' | 'v', i: number, label: string) => <Slider key={key + i} label={label} value={Math.min(s[key][i], max)} min={0} max={max} onChange={(v) => setCorner(key, i, v)} format={(v) => `${v}${s.unit}`} />;
  return (
    <CssTool
      label="Border radius"
      code={() => code}
      onReset={reset}
      actions={
        <button type="button" className="btn" onClick={() => set({ ...blobRadius(Math.floor(Math.random() * 1e9)), linked: false })}>
          Random blob
        </button>
      }
      panel={
        <>
          <Segmented label="Unit" name="br-unit" value={s.unit} options={[{ value: 'px', label: 'px' }, { value: '%', label: '%' }]} onChange={(unit: Radius['unit']) => set({ unit, h: s.h.map((x) => Math.min(x, unit === '%' ? 50 : x)) as Four, v: s.v.map((x) => Math.min(x, unit === '%' ? 50 : x)) as Four })} />
          <Check label="Same on every corner" checked={s.linked} onChange={(linked) => set(linked ? { linked, h: [s.h[0], s.h[0], s.h[0], s.h[0]], v: [s.v[0], s.v[0], s.v[0], s.v[0]] } : { linked })} />
          <Check label="Oval corners" checked={s.elliptical} onChange={(elliptical) => set({ elliptical, v: [...s.h] as Four })} />
          {s.linked ? (
            <>
              {corner('h', 0, s.elliptical ? 'Across' : 'Radius')}
              {s.elliptical && corner('v', 0, 'Down')}
            </>
          ) : (
            CORNERS.map((c, i) => (
              <div key={c} className="flex flex-col gap-2">
                {corner('h', i, s.elliptical ? `${c}, across` : c)}
                {s.elliptical && corner('v', i, `${c}, down`)}
              </div>
            ))
          )}
          <Presets items={PRESETS} onPick={(p) => set({ ...p, linked: p.h.every((x) => x === p.h[0]) && p.v.every((x) => x === p.v[0]) })} render={(p) => <span className="h-7 w-9 bg-accent-strong/70" style={{ borderRadius: radiusCss({ ...p, h: p.unit === 'px' ? (p.h.map((x) => x / 6) as Four) : p.h, v: p.unit === 'px' ? (p.v.map((x) => x / 6) as Four) : p.v }) }} />} />
        </>
      }
    >
      <Stage bg={s.bg} onBg={(bg) => set({ bg })} height={340}>
        <div style={{ width: s.w, height: s.hgt, background: s.fill, borderRadius: value }} className="max-w-full" data-preview />
      </Stage>
      <section className="card grid gap-3 p-3.5 sm:grid-cols-3">
        <Slider label="Width" value={s.w} min={60} max={480} onChange={(w) => set({ w })} format={(v) => `${v}px`} />
        <Slider label="Height" value={s.hgt} min={60} max={300} onChange={(hgt) => set({ hgt })} format={(v) => `${v}px`} />
        <ColorIn compact label="Fill" value={s.fill} onChange={(fill) => set({ fill })} />
      </section>
      <CodeBox code={code} tabs={TW_TABS} tab={s.out} onTab={(out) => set({ out })} />
    </CssTool>
  );
}
