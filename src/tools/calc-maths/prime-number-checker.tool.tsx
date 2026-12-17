import Segmented from '../../ui/Segmented.tsx';
import { Answer, CalcLayout, Inputs, Rows, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { divisorCount, divisors, factorize, groupBig, isPrime, nextPrime, prevPrime, PROVEN_LIMIT, readBig } from '../../lib/calc/numtheory.ts';
import { sup } from '../../lib/calc/format.ts';

interface S {
  mode: 'check' | 'list';
  n: string;
  from: string;
  to: string;
}

export const powers = (f: [bigint, number][]) => f.map(([p, e]) => `${groupBig(p)}${e > 1 ? sup(String(e)) : ''}`).join(' × ');

export default function PrimeNumberChecker() {
  const [s, set, reset] = useSaved<S>('prime', { mode: 'check', n: '2027', from: '1', to: '100' });
  const n = readBig(s.n);
  const err = s.n.trim() && n === undefined ? 'Type a whole number' : n !== undefined && n < 0n ? 'Use 0 or more' : undefined;
  let verdict: { prime: boolean; text: string; sub?: string } | undefined;
  let rows: [string, string, string][] = [];
  if (s.mode === 'check' && n !== undefined && !err) {
    const prime = isPrime(n);
    const f = prime || n < 2n ? null : factorize(n);
    const smallest = f?.[0]?.[0];
    verdict = n < 2n
      ? { prime: false, text: `${n} is not prime`, sub: 'Primes start at 2.' }
      : prime
        ? { prime: true, text: `${groupBig(n)} is prime`, sub: n >= PROVEN_LIMIT ? 'Passed 12 strong tests: the chance this is wrong is far below one in a trillion.' : undefined }
        : { prime: false, text: `${groupBig(n)} is not prime`, sub: smallest ? `It divides by ${groupBig(smallest)}.` : 'It has factors, but they are too big to find quickly.' };
    if (f) {
      const d = divisors(f, 400);
      rows.push(['Prime factors', powers(f), 'factors']);
      rows.push(['Number of divisors', divisorCount(f).toLocaleString(), 'count']);
      if (d) rows.push(['Divisors', d.map(groupBig).join(', '), 'divisors']);
    } else if (!prime && n >= 2n) rows.push(['Prime factors', 'Too slow to find in the browser', 'factors']);
    if (n < 10n ** 30n) {
      const p = prevPrime(n);
      rows.push(['Previous prime', p ? groupBig(p) : 'None', 'prev']);
      rows.push(['Next prime', groupBig(nextPrime(n)), 'next']);
    }
  }
  let list: bigint[] = [];
  let listErr: string | undefined;
  if (s.mode === 'list') {
    const a = readBig(s.from);
    const b = readBig(s.to);
    if (a === undefined || b === undefined) listErr = 'Type two whole numbers.';
    else if (b < a) listErr = 'The end must be after the start.';
    else if (b - a > 100000n) listErr = 'Up to 100,000 numbers at a time.';
    else for (let x = a < 2n ? 2n : a; x <= b; x++) if (isPrime(x)) list.push(x);
  }
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (s.mode === 'list' ? list.join(', ') : verdict ? `${verdict.text}${rows[0] ? `\n${rows[0][1]}` : ''}` : '')}
      panel={<Segmented label="Do" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'check', label: 'Check a number' }, { value: 'list', label: 'List primes' }]} />}
    >
      {s.mode === 'check' ? (
        <>
          <Inputs cols={1}>
            <TextIn label="Number" big value={s.n} onChange={(v) => set({ n: v })} error={err} hint="Any size: try 2^127 − 1 = 170141183460469231731687303715884105727" placeholder="2027" />
          </Inputs>
          {verdict && <Answer label="Answer" value={verdict.text} sub={verdict.sub} tone={verdict.prime ? 'good' : undefined} />}
          {rows.length > 0 && <Rows rows={rows} />}
        </>
      ) : (
        <>
          <Inputs cols={2}>
            <TextIn label="From" value={s.from} onChange={(v) => set({ from: v })} />
            <TextIn label="To" value={s.to} onChange={(v) => set({ to: v })} />
          </Inputs>
          {listErr ? <p role="alert" className="m-0 text-[14px] text-danger">{listErr}</p> : (
            <section className="card p-4" data-list>
              <h2 className="m-0 mb-2 text-[13px] font-semibold">{list.length.toLocaleString()} prime{list.length === 1 ? '' : 's'}</h2>
              <p className="m-0 max-h-[360px] overflow-auto font-mono text-[13px] leading-relaxed text-ink2">{list.map(String).join(', ')}</p>
            </section>
          )}
        </>
      )}
    </CalcLayout>
  );
}
