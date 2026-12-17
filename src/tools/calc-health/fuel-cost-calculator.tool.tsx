import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, useCurrency, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { fmtNum, money } from '../../lib/calc/format.ts';

type Eff = 'kmpl' | 'l100' | 'mpgus' | 'mpguk';
interface S {
  dist: number;
  distUnit: 'km' | 'mi';
  eff: number;
  effUnit: Eff;
  price: number;
  priceUnit: 'l' | 'galus' | 'galuk';
  back: boolean;
  people: number;
}

const L_PER = { l: 1, galus: 3.785411784, galuk: 4.54609 };
const KM_PER_MI = 1.609344;

/** Litres used for a distance in km. */
export function litres(km: number, eff: number, unit: Eff): number {
  if (unit === 'kmpl') return km / eff;
  if (unit === 'l100') return (km * eff) / 100;
  const miles = km / KM_PER_MI;
  return (miles / eff) * (unit === 'mpgus' ? L_PER.galus : L_PER.galuk);
}

export default function FuelCostCalculator() {
  const [cur, setCur] = useCurrency();
  const [s, set, reset] = useSaved<S>('fuel', { dist: 250, distUnit: 'km', eff: 15, effUnit: 'kmpl', price: 105, priceUnit: 'l', back: false, people: 1 });
  const km = (s.distUnit === 'km' ? s.dist : s.dist * KM_PER_MI) * (s.back ? 2 : 1);
  const ok = km > 0 && s.eff > 0 && s.price >= 0;
  const L = ok ? litres(km, s.eff, s.effUnit) : NaN;
  const pricePerL = s.price / L_PER[s.priceUnit];
  const cost = L * pricePerL;
  const people = Number.isFinite(s.people) && s.people >= 1 ? Math.round(s.people) : 1;
  const per = s.distUnit === 'km' ? km : km / KM_PER_MI;
  const fuelUnitLabel = s.priceUnit === 'l' ? 'litres' : 'gallons';
  const fuelAmount = L / L_PER[s.priceUnit];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (ok ? money(cost, cur, 2) : '')}
      panel={
        <>
          <CurrencyPick value={cur} onChange={setCur} />
          <Segmented label="Distance in" name="fuel-dist" value={s.distUnit} onChange={(distUnit) => set({ distUnit })} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'miles' }]} />
          <Segmented label="Fuel economy as" name="fuel-eff" value={s.effUnit} onChange={(effUnit) => set({ effUnit })} columns={2} options={[{ value: 'kmpl', label: 'km per litre' }, { value: 'l100', label: 'L per 100 km' }, { value: 'mpgus', label: 'mpg (US)' }, { value: 'mpguk', label: 'mpg (UK)' }]} />
          <Segmented label="Price per" name="fuel-price" value={s.priceUnit} onChange={(priceUnit) => set({ priceUnit })} options={[{ value: 'l', label: 'Litre' }, { value: 'galus', label: 'US gal' }, { value: 'galuk', label: 'UK gal' }]} />
        </>
      }
    >
      <Inputs cols={3}>
        <NumInput label="Distance" value={s.dist} onChange={(dist) => set({ dist })} unit={s.distUnit} min={0} />
        <NumInput label="Fuel economy" value={s.eff} onChange={(eff) => set({ eff })} unit={{ kmpl: 'km/L', l100: 'L/100 km', mpgus: 'mpg', mpguk: 'mpg' }[s.effUnit]} min={0} />
        <NumInput label="Fuel price" money={cur} value={s.price} onChange={(price) => set({ price })} unit={`/ ${{ l: 'L', galus: 'gal', galuk: 'gal' }[s.priceUnit]}`} min={0} />
        <NumInput label="People sharing" value={s.people} onChange={(p) => set({ people: p })} integer min={1} max={100} />
        <div className="flex items-end pb-2">
          <Check label="Return trip (double it)" checked={s.back} onChange={(back) => set({ back })} />
        </div>
      </Inputs>
      {ok && (
        <>
          <Answer label={`Fuel for ${fmtNum(per, { places: per < 100 ? 1 : 0 })} ${s.distUnit}`} value={money(cost, cur, 2)} sub={`${fmtNum(fuelAmount, { places: 1 })} ${fuelUnitLabel} of fuel`} copy={money(cost, cur, 2)} />
          <Rows
            rows={[
              ...(people > 1 ? ([[`Each of ${people} pays`, money(cost / people, cur, 2), 'each']] as [string, string, string][]) : []),
              [`Per ${s.distUnit === 'km' ? 'km' : 'mile'}`, money(cost / per, cur, 2), 'per'],
              [`Per 100 ${s.distUnit}`, money((cost / per) * 100, cur, 2), 'per100'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
