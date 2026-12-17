import TextTool, { CopyBtn, SaveBtn } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { readNumbers, show, summarize, type Summary } from '../../lib/data/stats.ts';
import { toCsv } from '../../lib/data/csv.ts';
import { ColumnField, digitsOf, Histogram, NUM_KEY, NUM_PLACEHOLDER, Skipped, Tile, useNumbers, type Digits } from './shared.tsx';

interface S {
  column: number;
  digits: Digits;
  kind: 'sample' | 'population';
}

/** Every figure as label / value rows (for the tiles, Copy and Save). */
export function figures(st: Summary, s: S): [string, string, string?][] {
  const d = digitsOf(s.digits);
  const pop = s.kind === 'population';
  return [
    ['Count', st.n.toLocaleString()],
    ['Sum', show(st.sum, d)],
    ['Average (mean)', show(st.mean, d)],
    ['Median', show(st.median, d)],
    ['Mode', st.modes.length ? st.modes.slice(0, 3).map((m) => show(m, d)).join(', ') + (st.modes.length > 3 ? '…' : '') : 'None', st.modes.length ? `appears ${st.modeCount} times` : 'no value repeats'],
    ['Lowest', show(st.min, d)],
    ['Highest', show(st.max, d)],
    ['Range', show(st.range, d)],
    [`Standard deviation`, show(pop ? st.sdPop : st.sdSample, d), pop ? 'population' : 'sample'],
    ['Variance', show(pop ? st.varPop : st.varSample, d), pop ? 'population' : 'sample'],
    ['Lower quartile (Q1)', show(st.q1, d)],
    ['Upper quartile (Q3)', show(st.q3, d)],
    ['Interquartile range', show(st.iqr, d)],
    ['Outliers', String(st.outliers.length), st.outliers.length ? st.outliers.slice(0, 4).map((x) => show(x, d)).join(', ') + (st.outliers.length > 4 ? '…' : '') : 'beyond 1.5 × IQR'],
    ['Standard error', show(st.se, d)],
    ['Coefficient of variation', st.cv === null ? '–' : `${show(st.cv, 2)}%`],
    ['Skewness', show(st.skew, d)],
    ['Excess kurtosis', show(st.kurt, d)],
    ['Geometric mean', show(st.geo, d), st.geo === null ? 'needs all values above 0' : undefined],
    ['Harmonic mean', show(st.harm, d), st.harm === null ? 'needs all values above 0' : undefined],
    ['Mean absolute deviation', show(st.mad, d)],
  ];
}

function View({ text, s }: { text: string; s: S }) {
  const nums = useNumbers(text, s.column);
  const st = summarize(nums.values);
  if (!st) return <p className="m-0 p-3 text-sm text-muted">{text.trim() ? 'No numbers found in this text.' : 'The results show here.'}</p>;
  const f = figures(st, s);
  const lead = ['Count', 'Average (mean)', 'Median', 'Standard deviation'];
  return (
    <>
      <Skipped nums={nums} />
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
        {f.filter(([l]) => lead.includes(l)).map(([l, v, sub]) => <Tile key={l} label={l} value={v} sub={sub} />)}
      </div>
      {st.n > 1 && st.range > 0 && <Histogram values={nums.values} iqr={st.iqr} mean={st.mean} digits={digitsOf(s.digits)} />}
      <dl className="card m-0 grid gap-x-6 p-1 text-[13px] sm:grid-cols-2" aria-label="All figures">
        {f.filter(([l]) => !lead.includes(l)).map(([l, v, sub]) => (
          <div key={l} className="flex items-baseline gap-2 border-b border-line/60 px-2.5 py-1.5" data-stat={l}>
            <dt className="min-w-0 flex-1 truncate text-ink2">{l}{sub ? <span className="text-xs text-muted"> · {sub}</span> : null}</dt>
            <dd className="m-0 flex-none font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const report = (text: string, s: S) => {
  const st = summarize(readNumbers(text, s.column).values);
  return st ? figures(st, s).map(([l, v, sub]) => [l, v, sub ?? '']) : [];
};

export default function StatisticsCalculator() {
  return (
    <TextTool<S>
      mono
      storageKey={NUM_KEY}
      inputLabel="Numbers"
      placeholder={NUM_PLACEHOLDER}
      initial={{ column: -1, digits: '4', kind: 'sample' }}
      view={({ deferred, s }) => <View text={deferred} s={s} />}
      actions={({ text, s }) => <SaveBtn label="Save .csv" name="statistics.csv" type="text/csv" disabled={!report(text, s).length} text={() => toCsv([['Figure', 'Value', 'Note'], ...report(text, s)])} />}
      primary={({ text, s }) => <CopyBtn primary label="Copy results" disabled={!report(text, s).length} text={() => report(text, s).map((r) => `${r[0]}\t${r[1]}`).join('\n')} />}
      panel={({ s, set, deferred }) => (
        <>
          <ColumnField nums={readNumbers(deferred, s.column)} onChange={(column) => set({ column })} />
          <Segmented label="The numbers are" name="kind" value={s.kind} onChange={(kind) => set({ kind })} options={[{ value: 'sample', label: 'A sample' }, { value: 'population', label: 'Everything' }]} />
          <Segmented label="Decimals" name="digits" columns={4} value={s.digits} onChange={(digits) => set({ digits })} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: '6', label: '6' }, { value: 'all', label: 'All' }]} />
        </>
      )}
    />
  );
}
