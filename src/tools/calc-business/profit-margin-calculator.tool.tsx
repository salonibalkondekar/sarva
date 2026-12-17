import Segmented from '../../ui/Segmented.tsx';
import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { Problem, ok, pct, useMoney } from './common.tsx';

interface S {
  mode: 'both' | 'price' | 'cost';
  cost: number;
  price: number;
  margin: number;
}

export default function ProfitMarginCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('margin', { mode: 'both', cost: 600, price: 1000, margin: 40 });
  let cost = s.cost;
  let price = s.price;
  let problem = '';
  if (s.mode === 'price') {
    if (!(s.margin < 100)) problem = 'A margin has to be under 100%: profit can’t be more than the price.';
    price = s.cost / (1 - s.margin / 100);
  } else if (s.mode === 'cost') {
    cost = s.price * (1 - s.margin / 100);
  }
  const profit = price - cost;
  const margin = profit / price;
  const markup = profit / cost;
  const good = !problem && ok(cost, price) && price > 0 && cost >= 0;
  const answer = s.mode === 'price' ? m(price, 2) : s.mode === 'cost' ? m(cost, 2) : pct(margin);
  return (
    <CalcLayout onReset={reset} copy={() => (good ? `Price ${m(price, 2)}, cost ${m(cost, 2)}, profit ${m(profit, 2)}, margin ${pct(margin)}, markup ${pct(markup)}` : '')} panel={<CurrencyPick value={cur} onChange={setCur} />}>
      <Segmented label="Work out" hideLabel name="pm-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'both', label: 'Margin' }, { value: 'price', label: 'Price for a margin' }, { value: 'cost', label: 'Most you can pay' }]} />
      <Inputs cols={2}>
        {s.mode !== 'cost' && <NumInput label="Cost" money={cur} value={s.cost} onChange={(c) => set({ cost: c })} min={0} />}
        {s.mode !== 'price' && <NumInput label="Selling price" money={cur} value={s.price} onChange={(p) => set({ price: p })} min={0} />}
        {s.mode !== 'both' && <NumInput label="Margin you want" unit="%" value={s.margin} onChange={(v) => set({ margin: v })} max={99.99} />}
      </Inputs>
      {problem && <Problem>{problem}</Problem>}
      {good && (
        <>
          <Answer label={s.mode === 'price' ? 'Sell at' : s.mode === 'cost' ? 'Cost must stay under' : 'Profit margin'} value={answer} sub={`Profit ${m(profit, 2)} on every sale`} tone={profit < 0 ? 'bad' : undefined} copy={answer} />
          <Stats
            items={[
              { label: 'Profit', value: m(profit, 2), key: 'profit', tone: profit < 0 ? 'bad' : undefined },
              { label: 'Margin', value: pct(margin), sub: 'profit ÷ price', key: 'margin' },
              { label: 'Markup', value: Number.isFinite(markup) ? pct(markup) : '—', sub: 'profit ÷ cost', key: 'markup' },
            ]}
          />
          <Rows title="Margin and markup are not the same" rows={[10, 20, 25, 30, 40, 50, 60].map((g) => [`${g}% margin`, `${pct(g / (100 - g), 1)} markup · sell at ${m(cost / (1 - g / 100), 2)}`, `g-${g}`])} />
        </>
      )}
    </CalcLayout>
  );
}
