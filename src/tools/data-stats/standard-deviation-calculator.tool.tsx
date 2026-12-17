import TextTool, { CopyBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { exactSum, readNumbers, show, summarize } from '../../lib/data/stats.ts';
import { ColumnField, digitsOf, NUM_KEY, NUM_PLACEHOLDER, Skipped, Tile, useNumbers, type Digits } from './shared.tsx';

interface S {
  column: number;
  digits: Digits;
  kind: 'sample' | 'population';
}

function View({ text, s }: { text: string; s: S }) {
  const nums = useNumbers(text, s.column);
  const st = summarize(nums.values);
  if (!st) return <p className="m-0 p-3 text-sm text-muted">{text.trim() ? 'No numbers found in this text.' : 'The standard deviation shows here.'}</p>;
  const d = digitsOf(s.digits);
  const pop = s.kind === 'population';
  const sd = pop ? st.sdPop : st.sdSample;
  const v = pop ? st.varPop : st.varSample;
  const div = pop ? st.n : st.n - 1;
  const sq = nums.values.map((x) => (x - st.mean) ** 2);
  const ss = exactSum(sq);
  return (
    <>
      <Skipped nums={nums} />
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        <div className="col-span-2"><Tile big label={`Standard deviation (${pop ? 'population, σ' : 'sample, s'})`} value={show(sd, d)} sub={sd === null ? 'needs at least 2 numbers' : `the other one: ${show(pop ? st.sdSample : st.sdPop, d)} (${pop ? 'sample' : 'population'})`} /></div>
        <Tile label="Variance" value={show(v, d)} />
        <Tile label="Average (mean)" value={show(st.mean, d)} />
        <Tile label="Count" value={st.n.toLocaleString()} />
        <Tile label="Standard error" value={show(st.se, d)} />
      </div>
      {sd !== null && (
        <div className="card flex flex-col gap-2 p-3 text-[13px]" data-working>
          <p className="m-0 font-semibold">How it was worked out</p>
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-ink2">
            <li>Average: {show(st.sum, d)} ÷ {st.n} = <b className="text-ink">{show(st.mean, d)}</b></li>
            <li>Take the average from each value and square it, then add them up: <b className="text-ink">{show(ss, d)}</b></li>
            <li>Divide by {pop ? `the count, ${st.n}` : `one less than the count, ${st.n} − 1 = ${div}`}: variance = <b className="text-ink">{show(v, d)}</b></li>
            <li>Square root of the variance: <b className="text-ink">{show(sd, d)}</b></li>
          </ol>
          <div className="max-h-64 overflow-auto rounded-lg border border-line">
            <table className="w-full border-collapse font-mono text-[12.5px]" aria-label="Working">
              <thead className="sticky top-0 bg-bg text-left text-xs text-muted">
                <tr>{['Value x', 'x − average', '(x − average)²'].map((h) => <th key={h} className="border-b border-line px-3 py-1.5 text-right font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {nums.values.slice(0, 500).map((x, i) => (
                  <tr key={i} className="border-b border-line/60 text-right tabular-nums"><td className="px-3 py-1">{show(x, d)}</td><td className="px-3 py-1">{show(x - st.mean, d)}</td><td className="px-3 py-1">{show(sq[i], d)}</td></tr>
                ))}
              </tbody>
              <tfoot className="sticky bottom-0 bg-bg text-right font-semibold">
                <tr><td className="px-3 py-1.5">{show(st.sum, d)}</td><td className="px-3 py-1.5">0</td><td className="px-3 py-1.5">{show(ss, d)}</td></tr>
              </tfoot>
            </table>
          </div>
          {nums.values.length > 500 && <p className="m-0 text-xs text-muted">First 500 rows shown; the totals use all {nums.values.length.toLocaleString()}.</p>}
        </div>
      )}
    </>
  );
}

export default function StandardDeviationCalculator() {
  return (
    <TextTool<S>
      mono
      storageKey={NUM_KEY}
      inputLabel="Numbers"
      placeholder={NUM_PLACEHOLDER}
      initial={{ column: -1, digits: '4', kind: 'sample' }}
      view={({ deferred, s }) => <View text={deferred} s={s} />}
      primary={({ text, s }) => {
        const st = summarize(readNumbers(text, s.column).values);
        const sd = st && (s.kind === 'population' ? st.sdPop : st.sdSample);
        return <CopyBtn primary label="Copy result" disabled={sd === null || sd === undefined} text={() => show(sd, digitsOf(s.digits)).replace(/,/g, '')} />;
      }}
      panel={({ s, set, deferred }) => (
        <>
          <ColumnField nums={readNumbers(deferred, s.column)} onChange={(column) => set({ column })} />
          <Segmented label="The numbers are" name="kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'sample', label: 'A sample' }, { value: 'population', label: 'Everything' }]} />
          <p className="-mt-2 m-0 text-xs text-muted">{s.kind === 'sample' ? 'Some of a larger group: divides by n − 1 (Excel STDEV.S).' : 'The whole group: divides by n (Excel STDEV.P).'}</p>
          <Segmented label="Decimals" name="digits" columns={4} value={s.digits} onChange={(digits) => set({ digits })} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: '6', label: '6' }, { value: 'all', label: 'All' }]} />
        </>
      )}
    />
  );
}
