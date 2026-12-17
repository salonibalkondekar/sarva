import Segmented from '../../ui/Segmented.tsx';
import { StackChart } from '../../ui/calc/chart.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Schedule, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { amortize, byYear } from '../../lib/calc/finance.ts';
import { ok, pct, useMoney } from './common.tsx';

interface S {
  amount: number;
  rate: number;
  term: number;
  termIn: 'years' | 'months';
  extra: number;
  first: string;
  view: 'year' | 'month';
  // mortgage
  price: number;
  down: number;
  downIn: 'pct' | 'amount';
  tax: number;
  insurance: number;
  fees: number;
}

const nextMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const DEFAULTS: Record<string, Partial<S>> = {
  'loan-calculator': { amount: 25000, rate: 7, term: 5 },
  'emi-calculator': { amount: 1000000, rate: 8.5, term: 20 },
  'mortgage-calculator': { rate: 6.5, term: 30 },
};

export default function LoanCalculator({ slug = 'loan-calculator' }: { slug?: string }) {
  const mortgage = slug === 'mortgage-calculator';
  const emiWord = slug === 'emi-calculator' ? 'EMI' : 'Monthly payment';
  const { cur, setCur, m, short } = useMoney();
  const [s, set, reset] = useSaved<S>(`loan:${slug}`, {
    amount: 25000,
    rate: 7,
    term: 5,
    termIn: 'years',
    extra: 0,
    first: nextMonth(),
    view: 'year',
    price: 400000,
    down: 20,
    downIn: 'pct',
    tax: 0,
    insurance: 0,
    fees: 0,
    ...DEFAULTS[slug],
  });
  const downAmount = s.downIn === 'pct' ? (s.price * s.down) / 100 : s.down;
  const principal = mortgage ? s.price - downAmount : s.amount;
  const months = Math.round(s.termIn === 'years' ? s.term * 12 : s.term);
  const good = ok(principal, s.rate, months) && principal > 0 && months > 0;
  const plan = good ? amortize(principal, s.rate / 100, months) : null;
  const extra = Number.isFinite(s.extra) && s.extra > 0 ? s.extra : 0;
  const withExtra = good && extra ? amortize(principal, s.rate / 100, months, extra) : null;
  const used = withExtra ?? plan;
  const monthlyCosts = mortgage ? (s.tax || 0) / 12 + (s.insurance || 0) / 12 + (s.fees || 0) : 0;

  const [fy, fm] = s.first.split('-').map(Number);
  const dateOf = (month: number) => {
    if (!fy || !fm) return '';
    const d = new Date(fy, fm - 1 + month - 1, 1);
    return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  };
  const years = used ? byYear(used.rows) : [];
  const totalPaid = used ? used.rows.reduce((a, r) => a + r.payment + r.extra, 0) : 0;

  return (
    <CalcLayout
      onReset={reset}
      copy={() => (plan ? `${emiWord}: ${m(plan.emi + monthlyCosts, 2)}\nTotal interest: ${m(used!.interest, 2)}\nTotal paid: ${m(totalPaid, 2)}` : '')}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          {!mortgage && <Segmented label="Term in" name="termIn" value={s.termIn} onChange={(termIn) => set({ termIn, term: termIn === 'months' ? s.term * 12 : Math.round((s.term / 12) * 100) / 100 })} options={[{ value: 'years', label: 'Years' }, { value: 'months', label: 'Months' }]} />}
          {mortgage && <Segmented label="Down payment as" name="downIn" value={s.downIn} onChange={(downIn) => set({ downIn, down: downIn === 'amount' ? Math.round(downAmount) : Math.round((downAmount / s.price) * 1000) / 10 })} options={[{ value: 'pct', label: '% of price' }, { value: 'amount', label: 'Amount' }]} />}
          <NumInput label="Pay extra each month" money={cur} value={s.extra} onChange={(e) => set({ extra: e })} min={0} placeholder="0" hint="Goes straight to the balance" />
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            <label htmlFor="first">First payment</label>
            <input id="first" type="month" className="field" value={s.first} onChange={(e) => set({ first: e.target.value })} />
          </div>
        </>
      }
    >
      <Inputs cols={mortgage ? 4 : 3}>
        {mortgage ? (
          <>
            <NumInput label="Home price" money={cur} value={s.price} onChange={(price) => set({ price })} min={0} />
            <NumInput label="Down payment" money={s.downIn === 'amount' ? cur : undefined} unit={s.downIn === 'pct' ? '%' : undefined} value={s.down} onChange={(down) => set({ down })} min={0} max={s.downIn === 'pct' ? 100 : undefined} hint={s.downIn === 'pct' && Number.isFinite(downAmount) ? m(downAmount) : undefined} />
          </>
        ) : (
          <NumInput label="Loan amount" money={cur} value={s.amount} onChange={(amount) => set({ amount })} min={0} />
        )}
        <NumInput label="Interest rate" value={s.rate} onChange={(rate) => set({ rate })} unit="% a year" min={0} max={100} />
        <NumInput label={mortgage ? 'Term' : 'Term'} value={s.term} onChange={(term) => set({ term })} unit={mortgage || s.termIn === 'years' ? 'years' : 'months'} min={0} max={mortgage || s.termIn === 'years' ? 50 : 600} />
        {mortgage && (
          <>
            <NumInput label="Property tax" money={cur} unit="/ year" value={s.tax} onChange={(tax) => set({ tax })} min={0} placeholder="0" />
            <NumInput label="Home insurance" money={cur} unit="/ year" value={s.insurance} onChange={(insurance) => set({ insurance })} min={0} placeholder="0" />
            <NumInput label="HOA or maintenance" money={cur} unit="/ month" value={s.fees} onChange={(fees) => set({ fees })} min={0} placeholder="0" />
          </>
        )}
      </Inputs>
      {mortgage && good && <p className="m-0 text-[13px] text-ink2" data-borrow>You borrow {m(principal)}.</p>}
      {plan && used && (
        <>
          <Stats
            items={[
              { label: mortgage ? 'Monthly payment' : emiWord, value: m(plan.emi + monthlyCosts + extra, 2), sub: mortgage && monthlyCosts ? `${m(plan.emi, 2)} loan + ${m(monthlyCosts, 2)} tax, insurance, fees` : extra ? `${m(plan.emi, 2)} + ${m(extra)} extra` : undefined, key: 'emi' },
              { label: 'Total interest', value: m(used.interest), sub: `${pct(used.interest / totalPaid, 0)} of what you pay`, key: 'interest' },
              { label: 'Total paid', value: m(totalPaid), key: 'total' },
              { label: 'Paid off', value: dateOf(used.rows.length) || `${used.rows.length} months`, sub: `${Math.floor(used.rows.length / 12)} yr ${used.rows.length % 12} mo`, key: 'payoff' },
            ]}
          />
          {withExtra && (
            <p className="m-0 rounded-xl bg-accent-soft p-3 text-[14px] text-ink" data-saving>
              Paying {m(extra)} extra a month clears the loan <strong>{months - withExtra.rows.length} months sooner</strong> and saves <strong>{m(plan.interest - withExtra.interest)}</strong> in interest.
            </p>
          )}
          <StackChart title="Where each year’s payments go" series={[{ name: 'Principal', slot: 1 }, { name: 'Interest', slot: 2 }]} data={years.map((y) => ({ label: String(y.year), values: [y.principal + y.extra, y.interest] }))} fmt={(v) => m(v)} short={short} />
          <Schedule
            title="Repayment schedule"
            right={<Segmented label="Schedule by" hideLabel name="view" value={s.view} onChange={(view) => set({ view })} options={[{ value: 'year', label: 'Yearly' }, { value: 'month', label: 'Monthly' }]} />}
            head={s.view === 'year' ? ['Year', 'Principal', 'Interest', ...(extra ? ['Extra'] : []), 'Balance'] : ['Month', 'Payment', 'Principal', 'Interest', ...(extra ? ['Extra'] : []), 'Balance']}
            rows={
              s.view === 'year'
                ? years.map((y) => [`${y.year}${fy ? ` · ${new Date(fy, fm - 1 + (y.year - 1) * 12, 1).getFullYear()}` : ''}`, m(y.principal), m(y.interest), ...(extra ? [m(y.extra)] : []), m(y.balance)])
                : used.rows.map((r) => [`${r.month}${fy ? ` · ${dateOf(r.month)}` : ''}`, m(r.payment + r.extra, 2), m(r.principal, 2), m(r.interest, 2), ...(extra ? [m(r.extra, 2)] : []), m(r.balance, 2)])
            }
            csv={() => used.rows.map((r) => [r.month, dateOf(r.month), (r.payment + r.extra).toFixed(2), r.principal.toFixed(2), r.interest.toFixed(2), r.extra.toFixed(2), r.balance.toFixed(2)])}
            csvHead={['Month', 'Date', 'Payment', 'Principal', 'Interest', 'Extra', 'Balance']}
            name={`${slug.replace('-calculator', '')}-schedule.csv`}
          />
        </>
      )}
    </CalcLayout>
  );
}
