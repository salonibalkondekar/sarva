import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { readAmount } from '../../lib/calc/expr.ts';
import { fmtNum } from '../../lib/calc/format.ts';
import { ok, useMoney } from './common.tsx';

interface Person {
  name: string;
  own: string;
}

interface S {
  mode: 'equal' | 'items';
  total: number;
  people: number;
  tax: number;
  tip: number;
  list: Person[];
  round: number;
}

/** Shares rounded up to `step`, so the bill is always covered; the leftover is shown. */
const up = (v: number, step: number) => (step ? Math.ceil(v / step - 1e-9) * step : v);

export default function SplitBillCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('split', {
    mode: 'equal',
    total: 3600,
    people: 4,
    tax: 5,
    tip: 10,
    list: [
      { name: 'Asha', own: '850' },
      { name: 'Ben', own: '1200' },
      { name: 'Chen', own: '640' },
    ],
    round: 0,
  });
  const tax = Number.isFinite(s.tax) ? s.tax : 0;
  const tip = Number.isFinite(s.tip) ? s.tip : 0;
  const factor = (1 + tax / 100) * (1 + tip / 100);

  let shares: { name: string; base: number; extra: number; pays: number }[] = [];
  let subtotal = 0;
  if (s.mode === 'equal' && ok(s.total, s.people) && s.people >= 1) {
    subtotal = s.total;
    const each = (s.total * factor) / s.people;
    shares = Array.from({ length: s.people }, (_, i) => ({ name: `Person ${i + 1}`, base: s.total / s.people, extra: each - s.total / s.people, pays: up(each, s.round) }));
  } else if (s.mode === 'items') {
    const own = s.list.map((p) => readAmount(p.own) ?? 0);
    subtotal = own.reduce((a, b) => a + b, 0);
    shares = s.list.map((p, i) => ({ name: p.name || `Person ${i + 1}`, base: own[i], extra: own[i] * (factor - 1), pays: up(own[i] * factor, s.round) }));
  }
  const grand = subtotal * factor;
  const collected = shares.reduce((a, b) => a + b.pays, 0);
  const left = collected - grand;
  const places = s.round ? 0 : 2;
  const summary = () => [...shares.map((p) => `${p.name}: ${m(p.pays, places)}`), `Total: ${m(grand, 2)}`].join('\n');
  const setPerson = (i: number, p: Partial<Person>) => set({ list: s.list.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  return (
    <CalcLayout
      onReset={reset}
      copy={summary}
      copyLabel="Copy who pays what"
      panel={
        <>
          <Segmented label="Split" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'equal', label: 'Equally' }, { value: 'items', label: 'By what each had' }]} />
          <CurrencyPick value={cur} onChange={setCur} />
          <Segmented label="Round each share up to" name="round" value={s.round} onChange={(round) => set({ round })} options={[{ value: 0, label: 'No' }, { value: 1, label: '1' }, { value: 10, label: '10' }, { value: 50, label: '50' }]} />
        </>
      }
    >
      <Inputs cols={4}>
        {s.mode === 'equal' && <NumInput label="Bill before tax and tip" money={cur} value={s.total} onChange={(total) => set({ total })} min={0} />}
        {s.mode === 'equal' && <NumInput label="People" value={s.people} onChange={(people) => set({ people })} min={1} max={500} integer />}
        <NumInput label="Tax" value={s.tax} onChange={(t) => set({ tax: t })} unit="%" min={0} max={100} placeholder="0" />
        <NumInput label="Tip or service" value={s.tip} onChange={(t) => set({ tip: t })} unit="%" min={0} max={100} placeholder="0" />
      </Inputs>
      {s.mode === 'items' && (
        <section className="card overflow-hidden" data-people>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 border-b border-line px-3.5 py-2 text-[12px] font-semibold text-ink2">
            <span>Name</span>
            <span>What they had</span>
            <span className="w-8" />
          </div>
          {s.list.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 border-b border-line px-3.5 py-1.5" data-person={i}>
              <input className="field" aria-label={`Name ${i + 1}`} value={p.name} placeholder={`Person ${i + 1}`} onChange={(e) => setPerson(i, { name: e.target.value })} />
              <input className="field tabular-nums" aria-label={`Amount ${i + 1}`} inputMode="decimal" value={p.own} placeholder="0" onChange={(e) => setPerson(i, { own: e.target.value })} />
              <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove ${p.name || `person ${i + 1}`}`} disabled={s.list.length <= 1} onClick={() => set({ list: s.list.filter((_, j) => j !== i) })}>
                <Icon d={icons.x} size={14} />
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost m-2.5" onClick={() => set({ list: [...s.list, { name: '', own: '' }] })}>
            <Icon d={icons.plus} />
            Add a person
          </button>
        </section>
      )}
      {grand > 0 && (
        <>
          <Stats
            items={[
              s.mode === 'equal' ? { label: 'Each person pays', value: m(shares[0]?.pays ?? 0, places), key: 'each' } : { label: 'Bill with tax and tip', value: m(grand, 2), key: 'grand' },
              ...(s.mode === 'equal' ? [{ label: 'Bill with tax and tip', value: m(grand, 2), key: 'grand' }] : []),
              { label: 'Tax and tip', value: m(grand - subtotal, 2), key: 'extras' },
            ]}
          />
          {s.mode === 'items' && (
            <section className="card divide-y divide-line overflow-hidden" data-shares>
              {shares.map((p, i) => (
                <div key={i} className="flex items-baseline gap-3 px-3.5 py-2 text-[14px]" data-share={p.name}>
                  <span className="mr-auto font-medium">{p.name}</span>
                  <span className="text-[12px] text-muted">{m(p.base, 2)} + {m(p.extra, 2)}</span>
                  <span className="w-28 text-right font-semibold tabular-nums">{m(p.pays, places)}</span>
                </div>
              ))}
            </section>
          )}
          {s.round > 0 && left > 0.004 && <p className="m-0 text-[13px] text-ink2" data-left>Rounding up collects {m(left, 2)} more than the bill ({fmtNum(left / Math.max(1, shares.length), { places: 2 })} each): leave it as extra tip or give it back.</p>}
        </>
      )}
    </CalcLayout>
  );
}
