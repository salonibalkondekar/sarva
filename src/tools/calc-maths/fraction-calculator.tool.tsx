import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, Inputs, Rows, Stats, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { add, decimal, div, mixed, mul, readFrac, show, sub, type Frac } from '../../lib/calc/fraction.ts';
import { lcm } from '../../lib/calc/numtheory.ts';

interface S {
  mode: 'calc' | 'convert';
  a: string;
  b: string;
  op: '+' | '−' | '×' | '÷';
  one: string;
}

export default function FractionCalculator() {
  const [s, set, reset] = useSaved<S>('fraction', { mode: 'calc', a: '1 1/2', b: '3/4', op: '+', one: '0.375' });
  let A: Frac | undefined, B: Frac | undefined, R: Frac | undefined, err: string | undefined;
  try {
    A = readFrac(s.a);
    B = readFrac(s.b);
    if (A && B) R = s.op === '+' ? add(A, B) : s.op === '−' ? sub(A, B) : s.op === '×' ? mul(A, B) : div(A, B);
  } catch (e) {
    err = (e as Error).message;
  }
  let one: Frac | undefined, oneErr: string | undefined;
  try {
    one = readFrac(s.one);
  } catch (e) {
    oneErr = (e as Error).message;
  }
  const bad = (t: string, v?: Frac) => (t.trim() && !v ? 'Try 3/4, 1 1/2, 0.25 or 0.(3)' : undefined);
  const steps: [string, string, string][] = [];
  if (A && B && R && (s.op === '+' || s.op === '−')) {
    const L = lcm(A.d, B.d);
    const an = A.n * (L / A.d);
    const bn = B.n * (L / B.d);
    steps.push(['Common bottom number', String(L), 'lcd']);
    steps.push(['Rewrite', `${an}/${L} ${s.op} ${bn}/${L}`, 'rewrite']);
    steps.push(['Combine', `${s.op === '+' ? an + bn : an - bn}/${L}`, 'combine']);
  } else if (A && B && R && s.op === '×') steps.push(['Multiply tops and bottoms', `(${A.n} × ${B.n}) / (${A.d} × ${B.d}) = ${A.n * B.n}/${A.d * B.d}`, 'mul']);
  else if (A && B && R && s.op === '÷') steps.push(['Flip the second and multiply', `${show(A)} × ${B.d}/${B.n}`, 'div']);
  if (R) steps.push(['Simplest form', show(R), 'simplest']);
  const res = s.mode === 'calc' ? R : one;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (res ? show(res) : '')}
      panel={<Segmented label="Do" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'calc', label: 'Two fractions' }, { value: 'convert', label: 'Convert one' }]} />}
    >
      {s.mode === 'calc' ? (
        <section className="card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1"><TextIn label="First" big value={s.a} onChange={(a) => set({ a })} error={bad(s.a, A)} /></div>
          <div className="w-full sm:mt-[27px] sm:w-44"><Segmented label="Operation" hideLabel name="op" value={s.op} onChange={(op) => set({ op })} options={[{ value: '+', label: '+' }, { value: '−', label: '−' }, { value: '×', label: '×' }, { value: '÷', label: '÷' }]} /></div>
          <div className="min-w-0 flex-1"><TextIn label="Second" big value={s.b} onChange={(b) => set({ b })} error={bad(s.b, B)} /></div>
        </section>
      ) : (
        <Inputs cols={1}>
          <TextIn label="Fraction or decimal" big value={s.one} onChange={(v) => set({ one: v })} error={oneErr ?? bad(s.one, one)} hint="0.(3) means 0.333… forever" />
        </Inputs>
      )}
      {err && <p role="alert" className="m-0 text-[14px] text-danger">{err}</p>}
      {res && (
        <>
          <Stats items={[{ label: 'Fraction', value: show(res), key: 'fraction' }, { label: 'Mixed number', value: mixed(res), key: 'mixed' }, { label: 'Decimal', value: decimal(res), key: 'decimal' }]} />
          {s.mode === 'calc' && steps.length > 0 && <Rows title="Step by step" rows={steps} />}
          {s.mode === 'convert' && <Rows rows={[['Percent', `${decimal({ n: res.n * 100n, d: res.d })}%`, 'percent']]} />}
        </>
      )}
    </CalcLayout>
  );
}
