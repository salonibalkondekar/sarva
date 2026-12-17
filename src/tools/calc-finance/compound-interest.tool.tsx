import { CalcLayout, CurrencyPick, Inputs, NumInput, PickGrid, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { compound } from '../../lib/calc/finance.ts';
import { Growth, ok, pct, useMoney } from './common.tsx';

interface S {
  start: number;
  rate: number;
  years: number;
  n: string;
  monthly: number;
  step: number;
}

const FREQ = [
  { value: '1', label: 'Yearly' },
  { value: '2', label: 'Half-yearly' },
  { value: '4', label: 'Quarterly' },
  { value: '12', label: 'Monthly' },
  { value: '365', label: 'Daily' },
];

export default function CompoundInterest() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('compound', { start: 100000, rate: 8, years: 10, n: '4', monthly: 0, step: 0 });
  const n = Number(s.n);
  const good = ok(s.start, s.rate, s.years) && s.years > 0;
  const rows = good ? compound(s.start, s.rate / 100, s.years, n, Number.isFinite(s.monthly) ? s.monthly : 0, (Number.isFinite(s.step) ? s.step : 0) / 100) : [];
  const last = rows[rows.length - 1];
  const apy = (1 + s.rate / 100 / n) ** n - 1;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (last ? `Final amount: ${m(last.balance, 2)}\nPaid in: ${m(last.paid, 2)}\nInterest: ${m(last.growth, 2)}` : '')}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <PickGrid label="Interest added" value={s.n} onChange={(v) => set({ n: v })} options={FREQ} />
          <NumInput label="Raise the monthly deposit each year" value={s.step} onChange={(step) => set({ step })} unit="%" min={0} max={100} placeholder="0" />
        </>
      }
    >
      <Inputs cols={4}>
        <NumInput label="Starting amount" money={cur} value={s.start} onChange={(start) => set({ start })} min={0} />
        <NumInput label="Interest rate" value={s.rate} onChange={(rate) => set({ rate })} unit="% a year" min={0} max={1000} />
        <NumInput label="Years" value={s.years} onChange={(years) => set({ years })} min={0} max={100} />
        <NumInput label="Add each month" money={cur} value={s.monthly} onChange={(monthly) => set({ monthly })} min={0} placeholder="0" />
      </Inputs>
      {last && (
        <>
          <Stats
            items={[
              { label: 'Final amount', value: m(last.balance), key: 'final' },
              { label: 'You put in', value: m(last.paid), key: 'paid' },
              { label: 'Interest earned', value: m(last.growth), key: 'interest', tone: 'good' },
              { label: 'Effective yearly rate', value: pct(apy), sub: `${FREQ.find((f) => f.value === s.n)?.label.toLowerCase()} adding`, key: 'apy' },
            ]}
          />
          <Growth rows={rows} cur={cur} growthLabel="Interest" name="compound-interest" />
        </>
      )}
    </CalcLayout>
  );
}
