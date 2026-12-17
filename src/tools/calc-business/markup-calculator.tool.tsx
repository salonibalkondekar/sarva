import Segmented from '../../ui/Segmented.tsx';
import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { Problem, ok, pct, useMoney } from './common.tsx';

interface S {
  mode: 'price' | 'markup' | 'cost';
  cost: number;
  markup: number;
  price: number;
}

export default function MarkupCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('markup', { mode: 'price', cost: 500, markup: 60, price: 800 });
  let { cost, price } = s;
  if (s.mode === 'price') price = s.cost * (1 + s.markup / 100);
  if (s.mode === 'cost') cost = s.price / (1 + s.markup / 100);
  const profit = price - cost;
  const markup = profit / cost;
  const margin = profit / price;
  const good = ok(cost, price) && cost > 0 && price > 0;
  const answer = s.mode === 'price' ? m(price, 2) : s.mode === 'cost' ? m(cost, 2) : pct(markup);
  return (
    <CalcLayout onReset={reset} copy={() => (good ? answer : '')} panel={<CurrencyPick value={cur} onChange={setCur} />}>
      <Segmented label="Work out" hideLabel name="mu-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'price', label: 'Selling price' }, { value: 'markup', label: 'Markup' }, { value: 'cost', label: 'Cost' }]} />
      <Inputs cols={2}>
        {s.mode !== 'cost' && <NumInput label="Cost" money={cur} value={s.cost} onChange={(c) => set({ cost: c })} min={0} />}
        {s.mode !== 'markup' && <NumInput label="Markup" unit="%" value={s.markup} onChange={(v) => set({ markup: v })} min={-100} />}
        {s.mode !== 'price' && <NumInput label="Selling price" money={cur} value={s.price} onChange={(p) => set({ price: p })} min={0} />}
      </Inputs>
      {!good && Number.isFinite(cost) && cost <= 0 && <Problem>Markup is worked out on the cost, so the cost has to be more than zero.</Problem>}
      {good && (
        <>
          <Answer label={s.mode === 'price' ? 'Sell at' : s.mode === 'cost' ? 'Cost price' : 'Markup'} value={answer} sub={`${m(profit, 2)} profit · ${pct(margin)} margin`} tone={profit < 0 ? 'bad' : undefined} copy={answer} />
          <Stats
            items={[
              { label: 'Profit', value: m(profit, 2), key: 'profit', tone: profit < 0 ? 'bad' : undefined },
              { label: 'Markup', value: pct(markup), sub: 'on cost', key: 'markup' },
              { label: 'Margin', value: pct(margin), sub: 'on price', key: 'margin' },
            ]}
          />
          <Rows title={`Selling prices for a cost of ${m(cost, 2)}`} rows={[10, 20, 25, 33.33, 50, 75, 100, 150, 200].map((k) => [`${k}% markup`, `${m(cost * (1 + k / 100), 2)} · ${pct(k / (100 + k), 1)} margin`, `k-${k}`])} />
        </>
      )}
    </CalcLayout>
  );
}
