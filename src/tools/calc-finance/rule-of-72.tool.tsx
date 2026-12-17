import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

interface S {
  find: 'years' | 'rate';
  rate: number;
  years: number;
}

const y = (v: number) => `${fmtNum(v, { fixed: 1 })} years`;

export default function RuleOf72() {
  const [s, set, reset] = useSaved<S>('r72', { find: 'years', rate: 8, years: 10 });
  const good = s.find === 'years' ? Number.isFinite(s.rate) && s.rate > 0 : Number.isFinite(s.years) && s.years > 0;
  const estYears = 72 / s.rate;
  const exactYears = Math.log(2) / Math.log(1 + s.rate / 100);
  const estRate = 72 / s.years;
  const exactRate = (2 ** (1 / s.years) - 1) * 100;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (s.find === 'years' ? `About ${y(estYears)} to double (exactly ${y(exactYears)})` : `About ${fmtNum(estRate, { places: 2 })}% a year (exactly ${fmtNum(exactRate, { places: 2 })}%)`)}
      panel={<Segmented label="Find" name="find" value={s.find} onChange={(find) => set({ find })} options={[{ value: 'years', label: 'Years to double' }, { value: 'rate', label: 'Rate needed' }]} />}
    >
      <Inputs cols={2}>
        {s.find === 'years' ? <NumInput label="Growth rate" value={s.rate} onChange={(rate) => set({ rate })} unit="% a year" min={0} max={1000} /> : <NumInput label="Years to double" value={s.years} onChange={(years) => set({ years })} min={0} max={1000} />}
      </Inputs>
      {good && s.find === 'years' && (
        <>
          <Stats
            items={[
              { label: 'Rule of 72 says', value: y(estYears), sub: `72 ÷ ${fmtNum(s.rate)}`, key: 'estimate' },
              { label: 'Exactly', value: y(exactYears), sub: `off by ${fmtNum(Math.abs(estYears - exactYears) * 12, { places: 0 })} months`, key: 'exact' },
            ]}
          />
          <Rows
            title="Further out"
            rows={[
              ['Triple (rule of 114)', `${y(114 / s.rate)} · exactly ${y(Math.log(3) / Math.log(1 + s.rate / 100))}`, 'triple'],
              ['Four times (rule of 144)', `${y(144 / s.rate)} · exactly ${y(Math.log(4) / Math.log(1 + s.rate / 100))}`, 'quadruple'],
              ['Halve, at this inflation', y(exactYears), 'halve'],
            ]}
          />
        </>
      )}
      {good && s.find === 'rate' && (
        <Stats
          items={[
            { label: 'Rule of 72 says', value: `${fmtNum(estRate, { places: 2 })}% a year`, sub: `72 ÷ ${fmtNum(s.years)}`, key: 'estimate' },
            { label: 'Exactly', value: `${fmtNum(exactRate, { places: 2 })}% a year`, key: 'exact' },
          ]}
        />
      )}
    </CalcLayout>
  );
}
