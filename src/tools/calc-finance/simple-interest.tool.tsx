import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';
import { ok, useMoney } from './common.tsx';

interface S {
  p: number;
  rate: number;
  time: number;
  unit: 'years' | 'months' | 'days';
  basis: 365 | 360;
}

export default function SimpleInterest() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('simple', { p: 50000, rate: 7.5, time: 3, unit: 'years', basis: 365 });
  const years = s.unit === 'years' ? s.time : s.unit === 'months' ? s.time / 12 : s.time / s.basis;
  const good = ok(s.p, s.rate, s.time);
  const interest = (s.p * s.rate * years) / 100;
  const compoundYearly = s.p * (1 + s.rate / 100) ** years - s.p;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => `Interest: ${m(interest, 2)}\nTotal: ${m(s.p + interest, 2)}`}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <Segmented label="Time in" name="unit" value={s.unit} onChange={(unit) => set({ unit })} options={[{ value: 'years', label: 'Years' }, { value: 'months', label: 'Months' }, { value: 'days', label: 'Days' }]} />
          {s.unit === 'days' && <Segmented label="Days in a year" name="basis" value={s.basis} onChange={(basis) => set({ basis })} options={[{ value: 365, label: '365' }, { value: 360, label: '360 (banks)' }]} />}
        </>
      }
    >
      <Inputs>
        <NumInput label="Amount" money={cur} value={s.p} onChange={(p) => set({ p })} min={0} />
        <NumInput label="Interest rate" value={s.rate} onChange={(rate) => set({ rate })} unit="% a year" min={0} />
        <NumInput label="Time" value={s.time} onChange={(time) => set({ time })} unit={s.unit} min={0} />
      </Inputs>
      {good && (
        <>
          <Stats
            items={[
              { label: 'Interest', value: m(interest, 2), key: 'interest' },
              { label: 'Total to pay back', value: m(s.p + interest, 2), key: 'total' },
              { label: 'Interest per year', value: m((s.p * s.rate) / 100, 2), key: 'yearly' },
            ]}
          />
          <Rows
            rows={[
              ['How', `${m(s.p)} × ${fmtNum(s.rate)}% × ${fmtNum(years, { sig: 6 })} year${years === 1 ? '' : 's'}`, 'formula'],
              ['With yearly compound interest', `${m(compoundYearly, 2)} (${m(compoundYearly - interest, 2)} more)`, 'compare'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
