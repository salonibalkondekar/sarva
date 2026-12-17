import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Schedule, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';
import { ok, useMoney } from './common.tsx';

interface S {
  bill: number;
  tip: number;
  people: number;
  round: 'none' | 'total' | 'each';
}

const CHOICES = [10, 12.5, 15, 18, 20, 25];

function work(bill: number, tipPct: number, people: number, round: S['round']) {
  let tip = (bill * tipPct) / 100;
  let total = bill + tip;
  let each = total / people;
  if (round === 'total') {
    total = Math.ceil(total);
    tip = total - bill;
    each = total / people;
  } else if (round === 'each') {
    each = Math.ceil(each);
    total = each * people;
    tip = total - bill;
  }
  return { tip, total, each };
}

export default function TipCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('tip', { bill: 2400, tip: 15, people: 2, round: 'none' });
  const good = ok(s.bill, s.tip, s.people) && s.people >= 1;
  const r = work(s.bill, s.tip, s.people, s.round);
  return (
    <CalcLayout
      onReset={reset}
      copy={() => `Tip ${m(r.tip, 2)} · Total ${m(r.total, 2)}${s.people > 1 ? ` · ${m(r.each, 2)} each` : ''}`}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <Segmented label="Round up" name="round" value={s.round} onChange={(round) => set({ round })} options={[{ value: 'none', label: 'No' }, { value: 'total', label: 'Total' }, { value: 'each', label: 'Each share' }]} />
        </>
      }
    >
      <Inputs>
        <NumInput label="Bill" money={cur} value={s.bill} onChange={(bill) => set({ bill })} min={0} />
        <div className="flex flex-col gap-2">
          <NumInput label="Tip" value={s.tip} onChange={(tip) => set({ tip })} unit="%" min={0} max={100} />
          <div className="flex flex-wrap gap-1.5">
            {CHOICES.map((v) => (
              <button key={v} type="button" aria-pressed={s.tip === v} className={`h-7 rounded-md border px-2 text-[12px] font-medium ${s.tip === v ? 'border-accent-strong bg-accent-soft' : 'border-line-strong bg-surface text-ink2'}`} onClick={() => set({ tip: v })}>
                {v}%
              </button>
            ))}
          </div>
        </div>
        <NumInput label="People" value={s.people} onChange={(people) => set({ people })} min={1} max={1000} integer />
      </Inputs>
      {good && (
        <>
          <Stats
            items={[
              ...(s.people > 1 ? [{ label: 'Each person pays', value: m(r.each, 2), key: 'each' }] : []),
              { label: 'Tip', value: m(r.tip, 2), sub: s.round !== 'none' ? `${fmtNum((r.tip / s.bill) * 100, { places: 1 })}% after rounding` : undefined, key: 'tip' },
              { label: 'Total', value: m(r.total, 2), key: 'total' },
            ]}
          />
          <Schedule
            title="Other tips"
            head={['Tip', 'Tip amount', 'Total', ...(s.people > 1 ? ['Each'] : [])]}
            rows={CHOICES.map((p) => {
              const x = work(s.bill, p, s.people, s.round);
              return [`${p}%`, m(x.tip, 2), m(x.total, 2), ...(s.people > 1 ? [m(x.each, 2)] : [])];
            })}
            csv={() => CHOICES.map((p) => {
              const x = work(s.bill, p, s.people, s.round);
              return [p, x.tip.toFixed(2), x.total.toFixed(2), x.each.toFixed(2)];
            })}
            csvHead={['Tip %', 'Tip', 'Total', 'Each']}
            name="tips.csv"
          />
        </>
      )}
    </CalcLayout>
  );
}
