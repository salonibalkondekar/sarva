import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Schedule, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { ok, pct, useMoney } from './common.tsx';

interface S {
  mode: 'future' | 'today';
  amount: number;
  rate: number;
  years: number;
}

export default function InflationCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('inflation', { mode: 'future', amount: 100000, rate: 6, years: 10 });
  const good = ok(s.amount, s.rate, s.years);
  const f = (1 + s.rate / 100) ** s.years;
  const result = s.mode === 'future' ? s.amount * f : s.amount / f;
  const now = new Date().getFullYear();
  const years = good ? Array.from({ length: Math.floor(s.years) + 1 }, (_, i) => i) : [];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => m(result)}
      panel={
        <>
          <Segmented label="Work out" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'future', label: 'Future cost' }, { value: 'today', label: 'Worth today' }]} />
          <CurrencyPick value={cur} onChange={setCur} />
        </>
      }
    >
      <Inputs>
        <NumInput label={s.mode === 'future' ? 'Costs today' : 'Amount in the future'} money={cur} value={s.amount} onChange={(amount) => set({ amount })} min={0} />
        <NumInput label="Inflation" value={s.rate} onChange={(rate) => set({ rate })} unit="% a year" min={-50} max={1000} />
        <NumInput label="Years from now" value={s.years} onChange={(years) => set({ years })} min={0} max={100} />
      </Inputs>
      {good && (
        <>
          <Stats
            items={
              s.mode === 'future'
                ? [
                    { label: `Will cost in ${now + Math.round(s.years)}`, value: m(result), key: 'result' },
                    { label: 'Prices rise by', value: pct(f - 1, 1), key: 'rise' },
                    { label: `${m(s.amount)} will buy what`, value: m(s.amount / f), sub: 'buys today', key: 'buys' },
                  ]
                : [
                    { label: 'Worth in today’s money', value: m(result), key: 'result' },
                    { label: 'Buying power lost', value: pct(1 - 1 / f, 1), key: 'lost', tone: 'bad' },
                  ]
            }
          />
          <Schedule
            title="Year by year"
            head={['Year', s.mode === 'future' ? 'Cost' : 'Worth today']}
            rows={years.map((y) => [`${now + y}`, m(s.mode === 'future' ? s.amount * (1 + s.rate / 100) ** y : s.amount / (1 + s.rate / 100) ** (s.years - y))])}
            csv={() => years.map((y) => [now + y, (s.mode === 'future' ? s.amount * (1 + s.rate / 100) ** y : s.amount / (1 + s.rate / 100) ** (s.years - y)).toFixed(2)])}
            name="inflation.csv"
          />
        </>
      )}
    </CalcLayout>
  );
}
