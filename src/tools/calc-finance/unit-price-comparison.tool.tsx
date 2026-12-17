import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { CalcLayout, CurrencyPick, useSaved } from '../../ui/calc/kit.tsx';
import { readAmount, readNumber } from '../../lib/calc/expr.ts';
import { fmtNum } from '../../lib/calc/format.ts';
import { useMoney } from './common.tsx';

interface Item {
  name: string;
  price: string;
  size: string;
}

interface S {
  items: Item[];
  per: string;
}

type Dim = 'weight' | 'volume' | 'count' | 'length';
const UNITS: Record<string, [Dim, number]> = {
  mg: ['weight', 0.001], g: ['weight', 1], gm: ['weight', 1], gram: ['weight', 1], grams: ['weight', 1], kg: ['weight', 1000], kgs: ['weight', 1000], oz: ['weight', 28.349523125], lb: ['weight', 453.59237], lbs: ['weight', 453.59237],
  ml: ['volume', 1], cl: ['volume', 10], l: ['volume', 1000], ltr: ['volume', 1000], litre: ['volume', 1000], liter: ['volume', 1000], 'fl oz': ['volume', 29.5735295625], floz: ['volume', 29.5735295625], gal: ['volume', 3785.411784], pt: ['volume', 473.176473],
  pc: ['count', 1], pcs: ['count', 1], piece: ['count', 1], pieces: ['count', 1], each: ['count', 1], x: ['count', 1], pack: ['count', 1], rolls: ['count', 1], roll: ['count', 1], sheets: ['count', 1], tablets: ['count', 1], count: ['count', 1], '': ['count', 1],
  m: ['length', 100], cm: ['length', 1], ft: ['length', 30.48],
};

const PER: Record<Dim, { value: string; label: string; f: number }[]> = {
  weight: [{ value: '100g', label: '100 g', f: 100 }, { value: 'kg', label: '1 kg', f: 1000 }, { value: 'lb', label: '1 lb', f: 453.59237 }, { value: 'oz', label: '1 oz', f: 28.349523125 }],
  volume: [{ value: '100ml', label: '100 mL', f: 100 }, { value: 'l', label: '1 L', f: 1000 }, { value: 'floz', label: '1 fl oz', f: 29.5735295625 }],
  count: [{ value: '1', label: '1 each', f: 1 }, { value: '10', label: '10', f: 10 }, { value: '100', label: '100', f: 100 }],
  length: [{ value: 'm', label: '1 m', f: 100 }, { value: 'ft', label: '1 ft', f: 30.48 }],
};

/** "500 g", "1.5kg", "6 x 330 ml", "2 lb 4 oz" not supported; "12" means 12 pieces. */
function readSize(text: string): { dim: Dim; amount: number } | undefined {
  const s = text.trim().toLowerCase();
  if (!s) return undefined;
  const multi = /^(\d+(?:\.\d+)?)\s*[x×*]\s*(.+)$/.exec(s);
  if (multi) {
    const inner = readSize(multi[2]);
    return inner ? { dim: inner.dim, amount: inner.amount * Number(multi[1]) } : undefined;
  }
  const m = /^(\d[\d,]*(?:\.\d+)?|\.\d+)\s*([a-z ]*?)\.?$/.exec(s);
  if (!m) return undefined;
  const u = UNITS[m[2].trim()];
  const n = readNumber(m[1]);
  if (!u || n === undefined || n <= 0) return undefined;
  return { dim: u[0], amount: n * u[1] };
}

export default function UnitPriceComparison() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('unitprice', {
    items: [
      { name: 'Small pack', price: '95', size: '400 g' },
      { name: 'Big pack', price: '210', size: '1 kg' },
      { name: 'Twin pack', price: '180', size: '2 x 450 g' },
    ],
    per: '',
  });
  const read = s.items.map((it) => ({ price: readAmount(it.price), size: readSize(it.size) }));
  const dims = read.map((r) => r.size?.dim).filter(Boolean) as Dim[];
  const dim: Dim = dims[0] ?? 'weight';
  const mixed = dims.some((d) => d !== dim);
  const per = PER[dim].find((p) => p.value === s.per) ?? PER[dim][0];
  const unit = read.map((r) => (r.price !== undefined && r.size && r.size.dim === dim ? (r.price / r.size.amount) * per.f : undefined));
  const valid = unit.filter((u): u is number => u !== undefined);
  const best = valid.length ? Math.min(...valid) : undefined;
  const setItem = (i: number, p: Partial<Item>) => set({ items: s.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  return (
    <CalcLayout
      onReset={reset}
      copy={() => s.items.map((it, i) => `${it.name || `Item ${i + 1}`}: ${unit[i] !== undefined ? `${m(unit[i]!, 2)} per ${per.label}` : '—'}`).join('\n')}
      copyLabel="Copy comparison"
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <Segmented label="Show price per" name="per" value={per.value} onChange={(p) => set({ per: p })} options={PER[dim].map(({ value, label }) => ({ value, label }))} columns={PER[dim].length > 3 ? 2 : PER[dim].length} />
        </>
      }
    >
      <section className="card overflow-hidden" data-items>
        <div className="grid grid-cols-[1.3fr_1fr_1fr_1.2fr_auto] gap-2 border-b border-line px-3.5 py-2 text-[12px] font-semibold text-ink2">
          <span>Item</span>
          <span>Price</span>
          <span>Size</span>
          <span className="text-right">Per {per.label}</span>
          <span className="w-8" />
        </div>
        {s.items.map((it, i) => {
          const u = unit[i];
          const isBest = u !== undefined && best !== undefined && Math.abs(u - best) < 1e-9 && valid.length > 1;
          const sizeBad = it.size.trim() && !read[i].size;
          return (
            <div key={i} className={`grid grid-cols-[1.3fr_1fr_1fr_1.2fr_auto] items-center gap-2 border-b border-line px-3.5 py-1.5 ${isBest ? 'bg-accent-soft/60' : ''}`} data-item={i} data-best={isBest || undefined}>
              <input className="field" aria-label={`Item ${i + 1}`} value={it.name} placeholder={`Item ${i + 1}`} onChange={(e) => setItem(i, { name: e.target.value })} />
              <input className="field tabular-nums" aria-label={`Price ${i + 1}`} inputMode="decimal" value={it.price} placeholder="0" onChange={(e) => setItem(i, { price: e.target.value })} />
              <input className={`field ${sizeBad || (read[i].size && read[i].size!.dim !== dim) ? 'border-danger' : ''}`} aria-label={`Size ${i + 1}`} value={it.size} placeholder="500 g" onChange={(e) => setItem(i, { size: e.target.value })} />
              <span className="flex flex-col items-end text-right" data-unit-price>
                <span className="font-semibold tabular-nums">{u !== undefined ? m(u, 2) : '—'}</span>
                {isBest ? <span className="text-[11px] font-semibold text-accent-strong">Best value</span> : u !== undefined && best !== undefined && valid.length > 1 && <span className="text-[11px] text-muted">{fmtNum(((u - best) / best) * 100, { places: 0 })}% dearer</span>}
              </span>
              <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove item ${i + 1}`} disabled={s.items.length <= 1} onClick={() => set({ items: s.items.filter((_, j) => j !== i) })}>
                <Icon d={icons.x} size={14} />
              </button>
            </div>
          );
        })}
        <button type="button" className="btn btn-ghost m-2.5" onClick={() => set({ items: [...s.items, { name: '', price: '', size: '' }] })}>
          <Icon d={icons.plus} />
          Add an item
        </button>
      </section>
      <p className="m-0 text-[12px] text-muted">Sizes like 500 g, 1.5 kg, 2 x 450 g, 750 ml, 1 L, 16 oz or 24 (pieces).</p>
      {mixed && <p role="alert" className="m-0 text-[13px] font-medium text-danger">Some sizes are a different kind (weight and volume can’t be compared).</p>}
    </CalcLayout>
  );
}
