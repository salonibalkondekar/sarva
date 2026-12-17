import { CalcLayout, Rows, Stats, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { factorize, gcd, groupBig, lcm, readBig } from '../../lib/calc/numtheory.ts';
import { sup } from '../../lib/calc/format.ts';

interface S {
  text: string;
}

export default function GcdAndLcmCalculator() {
  const [s, set, reset] = useSaved<S>('gcd', { text: '48, 180, 210' });
  const bits = s.text.split(/[\s,;]+/).filter(Boolean);
  const nums = bits.map(readBig);
  const bad = bits.filter((_, i) => nums[i] === undefined);
  const ok = nums.filter((n): n is bigint => n !== undefined).map((n) => (n < 0n ? -n : n));
  const enough = ok.length >= 2 && !bad.length;
  const g = enough ? ok.reduce(gcd) : 0n;
  const l = enough ? ok.reduce(lcm) : 0n;

  // Euclid's steps for the first two numbers.
  const steps: [string, string, string][] = [];
  if (enough) {
    let [a, b] = ok[0] >= ok[1] ? [ok[0], ok[1]] : [ok[1], ok[0]];
    while (b && steps.length < 40) {
      steps.push([`${groupBig(a)} ÷ ${groupBig(b)}`, `= ${groupBig(a / b)} remainder ${groupBig(a % b)}`, `s${steps.length}`]);
      [a, b] = [b, a % b];
    }
  }
  // Prime power table: GCD takes the lowest power of each prime, LCM the highest.
  const facts = enough && ok.every((n) => n > 0n && n < 10n ** 24n) ? ok.map((n) => factorize(n, 500)) : null;
  const primes = facts && facts.every(Boolean) ? [...new Set(facts.flatMap((f) => f!.map(([p]) => p)))].sort((a, b) => (a < b ? -1 : 1)) : [];
  const pw = (f: [bigint, number][], p: bigint) => f.find(([q]) => q === p)?.[1] ?? 0;

  return (
    <CalcLayout onReset={reset} copy={() => (enough ? `GCD ${g}\nLCM ${l}` : '')}>
      <TextIn label="Numbers" value={s.text} onChange={(text) => set({ text })} big placeholder="48, 180" hint="Two or more whole numbers, any size" error={bad.length ? `Not whole numbers: ${bad.join(', ')}` : ok.length === 1 ? 'Add at least one more number' : undefined} />
      {enough && (
        <>
          <Stats items={[{ label: 'Greatest common divisor (GCD, HCF)', value: groupBig(g), key: 'gcd' }, { label: 'Least common multiple (LCM)', value: groupBig(l), key: 'lcm' }]} />
          {primes.length > 0 && (
            <section className="card overflow-auto" data-table>
              <table className="w-full border-collapse text-[13px] tabular-nums">
                <thead className="bg-surface2">
                  <tr>
                    <th className="px-3 py-1.5 text-left font-semibold text-ink2">Number</th>
                    {primes.map((p) => <th key={String(p)} className="px-3 py-1.5 text-right font-semibold text-ink2">{String(p)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {ok.map((n, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-3 py-1.5 text-ink2">{groupBig(n)}</td>
                      {primes.map((p) => <td key={String(p)} className="px-3 py-1.5 text-right">{pw(facts![i]!, p) ? `${p}${sup(String(pw(facts![i]!, p)))}` : '—'}</td>)}
                    </tr>
                  ))}
                  <tr className="border-t border-line bg-accent-soft/50 font-semibold">
                    <td className="px-3 py-1.5">GCD: lowest</td>
                    {primes.map((p) => { const e = Math.min(...facts!.map((f) => pw(f!, p))); return <td key={String(p)} className="px-3 py-1.5 text-right">{e ? `${p}${sup(String(e))}` : '—'}</td>; })}
                  </tr>
                  <tr className="border-t border-line bg-accent-soft/50 font-semibold">
                    <td className="px-3 py-1.5">LCM: highest</td>
                    {primes.map((p) => { const e = Math.max(...facts!.map((f) => pw(f!, p))); return <td key={String(p)} className="px-3 py-1.5 text-right">{`${p}${sup(String(e))}`}</td>; })}
                  </tr>
                </tbody>
              </table>
            </section>
          )}
          {steps.length > 0 && <Rows title={`Euclid’s method for ${groupBig(ok[0])} and ${groupBig(ok[1])}`} rows={steps} />}
        </>
      )}
    </CalcLayout>
  );
}
