import Segmented from '../../ui/Segmented.tsx';
import { Answer, CalcLayout, CurrencyPick, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { Problem, normCdf, num, ok, pct, useMoney } from './common.tsx';

interface S {
  mode: 'rate' | 'compare' | 'need';
  visitors: number;
  conversions: number;
  value: number;
  bVisitors: number;
  bConversions: number;
  target: number;
}

/** Two-proportion z-test. */
export function abTest(n1: number, c1: number, n2: number, c2: number) {
  const p1 = c1 / n1;
  const p2 = c2 / n2;
  const p = (c1 + c2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  const z = se ? (p2 - p1) / se : 0;
  return { p1, p2, lift: (p2 - p1) / p1, z, pValue: 2 * (1 - normCdf(Math.abs(z))) };
}

export default function ConversionRateCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('conversion', { mode: 'rate', visitors: 12000, conversions: 312, value: NaN, bVisitors: 12000, bConversions: 368, target: 3 });
  const rate = s.conversions / s.visitors;
  const value = Number.isFinite(s.value) && s.value > 0 ? s.value : 0;
  const good = ok(s.visitors, s.conversions) && s.visitors > 0 && s.conversions >= 0;
  const over = good && s.conversions > s.visitors;
  const ab = s.mode === 'compare' && good && s.bVisitors > 0 && ok(s.bConversions) ? abTest(s.visitors, s.conversions, s.bVisitors, s.bConversions) : null;
  const need = Math.ceil((s.visitors * s.target) / 100 - 1e-9);
  return (
    <CalcLayout onReset={reset} copy={() => (good ? pct(rate) : '')} panel={<><CurrencyPick value={cur} onChange={setCur} />{s.mode === 'rate' && <NumInput label="Value of one conversion" money={cur} value={s.value} onChange={(v) => set({ value: v })} min={0} placeholder="Optional" />}</>}>
      <Segmented label="Work out" hideLabel name="cr-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'rate', label: 'Conversion rate' }, { value: 'compare', label: 'Compare A and B' }, { value: 'need', label: 'Conversions needed' }]} />
      <Inputs cols={2}>
        <NumInput label={s.mode === 'compare' ? 'A: visitors' : 'Visitors'} value={s.visitors} onChange={(visitors) => set({ visitors })} min={0} integer />
        {s.mode !== 'need' && <NumInput label={s.mode === 'compare' ? 'A: conversions' : 'Conversions'} value={s.conversions} onChange={(conversions) => set({ conversions })} min={0} integer />}
        {s.mode === 'compare' && <NumInput label="B: visitors" value={s.bVisitors} onChange={(bVisitors) => set({ bVisitors })} min={0} integer />}
        {s.mode === 'compare' && <NumInput label="B: conversions" value={s.bConversions} onChange={(bConversions) => set({ bConversions })} min={0} integer />}
        {s.mode === 'need' && <NumInput label="Conversion rate you want" unit="%" value={s.target} onChange={(target) => set({ target })} min={0} max={100} />}
      </Inputs>
      {over && s.mode !== 'need' && <Problem>More conversions than visitors: check the numbers.</Problem>}
      {s.mode === 'rate' && good && !over && (
        <>
          <Answer label="Conversion rate" value={pct(rate)} sub={`1 in ${num(1 / rate, 1)} visitors`} copy={pct(rate)} />
          {value > 0 && <Stats items={[{ label: 'Revenue', value: m(s.conversions * value), key: 'revenue' }, { label: 'Value of a visitor', value: m(rate * value, 2), key: 'per' }, { label: 'At +1 point', value: m(s.visitors * (rate + 0.01) * value), sub: `${pct(rate + 0.01)} rate`, key: 'plus' }]} />}
        </>
      )}
      {ab && !over && (
        <>
          <Answer label="B against A" value={`${ab.lift >= 0 ? '+' : ''}${pct(ab.lift, 1)}`} sub={ab.pValue < 0.05 ? `Likely real: ${pct(1 - ab.pValue, 1)} confidence` : `Could be chance: only ${pct(Math.max(0, 1 - ab.pValue), 1)} confidence (aim for 95%)`} tone={ab.pValue < 0.05 ? (ab.lift >= 0 ? 'good' : 'bad') : 'warn'} copy={pct(ab.lift, 1)} />
          <Rows rows={[['A', `${pct(ab.p1)} (${num(s.conversions)} of ${num(s.visitors)})`, 'a'], ['B', `${pct(ab.p2)} (${num(s.bConversions)} of ${num(s.bVisitors)})`, 'b'], ['p-value', ab.pValue < 0.0001 ? '< 0.0001' : ab.pValue.toFixed(4), 'p'], ['z-score', ab.z.toFixed(2), 'z']]} />
        </>
      )}
      {s.mode === 'need' && ok(s.visitors, s.target) && s.visitors > 0 && <Answer label={`To convert ${pct(s.target / 100)} of ${num(s.visitors)} visitors`} value={`${num(need)} conversions`} copy={String(need)} />}
    </CalcLayout>
  );
}
