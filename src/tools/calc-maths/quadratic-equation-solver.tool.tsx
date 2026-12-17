import { CalcLayout, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';
import { approx, show as showFrac } from '../../lib/calc/fraction.ts';

interface S {
  a: number;
  b: number;
  c: number;
}

const f = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : v;
  const fr = !Number.isInteger(r) ? approx(r, 200) : undefined;
  return fr ? showFrac(fr) : fmtNum(r, { sig: 10 });
};
const term = (k: number, x: string, first: boolean) => {
  if (k === 0) return '';
  const sign = k < 0 ? (first ? '−' : ' − ') : first ? '' : ' + ';
  const m = Math.abs(k);
  return `${sign}${m === 1 && x ? '' : fmtNum(m, { sig: 8 })}${x}`;
};

function Plot({ a, b, c, roots }: { a: number; b: number; c: number; roots: number[] }) {
  const vx = -b / (2 * a);
  const span = Math.max(2, ...roots.map((r) => Math.abs(r - vx) * 1.6), Math.sqrt(Math.abs(10 / a)));
  const x0 = vx - span;
  const x1 = vx + span;
  const ys: number[] = [];
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const x = x0 + ((x1 - x0) * i) / N;
    ys.push(a * x * x + b * x + c);
  }
  let y0 = Math.min(...ys, 0);
  let y1 = Math.max(...ys, 0);
  const pad = (y1 - y0) * 0.08 || 1;
  y0 -= pad;
  y1 += pad;
  const W = 760;
  const H = 280;
  const X = (x: number) => ((x - x0) / (x1 - x0)) * W;
  const Y = (y: number) => H - ((y - y0) / (y1 - y0)) * H;
  const d = ys.map((y, i) => `${i ? 'L' : 'M'}${X(x0 + ((x1 - x0) * i) / N).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  return (
    <section className="card p-3.5" data-plot>
      <h2 className="m-0 mb-2 text-[13px] font-semibold">Graph of y = {term(a, 'x²', true)}{term(b, 'x', false)}{term(c, '', false)}</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Parabola">
        {x0 < 0 && x1 > 0 && <line x1={X(0)} x2={X(0)} y1={0} y2={H} stroke="var(--border-strong)" />}
        <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} stroke="var(--border-strong)" />
        <path d={d} fill="none" stroke="#257de0" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {roots.map((r, i) => (
          <g key={i}>
            <circle cx={X(r)} cy={Y(0)} r={5} fill="#f47230" stroke="var(--surface)" strokeWidth={2} />
            <text x={X(r)} y={Y(0) + (a > 0 ? 18 : -10)} textAnchor="middle" fontSize={12} fill="var(--text)">{f(r)}</text>
          </g>
        ))}
        <circle cx={X(vx)} cy={Y(a * vx * vx + b * vx + c)} r={4} fill="var(--text)" stroke="var(--surface)" strokeWidth={2} />
      </svg>
    </section>
  );
}

export default function QuadraticEquationSolver() {
  const [s, set, reset] = useSaved<S>('quadratic', { a: 1, b: -3, c: -10 });
  const { a, b, c } = s;
  const good = [a, b, c].every(Number.isFinite) && a !== 0;
  const D = b * b - 4 * a * c;
  const sq = Math.sqrt(Math.abs(D));
  const real = D >= 0;
  const r1 = (-b + (real ? sq : 0)) / (2 * a);
  const r2 = (-b - (real ? sq : 0)) / (2 * a);
  const im = real ? 0 : sq / (2 * a);
  const roots = !good ? [] : D > 0 ? [Math.min(r1, r2), Math.max(r1, r2)] : D === 0 ? [r1] : [];
  const vx = -b / (2 * a);
  const vy = c - (b * b) / (4 * a);
  const eq = `${term(a, 'x²', true)}${term(b, 'x', false)}${term(c, '', false)} = 0`;
  const factored = D > 0 && approx(r1, 200) && approx(r2, 200) ? `${a === 1 ? '' : a === -1 ? '−' : fmtNum(a)}(x ${roots[0] < 0 ? '+' : '−'} ${f(Math.abs(roots[0]))})(x ${roots[1] < 0 ? '+' : '−'} ${f(Math.abs(roots[1]))})` : D === 0 && approx(r1, 200) ? `${a === 1 ? '' : fmtNum(a)}(x ${r1 < 0 ? '+' : '−'} ${f(Math.abs(r1))})²` : undefined;
  return (
    <CalcLayout onReset={reset} copy={() => (D > 0 ? `x = ${f(roots[0])} or x = ${f(roots[1])}` : D === 0 ? `x = ${f(r1)}` : `x = ${f(-b / (2 * a))} ± ${f(Math.abs(im))}i`)}>
      <p className="m-0 text-center font-serif text-[22px] text-ink" data-equation>{good ? eq : 'ax² + bx + c = 0'}</p>
      <Inputs>
        <NumInput label="a (x²)" big value={a} onChange={(v) => set({ a: v })} check={(v) => (v === 0 ? 'a can’t be 0 (that’s a straight line)' : undefined)} />
        <NumInput label="b (x)" big value={b} onChange={(v) => set({ b: v })} />
        <NumInput label="c" big value={c} onChange={(v) => set({ c: v })} />
      </Inputs>
      {good && (
        <>
          <Stats
            items={
              D > 0
                ? [{ label: 'Two answers', value: `x = ${f(roots[0])}, x = ${f(roots[1])}`, key: 'roots' }]
                : D === 0
                  ? [{ label: 'One answer (a double root)', value: `x = ${f(r1)}`, key: 'roots' }]
                  : [{ label: 'No real answers; two complex ones', value: `x = ${f(-b / (2 * a))} ± ${f(Math.abs(im))}i`, key: 'roots' }]
            }
          />
          <Rows
            rows={[
              ['Discriminant b² − 4ac', `${fmtNum(b * b)} ${4 * a * c >= 0 ? '−' : '+'} ${fmtNum(Math.abs(4 * a * c))} = ${fmtNum(D)} (${D > 0 ? 'positive: two answers' : D === 0 ? 'zero: one answer' : 'negative: no real answers'})`, 'disc'],
              ['Formula', `x = (−b ± √D) ÷ 2a = (${fmtNum(-b)} ± √${fmtNum(D)}) ÷ ${fmtNum(2 * a)}`, 'formula'],
              ...(factored ? ([['Factored', factored, 'factored']] as [string, string, string][]) : []),
              ['Turning point (vertex)', `(${f(vx)}, ${f(vy)}), a ${a > 0 ? 'minimum' : 'maximum'}`, 'vertex'],
              ['Crosses the y-axis at', f(c), 'yint'],
            ]}
          />
          <Plot a={a} b={b} c={c} roots={roots} />
        </>
      )}
    </CalcLayout>
  );
}
