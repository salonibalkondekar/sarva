import { CalcLayout, CurrencyPick, Inputs, NumInput, Stats, useCurrency, useSaved } from '../../ui/calc/kit.tsx';
import { Icon } from '../../ui/fields.tsx';
import { fmtNum, money } from '../../lib/calc/format.ts';

interface Item {
  id: string;
  name: string;
  watts: number;
  hours: number;
  qty: number;
}
interface S {
  rate: number;
  days: number;
  items: Item[];
}

const PRESETS: [string, number, number][] = [
  ['Ceiling fan', 75, 10], ['LED bulb', 9, 6], ['Fridge', 150, 24], ['AC (1.5 ton)', 1500, 6], ['TV', 100, 4], ['Water heater', 2000, 1],
  ['Washing machine', 500, 1], ['Laptop', 60, 6], ['Wi-Fi router', 10, 24], ['Microwave', 1200, 0.3], ['Iron', 1000, 0.3], ['Desktop PC', 250, 5],
];

let nid = 0;
const mk = (name: string, watts: number, hours: number, qty = 1): Item => ({ id: `${Date.now().toString(36)}-${nid++}`, name, watts, hours, qty });

export default function ElectricityCostCalculator() {
  const [cur, setCur] = useCurrency();
  const [s, set, reset] = useSaved<S>('electricity', { rate: 8, days: 30, items: [mk('Ceiling fan', 75, 10, 3), mk('AC (1.5 ton)', 1500, 6), mk('Fridge', 150, 24)] });
  const days = Number.isFinite(s.days) && s.days > 0 ? s.days : 30;
  const kwhDay = (i: Item) => ((i.watts || 0) * (i.hours || 0) * (i.qty || 0)) / 1000;
  const total = s.items.reduce((a, i) => a + kwhDay(i), 0);
  const rate = Number.isFinite(s.rate) ? s.rate : 0;
  const upd = (id: string, p: Partial<Item>) => set({ items: s.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  const biggest = [...s.items].sort((a, b) => kwhDay(b) - kwhDay(a))[0];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => `${money(total * days * rate, cur, 0)} a month (${fmtNum(total * days, { places: 0 })} kWh)`}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <NumInput label="Days in a month" value={s.days} onChange={(d) => set({ days: d })} min={1} max={31} />
        </>
      }
    >
      <Inputs cols={1}>
        <NumInput label="Price per unit (kWh)" money={cur} value={s.rate} onChange={(r) => set({ rate: r })} min={0} hint="On your bill as the rate per unit" />
      </Inputs>
      <section className="card overflow-x-auto" data-items>
        <table className="w-full min-w-[560px] border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-[12.5px] text-ink2">
              <th className="px-3 py-2 font-medium">Appliance</th>
              <th className="w-24 px-1 py-2 font-medium">Watts</th>
              <th className="w-28 px-1 py-2 font-medium whitespace-nowrap">Hours a day</th>
              <th className="w-20 px-1 py-2 font-medium whitespace-nowrap">Count</th>
              <th className="w-28 px-2 py-2 text-right font-medium">A month</th>
              <th className="w-9" />
            </tr>
          </thead>
          <tbody>
            {s.items.map((i) => (
              <tr key={i.id} className="border-b border-line last:border-0" data-item={i.name}>
                <td className="px-2 py-1.5">
                  <input className="field h-8 w-full min-w-0" value={i.name} aria-label="Appliance" onChange={(e) => upd(i.id, { name: e.target.value })} />
                </td>
                <td className="px-1 py-1.5">
                  <input className="field h-8 w-full tabular-nums" inputMode="decimal" value={Number.isFinite(i.watts) ? i.watts : ''} aria-label={`${i.name} watts`} onChange={(e) => upd(i.id, { watts: Number(e.target.value) })} />
                </td>
                <td className="px-1 py-1.5">
                  <input className="field h-8 w-full tabular-nums" inputMode="decimal" value={Number.isFinite(i.hours) ? i.hours : ''} aria-label={`${i.name} hours a day`} onChange={(e) => upd(i.id, { hours: Math.min(24, Number(e.target.value)) })} />
                </td>
                <td className="px-1 py-1.5">
                  <input className="field h-8 w-full tabular-nums" inputMode="numeric" value={Number.isFinite(i.qty) ? i.qty : ''} aria-label={`${i.name} count`} onChange={(e) => upd(i.id, { qty: Number(e.target.value) })} />
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums" data-cost>
                  {money(kwhDay(i) * days * rate, cur, 0)}
                  <span className="block text-[11.5px] text-muted">{fmtNum(kwhDay(i) * days, { places: 1 })} kWh</span>
                </td>
                <td className="pr-1.5">
                  <button type="button" className="icon-quiet h-8 w-8" aria-label={`Remove ${i.name}`} onClick={() => set({ items: s.items.filter((x) => x.id !== i.id) })}>
                    <Icon d="M6 6l12 12M18 6L6 18" size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="flex flex-wrap gap-1.5" data-presets>
        <button type="button" className="h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink" onClick={() => set({ items: [...s.items, mk('Appliance', 100, 1)] })}>
          + Add a row
        </button>
        {PRESETS.map(([n, w, h]) => (
          <button key={n} type="button" className="h-8 rounded-lg border border-line-strong bg-surface px-2.5 text-[12.5px] font-medium text-ink2 hover:text-ink" onClick={() => set({ items: [...s.items, mk(n, w, h)] })}>
            + {n}
          </button>
        ))}
      </div>
      {s.items.length > 0 && (
        <Stats
          items={[
            { label: 'A month', value: money(total * days * rate, cur, 0), sub: `${fmtNum(total * days, { places: 0 })} units (kWh)`, key: 'month' },
            { label: 'A day', value: money(total * rate, cur, 2), sub: `${fmtNum(total, { places: 2 })} kWh`, key: 'day' },
            { label: 'A year', value: money(total * 365 * rate, cur, 0), sub: biggest && kwhDay(biggest) > 0 ? `Biggest: ${biggest.name}` : undefined, key: 'year' },
          ]}
        />
      )}
    </CalcLayout>
  );
}
