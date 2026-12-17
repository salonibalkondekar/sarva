import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { Problem, ok, pct, useMoney } from './common.tsx';

interface S {
  invested: number;
  returned: number;
  costs: number;
  years: number;
}

export default function RoiCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('roi', { invested: 100000, returned: 145000, costs: NaN, years: 3 });
  const costs = Number.isFinite(s.costs) ? s.costs : 0;
  const put = s.invested + costs;
  const gain = s.returned - put;
  const roi = gain / put;
  const yrs = Number.isFinite(s.years) && s.years > 0 ? s.years : 0;
  const yearly = yrs ? (s.returned / put) ** (1 / yrs) - 1 : NaN;
  const good = ok(s.invested, s.returned) && put > 0 && s.returned >= 0;
  return (
    <CalcLayout onReset={reset} copy={() => (good ? pct(roi) : '')} panel={<><CurrencyPick value={cur} onChange={setCur} /><NumInput label="Other costs" money={cur} value={s.costs} onChange={(c) => set({ costs: c })} min={0} placeholder="Fees, upkeep…" /></>}>
      <Inputs>
        <NumInput label="Amount invested" money={cur} value={s.invested} onChange={(invested) => set({ invested })} min={0} />
        <NumInput label="Amount back" money={cur} value={s.returned} onChange={(returned) => set({ returned })} min={0} hint="Sale price or value now, plus income" />
        <NumInput label="Over" unit="years" value={s.years} onChange={(years) => set({ years })} min={0} placeholder="Optional" />
      </Inputs>
      {ok(s.invested) && put <= 0 && <Problem>Enter what you put in: ROI is the gain divided by it.</Problem>}
      {good && (
        <>
          <Answer label="Return on investment" value={pct(roi)} sub={`${gain < 0 ? 'Lost' : 'Gained'} ${m(Math.abs(gain))} on ${m(put)}`} tone={gain < 0 ? 'bad' : 'good'} copy={pct(roi)} />
          <Stats
            items={[
              { label: gain < 0 ? 'Loss' : 'Gain', value: m(gain), key: 'gain', tone: gain < 0 ? 'bad' : 'good' },
              { label: 'Money multiple', value: `${(s.returned / put).toFixed(2)}×`, key: 'multiple' },
              ...(yrs ? [{ label: 'A year, on average', value: pct(yearly), sub: 'compounded (CAGR)', key: 'yearly' }] : []),
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
