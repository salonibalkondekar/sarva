import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { ok, pct, times, useMoney } from './common.tsx';

interface S {
  spend: number;
  revenue: number;
  margin: number;
}

export default function RoasCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('roas', { spend: 50000, revenue: 210000, margin: 40 });
  const roas = s.revenue / s.spend;
  const margin = Number.isFinite(s.margin) && s.margin > 0 ? s.margin / 100 : 0;
  const breakEven = margin ? 1 / margin : NaN;
  const profit = margin ? s.revenue * margin - s.spend : NaN;
  const good = ok(s.spend, s.revenue) && s.spend > 0 && s.revenue >= 0;
  return (
    <CalcLayout onReset={reset} copy={() => (good ? times(roas) : '')} panel={<CurrencyPick value={cur} onChange={setCur} />}>
      <Inputs>
        <NumInput label="Ad spend" money={cur} value={s.spend} onChange={(spend) => set({ spend })} min={0} />
        <NumInput label="Revenue from the ads" money={cur} value={s.revenue} onChange={(revenue) => set({ revenue })} min={0} />
        <NumInput label="Gross margin" unit="%" value={s.margin} onChange={(v) => set({ margin: v })} min={0} max={100} placeholder="Optional" hint="To see if the ads pay for themselves" />
      </Inputs>
      {good && (
        <>
          <Answer label="Return on ad spend" value={times(roas)} sub={`${m(roas, 2)} back for every ${m(1, 0)} spent · ${pct(roas, 0)}`} tone={margin ? (roas >= breakEven ? 'good' : 'bad') : undefined} copy={times(roas)} />
          {margin > 0 && (
            <>
              <Stats
                items={[
                  { label: 'Break-even ROAS', value: times(breakEven), sub: `at a ${pct(margin, 0)} margin`, key: 'breakeven' },
                  { label: roas >= breakEven ? 'Profit after ads' : 'Loss after ads', value: m(profit), key: 'profit', tone: profit >= 0 ? 'good' : 'bad' },
                  { label: 'Revenue to break even', value: m(s.spend * breakEven), key: 'need' },
                ]}
              />
              <Rows title="Profit at other ROAS" rows={[1, 1.5, 2, 3, 4, 5, 8].map((r) => [times(r, 1), m(s.spend * r * margin - s.spend), `r-${r}`])} />
            </>
          )}
        </>
      )}
    </CalcLayout>
  );
}
