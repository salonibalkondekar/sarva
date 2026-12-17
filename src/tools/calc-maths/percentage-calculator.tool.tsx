import { useId, type ReactNode } from 'react';
import { CalcLayout, CopyBtn, useSaved } from '../../ui/calc/kit.tsx';
import { readNumber } from '../../lib/calc/expr.ts';
import { fmtNum, plainNum } from '../../lib/calc/format.ts';

interface S {
  a: [string, string];
  b: [string, string];
  c: [string, string];
  d: [string, string];
  up: boolean;
}

function Box({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} className="field mx-1 inline-block h-9 w-28 text-center tabular-nums" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </>
  );
}

function Card({ id, children, answer, copy }: { id: string; children: ReactNode; answer: string | null; copy?: string }) {
  return (
    <section className="card flex flex-col gap-3 p-4" data-card={id}>
      <p className="m-0 flex flex-wrap items-center gap-y-2 text-[15px] text-ink">{children}</p>
      <div className="flex items-center gap-2 border-t border-line pt-3">
        <span className="h-display text-[24px] font-semibold tabular-nums" data-value>{answer ?? '—'}</span>
        {answer && copy && <span className="ml-auto"><CopyBtn small text={() => copy} /></span>}
      </div>
    </section>
  );
}

const f = (v: number) => fmtNum(v, { sig: 10 });

export default function PercentageCalculator() {
  const [s, set, reset] = useSaved<S>('percent', { a: ['15', '240'], b: ['36', '240'], c: ['36', '15'], d: ['240', '15'], up: true });
  const n = (t: string) => readNumber(t);
  const [a1, a2] = s.a.map(n);
  const [b1, b2] = s.b.map(n);
  const [c1, c2] = s.c.map(n);
  const [d1, d2] = s.d.map(n);
  const ra = a1 !== undefined && a2 !== undefined ? (a1 / 100) * a2 : null;
  const rb = b1 !== undefined && b2 ? (b1 / b2) * 100 : null;
  const rc = c1 !== undefined && c2 ? (c1 * 100) / c2 : null;
  const rd = d1 !== undefined && d2 !== undefined ? d1 * (1 + ((s.up ? 1 : -1) * d2) / 100) : null;
  return (
    <CalcLayout onReset={reset}>
      <div className="grid gap-3 md:grid-cols-2">
        <Card id="of" answer={ra === null ? null : f(ra)} copy={ra === null ? undefined : plainNum(ra)}>
          What is <Box label="Percent" value={s.a[0]} onChange={(v) => set({ a: [v, s.a[1]] })} /> % of <Box label="Of" value={s.a[1]} onChange={(v) => set({ a: [s.a[0], v] })} /> ?
        </Card>
        <Card id="what-pct" answer={rb === null ? null : `${f(rb)}%`} copy={rb === null ? undefined : `${plainNum(rb)}%`}>
          <Box label="Part" value={s.b[0]} onChange={(v) => set({ b: [v, s.b[1]] })} /> is what % of <Box label="Whole" value={s.b[1]} onChange={(v) => set({ b: [s.b[0], v] })} /> ?
        </Card>
        <Card id="whole" answer={rc === null ? null : f(rc)} copy={rc === null ? undefined : plainNum(rc)}>
          <Box label="Part is" value={s.c[0]} onChange={(v) => set({ c: [v, s.c[1]] })} /> is <Box label="Percent of whole" value={s.c[1]} onChange={(v) => set({ c: [s.c[0], v] })} /> % of what?
        </Card>
        <Card id="change" answer={rd === null ? null : f(rd)} copy={rd === null ? undefined : plainNum(rd)}>
          <span className="seg mr-1 inline-grid grid-cols-2" role="radiogroup" aria-label="Increase or decrease">
            {(['Increase', 'Decrease'] as const).map((w) => (
              <label key={w} className="px-2">
                <input type="radio" className="sr-only" name="up" checked={(w === 'Increase') === s.up} onChange={() => set({ up: w === 'Increase' })} />
                {w}
              </label>
            ))}
          </span>
          <Box label="Number" value={s.d[0]} onChange={(v) => set({ d: [v, s.d[1]] })} /> by <Box label="By percent" value={s.d[1]} onChange={(v) => set({ d: [s.d[0], v] })} /> %
        </Card>
      </div>
    </CalcLayout>
  );
}
