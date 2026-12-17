import { useMemo, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CopyBtn, Inputs, NumInput, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { gamma } from '../../lib/calc/expr.ts';
import { fmtNum, sup } from '../../lib/calc/format.ts';
import { bigSci, doubleFactorial, factorial, factorialZeros } from '../../lib/calc/numtheory.ts';

interface S {
  n: number;
  kind: 'single' | 'double';
}

const MAX = 50000;

export default function FactorialCalculator() {
  const [s, set, reset] = useSaved<S>('factorial', { n: 25, kind: 'single' });
  const [all, setAll] = useState(false);
  const whole = Number.isInteger(s.n) && s.n >= 0;
  const result = useMemo(() => (whole && s.n <= MAX ? (s.kind === 'single' ? factorial(s.n) : doubleFactorial(s.n)) : null), [s.n, s.kind, whole]);
  const digits = useMemo(() => result?.toString() ?? '', [result]);
  const sci = result !== null ? bigSci(result) : null;
  const shown = all || digits.length <= 2000 ? digits : `${digits.slice(0, 2000)}…`;
  const nonInt = Number.isFinite(s.n) && !whole && s.n > -1 && s.kind === 'single' ? gamma(s.n + 1) : NaN;
  const sym = s.kind === 'single' ? '!' : '!!';
  return (
    <CalcLayout onReset={reset} copy={() => digits || (Number.isFinite(nonInt) ? String(nonInt) : '')} panel={<Segmented label="Kind" name="kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'single', label: 'n!' }, { value: 'double', label: 'n!!' }]} />}>
      <Inputs cols={1}>
        <NumInput label="n" big value={s.n} onChange={(n) => set({ n })} min={0} max={MAX} hint={s.kind === 'single' ? 'Up to 50,000. Fractions use the gamma function.' : 'n × (n−2) × (n−4) × …'} />
      </Inputs>
      {result !== null && sci && (
        <>
          <Stats
            items={[
              { label: `${s.n}${sym}`, value: digits.length <= 15 ? Number(result).toLocaleString() : `${sci.mant} × 10${sup(String(sci.exp))}`, key: 'value' },
              { label: 'Digits', value: digits.length.toLocaleString(), key: 'digits' },
              ...(s.kind === 'single' ? [{ label: 'Zeros at the end', value: factorialZeros(s.n).toLocaleString(), key: 'zeros' }] : []),
            ]}
          />
          <section className="card flex flex-col gap-2 p-4" data-exact>
            <div className="flex items-center gap-2">
              <h2 className="m-0 mr-auto text-[13px] font-semibold">Every digit</h2>
              {digits.length > 2000 && <button type="button" className="border-0 bg-transparent p-0 text-[12px] font-medium text-accent-strong" onClick={() => setAll((v) => !v)}>{all ? 'Show less' : `Show all ${digits.length.toLocaleString()}`}</button>}
              <CopyBtn small text={() => digits} />
            </div>
            <p className="m-0 max-h-[320px] overflow-auto break-all font-mono text-[13px] leading-relaxed text-ink2">{shown}</p>
          </section>
        </>
      )}
      {result === null && Number.isFinite(nonInt) && <Stats items={[{ label: `${fmtNum(s.n)}! = Γ(${fmtNum(s.n + 1)})`, value: fmtNum(nonInt, { sig: 12 }), key: 'value' }]} />}
    </CalcLayout>
  );
}
