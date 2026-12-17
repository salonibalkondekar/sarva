import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { Problem, num, ok, pct, useMoney } from './common.tsx';

interface S {
  fixed: number;
  price: number;
  unitCost: number;
  target: number;
  expected: number;
}

export default function BreakEvenCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('breakeven', { fixed: 150000, price: 500, unitCost: 200, target: NaN, expected: NaN });
  const per = s.price - s.unitCost;
  const ratio = per / s.price;
  const units = s.fixed / per;
  const whole = Math.ceil(units - 1e-9);
  const target = Number.isFinite(s.target) && s.target > 0 ? s.target : 0;
  const unitsT = (s.fixed + target) / per;
  const good = ok(s.fixed, s.price, s.unitCost) && s.fixed >= 0 && s.price > 0 && per > 0;
  const exp = Number.isFinite(s.expected) && s.expected > 0 ? s.expected : 0;
  const profitAt = (u: number) => u * per - s.fixed;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (good ? `Break even at ${num(whole)} units (${m(whole * s.price)} in sales)` : '')}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <NumInput label="Profit you want" money={cur} value={s.target} onChange={(target) => set({ target })} min={0} placeholder="Optional" />
          <NumInput label="Units you expect to sell" value={s.expected} onChange={(expected) => set({ expected })} min={0} placeholder="Optional" />
        </>
      }
    >
      <Inputs>
        <NumInput label="Fixed costs" money={cur} value={s.fixed} onChange={(fixed) => set({ fixed })} min={0} hint="Rent, salaries, software…" />
        <NumInput label="Price per unit" money={cur} value={s.price} onChange={(price) => set({ price })} min={0} />
        <NumInput label="Cost per unit" money={cur} value={s.unitCost} onChange={(unitCost) => set({ unitCost })} min={0} hint="Materials, shipping, fees" />
      </Inputs>
      {ok(s.price, s.unitCost) && per <= 0 && <Problem>Each sale has to bring in more than it costs, or you never break even.</Problem>}
      {good && (
        <>
          <Answer label="Break-even point" value={`${num(whole)} units`} sub={`${m(whole * s.price)} in sales covers ${m(s.fixed)} of fixed costs`} copy={String(whole)} />
          <Stats
            items={[
              { label: 'Sales to break even', value: m(s.fixed / ratio), key: 'revenue' },
              { label: 'Each sale adds', value: m(per, 2), sub: `${pct(ratio, 1)} of the price`, key: 'contribution' },
              ...(target ? [{ label: `For ${m(target)} profit`, value: `${num(Math.ceil(unitsT - 1e-9))} units`, sub: m(Math.ceil(unitsT - 1e-9) * s.price), key: 'target' }] : []),
              ...(exp ? [{ label: `Selling ${num(exp)}`, value: m(profitAt(exp)), sub: exp > units ? `${pct((exp - units) / exp, 1)} safety margin` : `${num(Math.ceil(units - exp))} short`, key: 'expected', tone: (profitAt(exp) >= 0 ? 'good' : 'bad') as 'good' | 'bad' }] : []),
            ]}
          />
          <Rows title="Profit at different volumes" rows={[0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((f) => {
            const u = f === 1 ? whole : Math.round(units * f);
            const p = profitAt(u);
            return [`${num(u)} units`, `${p < 0 ? '−' : ''}${m(Math.abs(p))}`, `v-${f}`] as [string, string, string];
          })} />
        </>
      )}
    </CalcLayout>
  );
}
