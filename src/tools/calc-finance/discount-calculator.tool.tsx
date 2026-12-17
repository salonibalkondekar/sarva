import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';
import { ok, pct, useMoney } from './common.tsx';

interface S {
  price: number;
  off: number;
  offIn: 'pct' | 'amount';
  extra: number;
  tax: number;
}

export default function DiscountCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('discount', { price: 2499, off: 20, offIn: 'pct', extra: 0, tax: 0 });
  const first = s.offIn === 'pct' ? (s.price * s.off) / 100 : s.off;
  const afterFirst = s.price - first;
  const extra = Number.isFinite(s.extra) ? s.extra : 0;
  const afterExtra = afterFirst * (1 - extra / 100);
  const tax = Number.isFinite(s.tax) ? s.tax : 0;
  const pay = afterExtra * (1 + tax / 100);
  const saved = s.price - afterExtra;
  const good = ok(s.price, s.off) && s.price > 0 && afterFirst >= 0;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => `You pay ${m(pay, 2)} (save ${m(saved, 2)}, ${pct(saved / s.price, 1)} off)`}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <Segmented label="Discount as" name="offIn" value={s.offIn} onChange={(offIn) => set({ offIn, off: offIn === 'amount' ? Math.round(first * 100) / 100 : Math.round((first / s.price) * 10000) / 100 })} options={[{ value: 'pct', label: '% off' }, { value: 'amount', label: 'Amount off' }]} />
          <NumInput label="Then an extra" value={s.extra} onChange={(e) => set({ extra: e })} unit="% off" min={0} max={100} placeholder="0" hint="e.g. a coupon on top of a sale" />
          <NumInput label="Tax added after" value={s.tax} onChange={(t) => set({ tax: t })} unit="%" min={0} max={100} placeholder="0" />
        </>
      }
    >
      <Inputs cols={2}>
        <NumInput label="Price" money={cur} value={s.price} onChange={(price) => set({ price })} min={0} />
        <div className="flex flex-col gap-2">
          <NumInput label="Discount" money={s.offIn === 'amount' ? cur : undefined} unit={s.offIn === 'pct' ? '% off' : undefined} value={s.off} onChange={(off) => set({ off })} min={0} max={s.offIn === 'pct' ? 100 : undefined} />
          {s.offIn === 'pct' && (
            <div className="flex flex-wrap gap-1.5">
              {[10, 15, 20, 25, 30, 40, 50, 70].map((v) => (
                <button key={v} type="button" aria-pressed={s.off === v} className={`h-7 rounded-md border px-2 text-[12px] font-medium ${s.off === v ? 'border-accent-strong bg-accent-soft' : 'border-line-strong bg-surface text-ink2'}`} onClick={() => set({ off: v })}>
                  {v}%
                </button>
              ))}
            </div>
          )}
        </div>
      </Inputs>
      {good && (
        <>
          <Stats
            items={[
              { label: 'You pay', value: m(pay, 2), sub: tax ? `incl. ${fmtNum(tax)}% tax` : undefined, key: 'pay' },
              { label: 'You save', value: m(saved, 2), key: 'save', tone: 'good' },
              { label: 'Total discount', value: pct(saved / s.price, 1), sub: extra ? `not ${fmtNum((first / s.price) * 100 + extra)}%: the extra applies to the lower price` : undefined, key: 'effective' },
            ]}
          />
          <Rows
            rows={[
              ['Price', m(s.price, 2), 'price'],
              [s.offIn === 'pct' ? `${fmtNum(s.off)}% off` : 'Discount', `−${m(first, 2)}`, 'first'],
              ...(extra ? ([[`Extra ${fmtNum(extra)}% off`, `−${m(afterFirst - afterExtra, 2)}`, 'extra']] as [string, string, string][]) : []),
              ...(tax ? ([[`Tax ${fmtNum(tax)}%`, `+${m(pay - afterExtra, 2)}`, 'tax']] as [string, string, string][]) : []),
              ['You pay', m(pay, 2), 'final'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
