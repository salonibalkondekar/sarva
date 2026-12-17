import { useId } from 'react';
import { Answer, CalcLayout, useSaved } from '../../ui/calc/kit.tsx';
import { readNumber } from '../../lib/calc/expr.ts';
import { fmtNum, plainNum } from '../../lib/calc/format.ts';

type K = 'a' | 'b' | 'c' | 'd';
interface S {
  v: Record<K, string>;
}

function Cell({ k, value, onChange, solved }: { k: K; value: string; onChange: (v: string) => void; solved?: string }) {
  const id = useId();
  return (
    <span className="flex flex-col items-center gap-1">
      <label htmlFor={id} className="text-[12px] font-semibold text-muted">{k}</label>
      <input id={id} className={`field h-12 w-32 text-center text-[20px] font-semibold tabular-nums ${solved ? 'border-accent-strong bg-accent-soft' : ''}`} inputMode="decimal" value={solved ?? value} placeholder="?" onChange={(e) => onChange(e.target.value)} data-cell={k} />
    </span>
  );
}

const f = (v: number) => fmtNum(v, { sig: 10 });

export default function ProportionCalculator() {
  const [s, set, reset] = useSaved<S>('proportion', { v: { a: '3', b: '4', c: '15', d: '' } });
  const n = Object.fromEntries((Object.keys(s.v) as K[]).map((k) => [k, readNumber(s.v[k])])) as Record<K, number | undefined>;
  const blank = (Object.keys(s.v) as K[]).filter((k) => !s.v[k].trim());
  let answer: number | undefined;
  let how = '';
  let error: string | undefined;
  if (blank.length !== 1) error = 'Fill in three boxes and leave one empty.';
  else {
    const x = blank[0];
    const { a, b, c, d } = n;
    if ([a, b, c, d].filter((v, i) => (['a', 'b', 'c', 'd'] as K[])[i] !== x).some((v) => v === undefined)) error = 'Some boxes aren’t numbers.';
    else if (x === 'a') { answer = (b! * c!) / d!; how = `a = b × c ÷ d = ${f(b!)} × ${f(c!)} ÷ ${f(d!)}`; if (!d) error = 'd can’t be 0.'; }
    else if (x === 'b') { answer = (a! * d!) / c!; how = `b = a × d ÷ c = ${f(a!)} × ${f(d!)} ÷ ${f(c!)}`; if (!c) error = 'c can’t be 0.'; }
    else if (x === 'c') { answer = (a! * d!) / b!; how = `c = a × d ÷ b = ${f(a!)} × ${f(d!)} ÷ ${f(b!)}`; if (!b) error = 'b can’t be 0.'; }
    else { answer = (b! * c!) / a!; how = `d = b × c ÷ a = ${f(b!)} × ${f(c!)} ÷ ${f(a!)}`; if (!a) error = 'a can’t be 0.'; }
  }
  const solved = !error && answer !== undefined ? f(answer) : undefined;
  const cell = (k: K) => <Cell k={k} value={s.v[k]} solved={blank[0] === k ? solved : undefined} onChange={(v) => set({ v: { ...s.v, [k]: v } })} />;
  return (
    <CalcLayout onReset={reset} copy={() => (answer !== undefined ? plainNum(answer) : '')} actions={<button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => set({ v: { a: '', b: '', c: '', d: '' } })}>Clear boxes</button>}>
      <section className="card flex flex-wrap items-center justify-center gap-6 p-6">
        <span className="flex flex-col items-center gap-2">{cell('a')}<span aria-hidden="true" style={{ display: 'block', width: 144, height: 2, background: 'var(--text)' }} />{cell('b')}</span>
        <span className="text-[32px] font-semibold text-muted">=</span>
        <span className="flex flex-col items-center gap-2">{cell('c')}<span aria-hidden="true" style={{ display: 'block', width: 144, height: 2, background: 'var(--text)' }} />{cell('d')}</span>
      </section>
      {error ? <p className="m-0 text-[14px] text-ink2" data-problem>{error}</p> : <Answer label={`${blank[0]} is`} value={solved} sub={how} copy={plainNum(answer!)} />}
    </CalcLayout>
  );
}
