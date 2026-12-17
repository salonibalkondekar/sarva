import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { compound, sip } from '../../lib/calc/finance.ts';
import { Growth, ok, pct, useMoney } from './common.tsx';

interface S {
  mode: 'sip' | 'lump';
  amount: number;
  rate: number;
  years: number;
  step: number;
}

export default function SipCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('sip', { mode: 'sip', amount: 5000, rate: 12, years: 10, step: 0 });
  const good = ok(s.amount, s.rate, s.years) && s.years > 0;
  const rows = !good ? [] : s.mode === 'sip' ? sip(s.amount, s.rate / 100, s.years, (Number.isFinite(s.step) ? s.step : 0) / 100) : compound(s.amount, s.rate / 100, s.years, 1);
  const last = rows[rows.length - 1];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (last ? `Invested: ${m(last.paid)}\nEstimated returns: ${m(last.growth)}\nTotal value: ${m(last.balance)}` : '')}
      panel={
        <>
          <Segmented label="Invest" name="mode" value={s.mode} onChange={(mode) => set({ mode, amount: mode === 'lump' && s.amount < 50000 ? 100000 : mode === 'sip' && s.amount >= 50000 ? 5000 : s.amount })} options={[{ value: 'sip', label: 'Every month' }, { value: 'lump', label: 'One time' }]} />
          <CurrencyPick value={cur} onChange={setCur} />
          {s.mode === 'sip' && <NumInput label="Step up each year" value={s.step} onChange={(step) => set({ step })} unit="%" min={0} max={100} placeholder="0" hint="Raise the monthly amount as your income grows" />}
        </>
      }
    >
      <Inputs>
        <NumInput label={s.mode === 'sip' ? 'Monthly investment' : 'Amount invested'} money={cur} value={s.amount} onChange={(amount) => set({ amount })} min={0} />
        <NumInput label="Expected return" value={s.rate} onChange={(rate) => set({ rate })} unit="% a year" min={0} max={100} />
        <NumInput label="Years" value={s.years} onChange={(years) => set({ years })} min={0} max={60} />
      </Inputs>
      {last && (
        <>
          <Stats
            items={[
              { label: 'Total value', value: m(last.balance), key: 'total' },
              { label: 'You invest', value: m(last.paid), key: 'invested' },
              { label: 'Estimated returns', value: m(last.growth), sub: `${pct(last.growth / last.paid, 0)} on top`, key: 'returns', tone: 'good' },
            ]}
          />
          <Growth rows={rows} cur={cur} paidLabel="Invested" growthLabel="Returns" name="sip" />
          <p className="m-0 text-[12px] text-muted">Returns are not guaranteed. This assumes the same return every year{s.mode === 'sip' ? ', with each instalment made at the start of the month' : ''}.</p>
        </>
      )}
    </CalcLayout>
  );
}
