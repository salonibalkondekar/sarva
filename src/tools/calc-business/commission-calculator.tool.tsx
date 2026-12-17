import Segmented from '../../ui/Segmented.tsx';
import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { Icon } from '../../ui/fields.tsx';
import { ok, pct, useMoney } from './common.tsx';

interface Tier {
  upTo: number;
  rate: number;
}
interface S {
  mode: 'flat' | 'tiers';
  sales: number;
  rate: number;
  base: number;
  tiers: Tier[];
}

export function tiered(sales: number, tiers: Tier[]): { from: number; to: number; rate: number; amount: number }[] {
  const out: { from: number; to: number; rate: number; amount: number }[] = [];
  let from = 0;
  for (const t of tiers) {
    const to = Number.isFinite(t.upTo) && t.upTo > from ? t.upTo : Infinity;
    if (sales <= from) break;
    const part = Math.min(sales, to) - from;
    out.push({ from, to, rate: t.rate, amount: (part * (Number.isFinite(t.rate) ? t.rate : 0)) / 100 });
    from = to;
    if (to === Infinity) break;
  }
  return out;
}

export default function CommissionCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('commission', { mode: 'flat', sales: 500000, rate: 5, base: NaN, tiers: [{ upTo: 200000, rate: 3 }, { upTo: 500000, rate: 5 }, { upTo: NaN, rate: 8 }] });
  const slabs = s.mode === 'tiers' ? tiered(s.sales, s.tiers) : [];
  const commission = s.mode === 'flat' ? (s.sales * s.rate) / 100 : slabs.reduce((a, b) => a + b.amount, 0);
  const base = Number.isFinite(s.base) ? s.base : 0;
  const good = ok(s.sales, commission) && s.sales >= 0;
  const setTier = (i: number, p: Partial<Tier>) => set({ tiers: s.tiers.map((t, j) => (j === i ? { ...t, ...p } : t)) });
  return (
    <CalcLayout onReset={reset} copy={() => (good ? m(commission, 2) : '')} panel={<><CurrencyPick value={cur} onChange={setCur} /><NumInput label="Base pay" money={cur} value={s.base} onChange={(b) => set({ base: b })} min={0} placeholder="Optional" /></>}>
      <Segmented label="Commission" hideLabel name="cm-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'flat', label: 'One rate' }, { value: 'tiers', label: 'Slabs' }]} />
      <Inputs cols={2}>
        <NumInput label="Sales" money={cur} value={s.sales} onChange={(sales) => set({ sales })} min={0} />
        {s.mode === 'flat' && <NumInput label="Commission rate" unit="%" value={s.rate} onChange={(rate) => set({ rate })} min={0} />}
      </Inputs>
      {s.mode === 'tiers' && (
        <section className="card flex flex-col gap-2 p-3.5" data-tiers>
          {s.tiers.map((t, i) => {
            const from = i === 0 ? 0 : s.tiers[i - 1].upTo;
            const last = i === s.tiers.length - 1;
            return (
              <div key={i} className="flex items-end gap-2" data-tier={i + 1}>
                <span className="w-28 flex-none pb-2 text-[13px] text-ink2">{i === 0 ? 'From 0' : `Above ${m(from)}`}</span>
                {last ? <span className="flex-1 pb-2 text-[13px] text-muted">and up</span> : <NumInput label={`Slab ${i + 1} up to`} money={cur} value={t.upTo} onChange={(upTo) => setTier(i, { upTo })} min={0} />}
                <NumInput label={`Slab ${i + 1} rate`} unit="%" value={t.rate} onChange={(rate) => setTier(i, { rate })} min={0} />
                <button type="button" className="icon-quiet mb-0.5 h-8 w-8 flex-none disabled:opacity-30" aria-label={`Remove slab ${i + 1}`} disabled={s.tiers.length < 2} onClick={() => set({ tiers: s.tiers.filter((_, j) => j !== i).map((x, j, a) => (j === a.length - 1 ? { ...x, upTo: NaN } : x)) })}>
                  <Icon d="M6 6l12 12M18 6L6 18" size={14} />
                </button>
              </div>
            );
          })}
          <div>
            <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink2 hover:text-ink" onClick={() => {
              const t = [...s.tiers];
              const prev = t.length > 1 ? t[t.length - 2].upTo : 0;
              t[t.length - 1] = { ...t[t.length - 1], upTo: (Number.isFinite(prev) ? prev : 0) + 100000 };
              t.push({ upTo: NaN, rate: (t[t.length - 1].rate ?? 0) + 2 });
              set({ tiers: t });
            }}>
              <Icon d="M12 5v14M5 12h14" size={14} /> Add a slab
            </button>
          </div>
        </section>
      )}
      {good && (
        <>
          <Answer label="Commission" value={m(commission, 2)} sub={`${pct(commission / s.sales)} of sales overall`} copy={m(commission, 2)} />
          {base > 0 && <Stats items={[{ label: 'Base pay', value: m(base, 2), key: 'base' }, { label: 'Commission', value: m(commission, 2), key: 'comm' }, { label: 'Total pay', value: m(base + commission, 2), key: 'total' }]} />}
          {s.mode === 'tiers' && slabs.length > 0 && <Rows title="Slab by slab" rows={slabs.map((x, i) => [`${m(x.from)} – ${x.to === Infinity ? 'and up' : m(x.to)} at ${x.rate}%`, m(x.amount, 2), `slab-${i + 1}`])} />}
        </>
      )}
    </CalcLayout>
  );
}
