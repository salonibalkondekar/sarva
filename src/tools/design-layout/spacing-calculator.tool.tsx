import { NumInput, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { spaceCode, spaceScale, type SpaceMethod, type SpaceNames, type TokenFormat } from '../../lib/design/layout.ts';
import { CodeBox, CssTool } from '../design-css/common.tsx';

const FORMATS: { value: TokenFormat; label: string }[] = [
  { value: 'css', label: 'CSS' },
  { value: 'tailwind4', label: 'Tailwind 4' },
  { value: 'tailwind3', label: 'Tailwind 3' },
  { value: 'scss', label: 'SCSS' },
  { value: 'json', label: 'JSON' },
];
const START = { base: 8, steps: 10, method: 'linear' as SpaceMethod, ratio: 1.5, names: 'numbers' as SpaceNames, unit: 'rem' as 'px' | 'rem', root: 16, fluid: false, minBase: 6, minVw: 375, maxVw: 1280, out: 'css' as TokenFormat };

export default function SpacingCalculator() {
  const [s, set, reset] = useSaved('design-spacing', START);
  const ok = s.base > 0 && s.root > 0 && (s.method !== 'ratio' || s.ratio > 1) && (!s.fluid || (s.minBase > 0 && s.maxVw > s.minVw));
  const steps = ok ? spaceScale({ ...s, fluid: s.fluid ? { minBase: s.minBase, minVw: s.minVw, maxVw: s.maxVw } : undefined }) : [];
  const code = ok ? spaceCode(steps, s.out) : '';
  const max = Math.max(1, ...steps.map((x) => x.px));
  return (
    <CssTool
      label="Spacing"
      code={() => code}
      copyLabel="Copy code"
      onReset={reset}
      panel={
        <>
          <NumInput label={s.fluid ? 'Base step, big screens' : 'Base step'} value={s.base} onChange={(base) => set({ base })} unit="px" min={0.5} />
          <Segmented label="Steps grow by" name="sp-method" value={s.method} options={[{ value: 'linear', label: 'Adding' }, { value: 'ratio', label: 'Ratio' }, { value: 'fibonacci', label: 'Fibonacci' }]} onChange={(method: SpaceMethod) => set({ method })} />
          {s.method === 'ratio' && <Slider label="Ratio" value={s.ratio} min={1.1} max={2} step={0.05} onChange={(ratio) => set({ ratio })} format={(v) => v.toFixed(2)} />}
          <Slider label="Steps" value={s.steps} min={3} max={12} onChange={(steps) => set({ steps })} />
          <Segmented label="Names" name="sp-names" value={s.names} options={[{ value: 'numbers', label: '1, 2, 3' }, { value: 'sizes', label: 'xs, s, m' }]} onChange={(names: SpaceNames) => set({ names })} />
          <Segmented label="Write sizes in" name="sp-unit" value={s.unit} options={[{ value: 'rem', label: 'rem' }, { value: 'px', label: 'px' }]} onChange={(unit) => set({ unit })} />
          {s.unit === 'rem' && <NumInput label="1rem is" value={s.root} onChange={(root) => set({ root })} unit="px" min={1} />}
          <Check label="Grow with the screen" checked={s.fluid} onChange={(fluid) => set({ fluid })} />
          {s.fluid && (
            <>
              <NumInput label="Base step, small screens" value={s.minBase} onChange={(minBase) => set({ minBase })} unit="px" min={0.5} />
              <NumInput label="Small screen width" value={s.minVw} onChange={(minVw) => set({ minVw })} unit="px" min={0} />
              <NumInput label="Big screen width" value={s.maxVw} onChange={(maxVw) => set({ maxVw })} unit="px" min={1} check={(v) => (v <= s.minVw ? 'Must be wider than the small screen' : undefined)} />
            </>
          )}
        </>
      }
    >
      <section className="card overflow-hidden" data-steps>
        {steps.map((st) => (
          <div key={st.name} className="grid grid-cols-[64px_120px_1fr] items-center gap-3 border-b border-line px-3.5 py-2 text-[13px] last:border-0" data-step={st.name}>
            <span className="font-mono font-medium text-ink">{st.name}</span>
            <span className="text-ink2 tabular-nums" data-px>
              {s.fluid ? `${st.minPx}–${st.px}px` : `${st.px}px`}
            </span>
            <span className="h-4 rounded-sm bg-accent-strong/70" style={{ width: `${Math.max(0.5, (st.px / max) * 100)}%` }} />
          </div>
        ))}
        {!ok && <p className="m-0 p-3.5 text-[13px] text-muted">Fill in the sizes to see the scale.</p>}
      </section>
      <CodeBox code={code} tabs={FORMATS} tab={s.out} onTab={(out) => set({ out })} />
    </CssTool>
  );
}
