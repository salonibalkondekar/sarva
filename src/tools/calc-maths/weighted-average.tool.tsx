import { Icon, icons } from '../../ui/fields.tsx';
import { CalcLayout, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { readNumber } from '../../lib/calc/expr.ts';
import { fmtNum } from '../../lib/calc/format.ts';

interface Row {
  name: string;
  value: string;
  weight: string;
}
interface S {
  rows: Row[];
}

const f = (v: number) => fmtNum(v, { sig: 10 });

export default function WeightedAverage() {
  const [s, set, reset] = useSaved<S>('weighted', {
    rows: [
      { name: 'Coursework', value: '78', weight: '30' },
      { name: 'Midterm', value: '65', weight: '20' },
      { name: 'Final exam', value: '84', weight: '50' },
    ],
  });
  const read = s.rows.map((r) => ({ v: readNumber(r.value), w: readNumber(r.weight) }));
  const used = read.filter((r) => r.v !== undefined && r.w !== undefined && r.w >= 0) as { v: number; w: number }[];
  const W = used.reduce((a, r) => a + r.w, 0);
  const avg = W ? used.reduce((a, r) => a + r.v * r.w, 0) / W : NaN;
  const plain = used.length ? used.reduce((a, r) => a + r.v, 0) / used.length : NaN;
  const setRow = (i: number, p: Partial<Row>) => set({ rows: s.rows.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  return (
    <CalcLayout onReset={reset} copy={() => (Number.isFinite(avg) ? f(avg) : '')}>
      <section className="card overflow-hidden" data-rows-in>
        <div className="grid grid-cols-[1.4fr_1fr_1fr_auto] gap-2 border-b border-line px-3.5 py-2 text-[12px] font-semibold text-ink2">
          <span>Item</span>
          <span>Value</span>
          <span>Weight</span>
          <span className="w-8" />
        </div>
        {s.rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1.4fr_1fr_1fr_auto] items-center gap-2 border-b border-line px-3.5 py-1.5">
            <input className="field" aria-label={`Item ${i + 1}`} value={r.name} placeholder={`Item ${i + 1}`} onChange={(e) => setRow(i, { name: e.target.value })} />
            <input className={`field tabular-nums ${r.value.trim() && read[i].v === undefined ? 'border-danger' : ''}`} aria-label={`Value ${i + 1}`} inputMode="decimal" value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} />
            <input className={`field tabular-nums ${r.weight.trim() && read[i].w === undefined ? 'border-danger' : ''}`} aria-label={`Weight ${i + 1}`} inputMode="decimal" value={r.weight} onChange={(e) => setRow(i, { weight: e.target.value })} />
            <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove item ${i + 1}`} disabled={s.rows.length <= 1} onClick={() => set({ rows: s.rows.filter((_, j) => j !== i) })}>
              <Icon d={icons.x} size={14} />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost m-2.5" onClick={() => set({ rows: [...s.rows, { name: '', value: '', weight: '' }] })}>
          <Icon d={icons.plus} />
          Add a row
        </button>
      </section>
      {Number.isFinite(avg) && (
        <Stats
          items={[
            { label: 'Weighted average', value: f(avg), key: 'avg' },
            { label: 'Weights add up to', value: f(W), sub: Math.abs(W - 100) < 1e-9 ? 'exactly 100%' : 'they don’t have to make 100', key: 'total' },
            { label: 'Plain average', value: f(plain), sub: 'ignoring the weights', key: 'plain' },
          ]}
        />
      )}
    </CalcLayout>
  );
}
