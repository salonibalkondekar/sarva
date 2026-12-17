import { NumInput, useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { clampAt, clampParts, twValue, type Fluid } from '../../lib/design/css.ts';
import { rd } from '../../lib/design/color.ts';
import { CodeBox, CssTool, TW_TABS } from './common.tsx';

type Prop = 'font-size' | 'padding' | 'gap' | 'margin' | 'width';
const TW: Record<Prop, string> = { 'font-size': 'text', padding: 'p', gap: 'gap', margin: 'm', width: 'w' };
const WIDTHS = [320, 375, 768, 1024, 1280, 1440, 1920];
const START = { minSize: 16, maxSize: 24, minVw: 375, maxVw: 1280, root: 16, unit: 'rem' as Fluid['unit'], prop: 'font-size' as Prop, at: 800, out: 'css' as 'css' | 'tailwind' };

/** Size against screen width: flat, a ramp, then flat. */
function Graph({ f, at }: { f: Fluid; at: number }) {
  const W = 560, H = 150, P = 28;
  const x0 = 0, x1 = Math.max(1920, f.maxVw * 1.15);
  const lo = Math.min(f.minSize, f.maxSize), hi = Math.max(f.minSize, f.maxSize);
  const y0 = Math.max(0, lo - (hi - lo) * 0.4 - 1), y1 = hi + (hi - lo) * 0.25 + 1;
  const X = (v: number) => P + ((v - x0) / (x1 - x0)) * (W - P * 1.5);
  const Y = (v: number) => H - P + -((v - y0) / (y1 - y0)) * (H - P * 1.6);
  const pts = [x0, f.minVw, f.maxVw, x1].map((v) => `${rd(X(v), 1)},${rd(Y(clampAt(f, v)), 1)}`).join(' ');
  const now = clampAt(f, at);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[560px]" role="img" aria-label={`Size grows from ${f.minSize}px at ${f.minVw}px wide to ${f.maxSize}px at ${f.maxVw}px wide`} data-graph>
      <line x1={P} x2={W - P / 2} y1={H - P} y2={H - P} stroke="var(--border-strong)" />
      {[f.minVw, f.maxVw].map((v) => (
        <g key={v}>
          <line x1={X(v)} x2={X(v)} y1={14} y2={H - P} stroke="var(--border)" strokeDasharray="3 3" />
          <text x={X(v)} y={H - P + 16} fontSize="11" textAnchor="middle" fill="var(--muted)">{v}px</text>
        </g>
      ))}
      <polyline points={pts} fill="none" stroke="var(--accent-strong)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={X(Math.min(at, x1))} cy={Y(now)} r="5" fill="var(--accent-strong)" stroke="var(--surface)" strokeWidth="2" />
      <text x={P} y={12} fontSize="11" fill="var(--muted)">{lo}px – {hi}px</text>
    </svg>
  );
}

export default function ClampGenerator() {
  const [s, set, reset] = useSaved('design-clamp', START);
  const ok = [s.minSize, s.maxSize, s.minVw, s.maxVw, s.root].every(Number.isFinite) && s.maxVw > s.minVw && s.root > 0;
  const f: Fluid = s;
  const parts = ok ? clampParts(f) : null;
  const code = !parts ? '' : s.out === 'css' ? `${s.prop}: ${parts.css};` : `${TW[s.prop]}-[${twValue(parts.css)}]`;
  const now = ok ? clampAt(f, s.at) : 0;
  return (
    <CssTool
      label="Fluid size"
      code={() => code}
      onReset={reset}
      panel={
        <>
          <Segmented label="Use it for" name="cl-prop" columns={3} value={s.prop} options={[{ value: 'font-size', label: 'Text' }, { value: 'padding', label: 'Padding' }, { value: 'gap', label: 'Gap' }, { value: 'margin', label: 'Margin' }, { value: 'width', label: 'Width' }]} onChange={(prop: Prop) => set({ prop })} />
          <Segmented label="Write sizes in" name="cl-unit" value={s.unit} options={[{ value: 'rem', label: 'rem' }, { value: 'px', label: 'px' }]} onChange={(unit: Fluid['unit']) => set({ unit })} />
          {s.unit === 'rem' && <NumInput label="1rem is" value={s.root} onChange={(root) => set({ root })} unit="px" min={1} />}
        </>
      }
    >
      <section className="card grid gap-3 p-3.5 sm:grid-cols-2" data-inputs>
        <NumInput label="Smallest size" value={s.minSize} onChange={(minSize) => set({ minSize })} unit="px" min={0} />
        <NumInput label="Largest size" value={s.maxSize} onChange={(maxSize) => set({ maxSize })} unit="px" min={0} />
        <NumInput label="Starts growing at" value={s.minVw} onChange={(minVw) => set({ minVw })} unit="px wide" min={0} />
        <NumInput label="Stops growing at" value={s.maxVw} onChange={(maxVw) => set({ maxVw })} unit="px wide" min={1} check={(v) => (Number.isFinite(s.minVw) && v <= s.minVw ? 'Must be wider than where it starts' : undefined)} />
      </section>
      <CodeBox code={code || 'Fill in the sizes above.'} tabs={TW_TABS} tab={s.out} onTab={(out) => set({ out })} />
      {parts && (
        <>
          <section className="card flex flex-col gap-3 p-3.5" data-try>
            <Slider label="Screen width" value={s.at} min={280} max={Math.max(1920, Math.round(s.maxVw * 1.15))} step={1} onChange={(at) => set({ at })} format={(v) => `${v}px → ${rd(now, 2)}px`} />
            <div className="flex min-h-[90px] items-center overflow-hidden rounded-lg bg-surface2 px-3">
              {s.prop === 'font-size' ? (
                <p className="m-0 leading-tight font-semibold whitespace-nowrap" style={{ fontSize: now }} data-sample>
                  Grows with the screen
                </p>
              ) : (
                <div className="h-6 rounded bg-accent-strong/70" style={{ width: now }} data-sample />
              )}
            </div>
            <Graph f={f} at={s.at} />
          </section>
          <section className="card overflow-hidden" data-table>
            <table className="w-full border-collapse text-[13px] tabular-nums">
              <thead>
                <tr className="border-b border-line text-left text-ink2">
                  <th className="px-3.5 py-2 font-medium">Screen width</th>
                  <th className="px-3.5 py-2 font-medium">Size</th>
                  {s.unit === 'rem' && <th className="px-3.5 py-2 font-medium">In rem</th>}
                </tr>
              </thead>
              <tbody>
                {WIDTHS.map((w) => (
                  <tr key={w} className="border-b border-line last:border-0">
                    <td className="px-3.5 py-1.5">{w}px</td>
                    <td className="px-3.5 py-1.5">{rd(clampAt(f, w), 2)}px</td>
                    {s.unit === 'rem' && <td className="px-3.5 py-1.5">{rd(clampAt(f, w) / s.root, 4)}rem</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </CssTool>
  );
}
