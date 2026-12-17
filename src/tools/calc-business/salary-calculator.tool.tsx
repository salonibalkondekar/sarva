import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, PickGrid, Rows, useSaved } from '../../ui/calc/kit.tsx';
import { ok, useMoney } from './common.tsx';

type Per = 'hour' | 'day' | 'week' | 'month' | 'year';
interface S {
  amount: number;
  per: Per;
  hours: number;
  days: number;
  weeks: number;
}

export default function SalaryCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('salary', { amount: 1200000, per: 'year', hours: 40, days: 5, weeks: 52 });
  const perYear: Record<Per, number> = { hour: s.hours * s.weeks, day: s.days * s.weeks, week: s.weeks, month: 12, year: 1 };
  const year = s.amount * perYear[s.per];
  const good = ok(year) && s.hours > 0 && s.days > 0 && s.weeks > 0 && s.amount >= 0;
  const all: [string, number, Per][] = [['Hourly', year / (s.hours * s.weeks), 'hour'], ['Daily', year / (s.days * s.weeks), 'day'], ['Weekly', year / s.weeks, 'week'], ['Monthly', year / 12, 'month'], ['Yearly', year, 'year']];
  const target = s.per === 'year' ? all[0] : all[4];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (good ? all.map(([l, v]) => `${l}: ${m(v, 2)}`).join('\n') : '')}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <NumInput label="Hours a week" value={s.hours} onChange={(hours) => set({ hours })} min={1} max={168} />
          <NumInput label="Days a week" value={s.days} onChange={(days) => set({ days })} min={1} max={7} />
          <NumInput label="Paid weeks a year" value={s.weeks} onChange={(weeks) => set({ weeks })} min={1} max={53} hint="52 if holidays are paid; fewer if not" />
        </>
      }
    >
      <Inputs cols={2}>
        <NumInput label="Pay" money={cur} value={s.amount} onChange={(amount) => set({ amount })} min={0} big />
        <PickGrid label="Per" columns={5} value={s.per} onChange={(per) => set({ per })} options={[{ value: 'hour', label: 'Hour' }, { value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} />
      </Inputs>
      {good && (
        <>
          <Answer label={target[0] === 'Hourly' ? 'An hour' : 'A year'} value={m(target[1], 2)} sub={`${s.hours} hours a week, ${s.weeks} paid weeks a year`} copy={m(target[1], 2)} />
          <Rows rows={all.map(([l, v, k]) => [l, m(v, 2), k])} />
        </>
      )}
    </CalcLayout>
  );
}
