import { NumInput, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { rd } from '../../lib/design/color.ts';
import { clampAt, clampParts, cssRule, twValue, type Fluid } from '../../lib/design/css.ts';
import { CodeBox, CssTool } from '../design-css/common.tsx';

type Out = 'clamp' | 'media' | 'tailwind';
interface Point {
  w: number;
  px: number;
}
const START = { sel: 'body', points: [{ w: 375, px: 16 }, { w: 768, px: 17 }, { w: 1280, px: 18 }, { w: 1920, px: 20 }] as Point[], root: 16, unit: 'rem' as 'rem' | 'px', measure: 680, out: 'clamp' as Out };

/** Rough characters per line: an average letter is about half the font size wide. */
const perLine = (width: number, px: number) => Math.round(width / (px * 0.5));

function Chart({ pts, f }: { pts: Point[]; f: Fluid | null }) {
  const W = 560, H = 160, P = 30;
  const xs = pts.map((p) => p.w), ys = pts.map((p) => p.px);
  const x1 = Math.max(...xs) * 1.08, y0 = Math.min(...ys) * 0.85, y1 = Math.max(...ys) * 1.08;
  const X = (v: number) => P + (v / x1) * (W - P * 1.5);
  const Y = (v: number) => H - P - ((v - y0) / (y1 - y0 || 1)) * (H - P * 1.6);
  const line = f ? [0, f.minVw, f.maxVw, x1].map((v) => `${rd(X(v), 1)},${rd(Y(clampAt(f, v)), 1)}`).join(' ') : '';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[560px]" role="img" aria-label="Your sizes and the smooth line through them" data-chart>
      <line x1={P} x2={W - P / 2} y1={H - P} y2={H - P} stroke="var(--border-strong)" />
      {line && <polyline points={line} fill="none" stroke="var(--accent-strong)" strokeWidth="2" strokeLinejoin="round" />}
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={X(p.w)} cy={Y(p.px)} r="5" fill="var(--surface)" stroke="var(--accent-strong)" strokeWidth="2" />
          <text x={X(p.w)} y={H - P + 16} fontSize="11" textAnchor="middle" fill="var(--muted)">{p.w}</text>
          <text x={X(p.w)} y={Y(p.px) - 10} fontSize="11" textAnchor="middle" fill="var(--muted)">{p.px}px</text>
        </g>
      ))}
    </svg>
  );
}

export default function ResponsiveFont() {
  const [s, set, reset] = useSaved('design-resp-font', START);
  const pts = [...s.points].filter((p) => Number.isFinite(p.w) && Number.isFinite(p.px) && p.px > 0 && p.w >= 0).sort((a, b) => a.w - b.w);
  const dupes = new Set(pts.map((p) => p.w)).size !== pts.length;
  const ok = pts.length >= 2 && !dupes && s.root > 0;
  const first = pts[0], last = pts[pts.length - 1];
  const f: Fluid | null = ok ? { minSize: first.px, maxSize: last.px, minVw: first.w, maxVw: last.w, root: s.root, unit: s.unit } : null;
  const clamp = f ? clampParts(f).css : '';
  const u = (px: number) => (s.unit === 'rem' ? `${rd(px / s.root, 4)}rem` : `${rd(px, 2)}px`);
  const sel = s.sel.trim() || 'body';
  const code = !f
    ? ''
    : s.out === 'clamp'
      ? cssRule(sel, [`font-size: ${clamp};`])
      : s.out === 'media'
        ? [cssRule(sel, [`font-size: ${u(first.px)};`]), ...pts.slice(1).map((p) => `@media (min-width: ${p.w}px) {\n  ${sel} {\n    font-size: ${u(p.px)};\n  }\n}`)].join('\n\n')
        : `text-[${twValue(clamp)}]`;
  const worst = f ? Math.max(...pts.map((p) => Math.abs(clampAt(f, p.w) - p.px))) : 0;
  const lo = ok ? Math.min(...pts.map((p) => p.px)) : 0;
  const hi = ok ? Math.max(...pts.map((p) => p.px)) : 0;
  const zoomOk = hi <= lo * 2.5;
  const edit = (i: number, p: Partial<Point>) => set({ points: s.points.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  return (
    <CssTool
      label="Responsive font"
      code={() => code}
      onReset={reset}
      panel={
        <>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Use it on
            <input className="field font-mono text-[13px]" value={s.sel} onChange={(e) => set({ sel: e.target.value })} spellCheck={false} />
          </label>
          <Segmented label="Write sizes in" name="rf-unit" value={s.unit} options={[{ value: 'rem', label: 'rem' }, { value: 'px', label: 'px' }]} onChange={(unit) => set({ unit })} />
          {s.unit === 'rem' && <NumInput label="1rem is" value={s.root} onChange={(root) => set({ root })} unit="px" min={1} />}
          <NumInput label="Text column width" value={s.measure} onChange={(measure) => set({ measure })} unit="px" min={100} />
        </>
      }
    >
      <section className="card flex flex-col gap-2 p-3.5" data-points>
        <div className="grid grid-cols-[1fr_1fr_36px] gap-2 text-[13px] font-medium text-ink2">
          <span>Screen width</span>
          <span>Font size</span>
          <span />
        </div>
        {s.points.map((p, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_36px] items-start gap-2" data-point={i}>
            <NumInput label={<span className="sr-only">Screen width {i + 1}</span>} value={p.w} onChange={(w) => edit(i, { w })} unit="px" min={0} />
            <NumInput label={<span className="sr-only">Font size {i + 1}</span>} value={p.px} onChange={(px) => edit(i, { px })} unit="px" min={1} />
            <button type="button" className="icon-btn h-9 w-9" aria-label={`Remove row ${i + 1}`} disabled={s.points.length <= 2} onClick={() => set({ points: s.points.filter((_, j) => j !== i) })}>
              ×
            </button>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <button type="button" className="btn btn-ghost" disabled={s.points.length >= 8} onClick={() => {
            const l = pts[pts.length - 1] ?? { w: 1280, px: 18 };
            set({ points: [...s.points, { w: l.w + 400, px: l.px + 2 }] });
          }}>
            Add a screen width
          </button>
          {dupes && <span className="text-[13px] text-danger" role="alert">Two rows have the same width.</span>}
        </div>
      </section>
      <CodeBox code={code || 'Fill in at least two screen widths.'} tabs={[{ value: 'clamp' as Out, label: 'Smooth' }, { value: 'media' as Out, label: 'Steps' }, { value: 'tailwind' as Out, label: 'Tailwind' }]} tab={s.out} onTab={(out) => set({ out })} />
      {f && (
        <>
          <section className="card flex flex-col gap-3 p-3.5" data-checks>
            <div className="flex flex-wrap gap-2 text-[13px]">
              <span className={`rounded-full px-2.5 py-1 ${zoomOk ? 'bg-accent-soft text-accent-strong' : 'bg-danger-soft text-danger'}`} data-zoom={zoomOk ? 'ok' : 'bad'}>
                {zoomOk ? '✓ Still zooms to 200%' : `✕ Largest is over 2.5× the smallest, so zooming may not reach 200%`}
              </span>
              <span className={`rounded-full px-2.5 py-1 ${worst < 0.05 ? 'bg-accent-soft text-accent-strong' : 'bg-warn-soft text-warn'}`} data-fit>
                {worst < 0.05 ? '✓ The smooth line hits every size' : `Smooth line is off by up to ${rd(worst, 2)}px between the ends`}
              </span>
            </div>
            <Chart pts={pts} f={f} />
          </section>
          <section className="card overflow-hidden" data-table>
            <table className="w-full border-collapse text-[13px] tabular-nums">
              <thead>
                <tr className="border-b border-line text-left text-ink2">
                  <th className="px-3.5 py-2 font-medium">Screen width</th>
                  <th className="px-3.5 py-2 font-medium">You asked</th>
                  <th className="px-3.5 py-2 font-medium">Smooth gives</th>
                  <th className="px-3.5 py-2 font-medium">Letters per line</th>
                </tr>
              </thead>
              <tbody>
                {pts.map((p) => {
                  const cpl = perLine(Math.min(s.measure, p.w - 32), p.px);
                  return (
                    <tr key={p.w} className="border-b border-line last:border-0">
                      <td className="px-3.5 py-1.5">{p.w}px</td>
                      <td className="px-3.5 py-1.5">{p.px}px</td>
                      <td className="px-3.5 py-1.5">{rd(clampAt(f, p.w), 2)}px</td>
                      <td className={`px-3.5 py-1.5 ${cpl < 45 || cpl > 80 ? 'text-warn' : ''}`} data-cpl>
                        about {cpl}
                        {cpl > 80 ? ' · long' : cpl < 45 ? ' · short' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </>
      )}
    </CssTool>
  );
}
