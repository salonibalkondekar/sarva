import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { Problem, num, ok, pct, useMoney } from './common.tsx';

interface S {
  income: number;
  costs: number;
  tax: number;
  hours: number;
  weeksOff: number;
  billable: number;
  buffer: number;
}

export default function FreelanceRateCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('freelance', { income: 1500000, costs: 200000, tax: 20, hours: 40, weeksOff: 6, billable: 65, buffer: 10 });
  const tax = Math.min(99, Math.max(0, Number.isFinite(s.tax) ? s.tax : 0));
  const buffer = Math.max(0, Number.isFinite(s.buffer) ? s.buffer : 0);
  const beforeTax = s.income / (1 - tax / 100);
  const revenue = (beforeTax + s.costs) * (1 + buffer / 100);
  const weeks = 52 - s.weeksOff;
  const billHours = weeks * s.hours * (s.billable / 100);
  const hourly = revenue / billHours;
  const day = hourly * (s.hours / 5);
  const good = ok(s.income, s.costs, s.hours, s.weeksOff, s.billable) && billHours > 0 && s.income >= 0;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (good ? `${m(hourly)} an hour, ${m(day)} a day` : '')}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <NumInput label="Income tax" unit="%" value={s.tax} onChange={(t) => set({ tax: t })} min={0} max={99} hint="Your average rate on profit" />
          <NumInput label="Safety margin" unit="%" value={s.buffer} onChange={(b) => set({ buffer: b })} min={0} hint="For quiet months and late payers" />
        </>
      }
    >
      <Inputs cols={2}>
        <NumInput label="Take-home pay you want, a year" money={cur} value={s.income} onChange={(income) => set({ income })} min={0} />
        <NumInput label="Business costs, a year" money={cur} value={s.costs} onChange={(costs) => set({ costs })} min={0} hint="Laptop, software, insurance, co-working" />
      </Inputs>
      <Inputs>
        <NumInput label="Hours you work a week" value={s.hours} onChange={(hours) => set({ hours })} min={1} max={100} />
        <NumInput label="Weeks off a year" value={s.weeksOff} onChange={(weeksOff) => set({ weeksOff })} min={0} max={51} hint="Holidays, sick days, festivals" />
        <NumInput label="Time you can bill" unit="%" value={s.billable} onChange={(billable) => set({ billable })} min={1} max={100} hint="The rest goes on sales, admin, learning" />
      </Inputs>
      {ok(s.hours, s.weeksOff, s.billable) && billHours <= 0 && <Problem>With those weeks off there are no hours left to bill.</Problem>}
      {good && (
        <>
          <Answer label="Charge at least" value={`${m(hourly)} an hour`} sub={`${num(billHours)} billable hours a year`} copy={m(hourly)} />
          <Stats
            items={[
              { label: 'Day rate', value: m(day), sub: `${num(s.hours / 5, 1)} hours`, key: 'day' },
              { label: 'A month, on average', value: m(revenue / 12), sub: 'to invoice', key: 'month' },
              { label: 'A year', value: m(revenue), sub: 'to invoice', key: 'year' },
            ]}
          />
          <Rows
            title="Where the money goes"
            rows={[
              ['Take-home pay', m(s.income), 'income'],
              [`Income tax (${pct(tax / 100, 0)})`, m(beforeTax - s.income), 'tax'],
              ['Business costs', m(s.costs), 'costs'],
              ...(buffer ? ([[`Safety margin (${pct(buffer / 100, 0)})`, m(revenue - beforeTax - s.costs), 'buffer']] as [string, string, string][]) : []),
              ['To invoice in a year', m(revenue), 'revenue'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
