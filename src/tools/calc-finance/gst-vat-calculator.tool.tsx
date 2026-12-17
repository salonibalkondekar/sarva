import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';
import { ok, useMoney } from './common.tsx';

type Region = 'gst' | 'vat' | 'sales';

interface S {
  region: Region;
  amount: number;
  rate: number;
  way: 'add' | 'remove';
  supply: 'intra' | 'inter';
}

// India's GST slabs since 22 Sep 2025 (5%, 18% and 40%), plus 3% for gold and silver. Any other rate can be typed.
const RATES: Record<Region, number[]> = { gst: [3, 5, 18, 40], vat: [5, 10, 20, 21], sales: [4, 6, 7.25, 8.875] };
const NAME: Record<Region, string> = { gst: 'GST', vat: 'VAT', sales: 'Sales tax' };

export default function GstVatCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('gst', { region: 'gst', amount: 10000, rate: 18, way: 'add', supply: 'intra' });
  const good = ok(s.amount, s.rate);
  const net = s.way === 'add' ? s.amount : s.amount / (1 + s.rate / 100);
  const tax = net * (s.rate / 100);
  const gross = net + tax;
  const tn = NAME[s.region];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => `Before ${tn}: ${m(net, 2)}\n${tn} ${fmtNum(s.rate)}%: ${m(tax, 2)}\nTotal: ${m(gross, 2)}`}
      panel={
        <>
          <Segmented label="Tax" name="region" value={s.region} onChange={(region) => set({ region, rate: region === 'gst' ? 18 : region === 'vat' ? 20 : 8.875 })} options={[{ value: 'gst', label: 'GST' }, { value: 'vat', label: 'VAT' }, { value: 'sales', label: 'Sales tax' }]} />
          <CurrencyPick value={cur} onChange={setCur} />
          {s.region === 'gst' && <Segmented label="Supply" name="supply" value={s.supply} onChange={(supply) => set({ supply })} options={[{ value: 'intra', label: 'Same state' }, { value: 'inter', label: 'Other state' }]} />}
        </>
      }
    >
      <div className="flex justify-start">
        <Segmented label="Direction" hideLabel name="way" value={s.way} onChange={(way) => set({ way })} options={[{ value: 'add', label: `Add ${tn}` }, { value: 'remove', label: `Take ${tn} out` }]} />
      </div>
      <Inputs cols={2}>
        <NumInput label={s.way === 'add' ? `Price before ${tn}` : `Price including ${tn}`} money={cur} value={s.amount} onChange={(amount) => set({ amount })} min={0} />
        <div className="flex flex-col gap-2">
          <NumInput label={`${tn} rate`} value={s.rate} onChange={(rate) => set({ rate })} unit="%" min={0} max={100} />
          <div className="flex flex-wrap gap-1.5">
            {RATES[s.region].map((v) => (
              <button key={v} type="button" aria-pressed={s.rate === v} className={`h-7 rounded-md border px-2 text-[12px] font-medium ${s.rate === v ? 'border-accent-strong bg-accent-soft' : 'border-line-strong bg-surface text-ink2'}`} onClick={() => set({ rate: v })}>
                {v}%
              </button>
            ))}
          </div>
        </div>
      </Inputs>
      {good && (
        <>
          <Stats
            items={[
              s.way === 'add' ? { label: `Price with ${tn}`, value: m(gross, 2), key: 'gross' } : { label: `Price before ${tn}`, value: m(net, 2), key: 'net' },
              { label: `${tn} amount`, value: m(tax, 2), key: 'tax' },
              s.way === 'add' ? { label: `Price before ${tn}`, value: m(net, 2), key: 'net' } : { label: `Price with ${tn}`, value: m(gross, 2), key: 'gross' },
            ]}
          />
          {s.region === 'gst' && (
            <Rows
              title="On the invoice"
              rows={
                s.supply === 'intra'
                  ? [
                      ['Taxable value', m(net, 2), 'taxable'],
                      [`CGST ${fmtNum(s.rate / 2)}%`, m(tax / 2, 2), 'cgst'],
                      [`SGST ${fmtNum(s.rate / 2)}%`, m(tax / 2, 2), 'sgst'],
                      ['Total', m(gross, 2), 'total'],
                    ]
                  : [
                      ['Taxable value', m(net, 2), 'taxable'],
                      [`IGST ${fmtNum(s.rate)}%`, m(tax, 2), 'igst'],
                      ['Total', m(gross, 2), 'total'],
                    ]
              }
            />
          )}
        </>
      )}
    </CalcLayout>
  );
}
