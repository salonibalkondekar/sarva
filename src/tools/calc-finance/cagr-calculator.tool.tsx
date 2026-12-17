import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CurrencyPick, Inputs, NumInput, Schedule, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { cagr } from '../../lib/calc/finance.ts';
import { fmtNum } from '../../lib/calc/format.ts';
import { ok, pct, useMoney } from './common.tsx';

interface S {
  find: 'rate' | 'end';
  start: number;
  end: number;
  years: number;
  rate: number;
}

export default function CagrCalculator() {
  const { cur, setCur, m } = useMoney();
  const [s, set, reset] = useSaved<S>('cagr', { find: 'rate', start: 100000, end: 250000, years: 5, rate: 12 });
  const r = s.find === 'rate' ? cagr(s.start, s.end, s.years) : s.rate / 100;
  const end = s.find === 'rate' ? s.end : s.start * (1 + r) ** s.years;
  const good = ok(s.start, end, s.years, r) && s.start > 0 && s.years > 0;
  const whole = Math.floor(s.years);
  const path = good ? Array.from({ length: whole + (s.years > whole ? 1 : 0) + 1 }, (_, i) => Math.min(i, s.years)).map((y) => ({ y, v: s.start * (1 + r) ** y })) : [];
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (s.find === 'rate' ? `CAGR: ${pct(r)}` : `End value: ${m(end, 2)}`)}
      panel={
        <>
          <Segmented label="Find" name="find" value={s.find} onChange={(find) => set({ find })} options={[{ value: 'rate', label: 'Growth rate' }, { value: 'end', label: 'End value' }]} />
          <CurrencyPick value={cur} onChange={setCur} />
        </>
      }
    >
      <Inputs>
        <NumInput label="Start value" money={cur} value={s.start} onChange={(start) => set({ start })} min={0} check={(v) => (v === 0 ? 'Must be above zero' : undefined)} />
        {s.find === 'rate' ? <NumInput label="End value" money={cur} value={s.end} onChange={(e) => set({ end: e })} min={0} /> : <NumInput label="Growth each year" value={s.rate} onChange={(rate) => set({ rate })} unit="%" min={-99.99} />}
        <NumInput label="Years" value={s.years} onChange={(years) => set({ years })} min={0} check={(v) => (v === 0 ? 'Must be above zero' : undefined)} />
      </Inputs>
      {good && (
        <>
          <Stats
            items={[
              s.find === 'rate' ? { label: 'Yearly growth (CAGR)', value: pct(r), key: 'cagr', tone: r < 0 ? 'bad' : undefined } : { label: 'End value', value: m(end), key: 'end' },
              { label: 'Total growth', value: pct(end / s.start - 1, 1), key: 'total', tone: end < s.start ? 'bad' : undefined },
              { label: 'Multiple', value: `${fmtNum(end / s.start, { sig: 4 })}×`, key: 'multiple' },
            ]}
          />
          <Schedule
            title="At a steady rate"
            head={['Year', 'Value', 'Growth that year']}
            rows={path.map((p, i) => [fmtNum(p.y, { places: 2 }), m(p.v), i ? m(p.v - path[i - 1].v) : '—'])}
            csv={() => path.map((p) => [p.y, p.v.toFixed(2)])}
            name="cagr.csv"
          />
        </>
      )}
    </CalcLayout>
  );
}
