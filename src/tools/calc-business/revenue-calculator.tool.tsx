import Segmented from '../../ui/Segmented.tsx';
import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Schedule, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { num, ok, pct, useMoney } from './common.tsx';

interface S {
  mode: 'sales' | 'growth';
  units: number;
  price: number;
  discount: number;
  returns: number;
  start: number;
  growth: number;
  months: number;
}

export default function RevenueCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('revenue', { mode: 'sales', units: 1200, price: 499, discount: 0, returns: 0, start: 200000, growth: 8, months: 12 });
  const disc = Number.isFinite(s.discount) ? s.discount : 0;
  const ret = Number.isFinite(s.returns) ? s.returns : 0;
  const gross = s.units * s.price;
  const afterDisc = gross * (1 - disc / 100);
  const net = afterDisc * (1 - ret / 100);
  const months = Math.max(1, Math.min(120, Math.round(Number.isFinite(s.months) ? s.months : 12)));
  const rows = Array.from({ length: months }, (_, i) => s.start * (1 + s.growth / 100) ** i);
  const total = rows.reduce((a, b) => a + b, 0);
  let cum = 0;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (s.mode === 'sales' ? m(net, 2) : m(total))}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          {s.mode === 'sales' && <NumInput label="Average discount" unit="%" value={s.discount} onChange={(discount) => set({ discount })} min={0} max={100} placeholder="0" />}
          {s.mode === 'sales' && <NumInput label="Refunds and returns" unit="%" value={s.returns} onChange={(returns) => set({ returns })} min={0} max={100} placeholder="0" />}
        </>
      }
    >
      <Segmented label="Work out" hideLabel name="rev-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'sales', label: 'Units × price' }, { value: 'growth', label: 'Monthly growth' }]} />
      {s.mode === 'sales' ? (
        <>
          <Inputs cols={2}>
            <NumInput label="Units sold" value={s.units} onChange={(units) => set({ units })} min={0} />
            <NumInput label="Price per unit" money={cur} value={s.price} onChange={(price) => set({ price })} min={0} />
          </Inputs>
          {ok(s.units, s.price) && (
            <>
              <Answer label={disc || ret ? 'Net revenue' : 'Revenue'} value={m(net, 2)} sub={`${num(s.units)} × ${m(s.price, 2)}`} copy={m(net, 2)} />
              {(disc > 0 || ret > 0) && (
                <Rows
                  rows={[
                    ['Gross revenue', m(gross, 2), 'gross'],
                    ...(disc ? ([[`Discounts (${num(disc, 2)}%)`, `−${m(gross - afterDisc, 2)}`, 'disc']] as [string, string, string][]) : []),
                    ...(ret ? ([[`Refunds (${num(ret, 2)}%)`, `−${m(afterDisc - net, 2)}`, 'ret']] as [string, string, string][]) : []),
                    ['Net revenue', m(net, 2), 'net'],
                    ['Per unit, after both', m(net / s.units, 2), 'per'],
                  ]}
                />
              )}
            </>
          )}
        </>
      ) : (
        <>
          <Inputs>
            <NumInput label="This month’s revenue" money={cur} value={s.start} onChange={(start) => set({ start })} min={0} />
            <NumInput label="Growth each month" unit="%" value={s.growth} onChange={(growth) => set({ growth })} min={-100} />
            <NumInput label="Months" value={s.months} onChange={(m2) => set({ months: m2 })} integer min={1} max={120} />
          </Inputs>
          {ok(s.start, s.growth) && (
            <>
              <Stats
                items={[
                  { label: `Total over ${months} months`, value: m(total), key: 'total' },
                  { label: `Month ${months}`, value: m(rows[months - 1]), sub: `${pct(rows[months - 1] / s.start - 1, 0)} more than now`, key: 'last' },
                  { label: 'Yearly run rate then', value: m(rows[months - 1] * 12), key: 'run' },
                ]}
              />
              <Schedule
                title="Month by month"
                head={['Month', 'Revenue', 'Running total']}
                rows={rows.map((r, i) => {
                  cum += r;
                  return [String(i + 1), m(r), m(cum)];
                })}
                csv={() => {
                  let c = 0;
                  return rows.map((r, i) => ((c += r), [i + 1, r.toFixed(2), c.toFixed(2)]));
                }}
                name="revenue.csv"
              />
            </>
          )}
        </>
      )}
    </CalcLayout>
  );
}
