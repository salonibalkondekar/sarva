import { StackChart } from '../../ui/calc/chart.tsx';
import { Schedule, shortMoney, useCurrency } from '../../ui/calc/kit.tsx';
import { fmtNum, money, type Currency } from '../../lib/calc/format.ts';
import type { YearRow } from '../../lib/calc/finance.ts';

export function useMoney() {
  const [cur, setCur] = useCurrency();
  const m = (v: number, places = 0) => (Number.isFinite(v) ? money(v, cur, places) : '—');
  return { cur, setCur, m, short: (v: number) => shortMoney(v, cur) };
}

export const pct = (v: number, places = 2) => (Number.isFinite(v) ? `${fmtNum(v * 100, { places })}%` : '—');
export const ok = (...xs: number[]) => xs.every((x) => Number.isFinite(x));

/** Paid-in vs growth, by year: chart and table. */
export function Growth({ rows, cur, paidLabel = 'Paid in', growthLabel = 'Growth', name }: { rows: YearRow[]; cur: Currency; paidLabel?: string; growthLabel?: string; name: string }) {
  if (!rows.length) return null;
  const m = (v: number) => money(v, cur, 0);
  return (
    <>
      <StackChart
        title="Year by year"
        series={[
          { name: paidLabel, slot: 1 },
          { name: growthLabel, slot: 2 },
        ]}
        data={rows.map((r) => ({ label: `${fmtNum(r.year, { places: 1 })}`, values: [r.paid, Math.max(0, r.growth)] }))}
        fmt={m}
        short={(v) => shortMoney(v, cur)}
      />
      <Schedule
        title="Each year"
        head={['Year', paidLabel, growthLabel, 'Balance']}
        rows={rows.map((r) => [fmtNum(r.year, { places: 1 }), m(r.paid), m(r.growth), m(r.balance)])}
        csv={() => rows.map((r) => [r.year, r.paid.toFixed(2), r.growth.toFixed(2), r.balance.toFixed(2)])}
        name={`${name}.csv`}
      />
    </>
  );
}
