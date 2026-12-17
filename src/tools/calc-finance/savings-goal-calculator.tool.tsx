import { CalcLayout, CurrencyPick, Inputs, NumInput, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { compound, savingFor } from '../../lib/calc/finance.ts';
import { Growth, ok, useMoney } from './common.tsx';

interface S {
  goal: number;
  now: number;
  years: number;
  rate: number;
}

export default function SavingsGoalCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('goal', { goal: 1000000, now: 100000, years: 5, rate: 7 });
  const months = Math.round(s.years * 12);
  const good = ok(s.goal, s.now, s.years, s.rate) && months > 0;
  const need = good ? savingFor(s.goal, s.now, s.rate / 100, months) : NaN;
  const done = good && need <= 0;
  const rows = good && !done ? compound(s.now, s.rate / 100, s.years, 12, need) : [];
  const last = rows[rows.length - 1];
  const reachedAt = done ? s.now * (1 + s.rate / 100 / 12) ** months : 0;
  return (
    <CalcLayout onReset={reset} copy={() => (done ? 'Already on track' : `Save ${m(need, 2)} a month`)} panel={<CurrencyPick value={cur} onChange={setCur} />}>
      <Inputs cols={4}>
        <NumInput label="Goal" money={cur} value={s.goal} onChange={(goal) => set({ goal })} min={0} />
        <NumInput label="Saved already" money={cur} value={s.now} onChange={(now) => set({ now })} min={0} placeholder="0" />
        <NumInput label="Years to get there" value={s.years} onChange={(years) => set({ years })} min={0} max={80} />
        <NumInput label="Return on savings" value={s.rate} onChange={(rate) => set({ rate })} unit="% a year" min={0} max={100} />
      </Inputs>
      {done && (
        <p className="m-0 rounded-xl bg-accent-soft p-3.5 text-[15px] text-ink" data-done>
          You don’t need to add anything: what you have grows to about <strong>{m(reachedAt)}</strong> in that time.
        </p>
      )}
      {last && (
        <>
          <Stats
            items={[
              { label: 'Save each month', value: m(need, 2), key: 'monthly' },
              { label: 'You put in', value: m(last.paid), key: 'paid' },
              { label: 'Growth does the rest', value: m(last.growth), key: 'growth', tone: 'good' },
            ]}
          />
          <Growth rows={rows} cur={cur} paidLabel="Saved" growthLabel="Growth" name="savings-goal" />
        </>
      )}
    </CalcLayout>
  );
}
