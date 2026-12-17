import { CalcLayout, Rows, Stats, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { readNumber } from '../../lib/calc/expr.ts';
import { fmtNum } from '../../lib/calc/format.ts';

interface S {
  text: string;
}

export function readList(text: string): { nums: number[]; bad: string[] } {
  const nums: number[] = [];
  const bad: string[] = [];
  for (const t of text.split(/[\s,;|\t]+/).filter(Boolean)) {
    const n = readNumber(t);
    if (n === undefined) bad.push(t);
    else nums.push(n);
  }
  return { nums, bad };
}

const f = (v: number) => fmtNum(v, { sig: 10 });

export default function AverageCalculator() {
  const [s, set, reset] = useSaved<S>('average', { text: '12, 15, 15, 18, 21, 24, 30' });
  const { nums, bad } = readList(s.text);
  const n = nums.length;
  const sorted = [...nums].sort((a, b) => a - b);
  const sum = nums.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const median = n ? (n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2) : NaN;
  const counts = new Map<number, number>();
  for (const v of nums) counts.set(v, (counts.get(v) ?? 0) + 1);
  const top = Math.max(0, ...counts.values());
  const modes = top > 1 ? [...counts.entries()].filter(([, c]) => c === top).map(([v]) => v).sort((a, b) => a - b) : [];
  const allPos = nums.every((v) => v > 0);
  const geo = allPos && n ? Math.exp(nums.reduce((a, v) => a + Math.log(v), 0) / n) : NaN;
  const harm = allPos && n ? n / nums.reduce((a, v) => a + 1 / v, 0) : NaN;
  const sq = nums.reduce((a, v) => a + (v - mean) ** 2, 0);
  return (
    <CalcLayout onReset={reset} copy={() => (n ? `Mean ${f(mean)}, median ${f(median)}` : '')}>
      <TextIn label="Numbers" area rows={4} value={s.text} onChange={(text) => set({ text })} placeholder="Type or paste numbers, separated by spaces, commas or new lines" hint={n ? `${n} number${n === 1 ? '' : 's'}` : undefined} error={bad.length ? `Not numbers: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? '…' : ''}` : undefined} />
      {n > 0 && (
        <>
          <Stats items={[{ label: 'Mean (average)', value: f(mean), key: 'mean' }, { label: 'Median', value: f(median), key: 'median' }, { label: 'Mode', value: modes.length ? modes.map(f).join(', ') : 'None', sub: modes.length ? `appears ${top} times` : 'no value repeats', key: 'mode' }]} />
          <Rows
            rows={[
              ['Count', String(n), 'count'],
              ['Sum', f(sum), 'sum'],
              ['Smallest · largest', `${f(sorted[0])} · ${f(sorted[n - 1])}`, 'minmax'],
              ['Range', f(sorted[n - 1] - sorted[0]), 'range'],
              ['Geometric mean', Number.isFinite(geo) ? f(geo) : 'Needs all numbers above 0', 'geo'],
              ['Harmonic mean', Number.isFinite(harm) ? f(harm) : 'Needs all numbers above 0', 'harm'],
              ['Standard deviation (population)', f(Math.sqrt(sq / n)), 'sdp'],
              ['Standard deviation (sample)', n > 1 ? f(Math.sqrt(sq / (n - 1))) : '—', 'sds'],
              ['Sorted', sorted.length <= 40 ? sorted.map(f).join(', ') : `${sorted.slice(0, 40).map(f).join(', ')}, …`, 'sorted'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
