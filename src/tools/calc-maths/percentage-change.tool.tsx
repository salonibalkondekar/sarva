import { CalcLayout, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

interface S {
  from: number;
  to: number;
}

const pct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtNum(Math.abs(v), { places: 2 })}%`;

export default function PercentageChange() {
  const [s, set, reset] = useSaved<S>('pctchange', { from: 80, to: 100 });
  const good = Number.isFinite(s.from) && Number.isFinite(s.to) && s.from !== 0;
  const change = ((s.to - s.from) / Math.abs(s.from)) * 100;
  const back = s.to !== 0 ? ((s.from - s.to) / Math.abs(s.to)) * 100 : NaN;
  const diff = ((s.to - s.from) / ((Math.abs(s.from) + Math.abs(s.to)) / 2)) * 100;
  return (
    <CalcLayout onReset={reset} copy={() => pct(change)}>
      <Inputs cols={2}>
        <NumInput label="From" value={s.from} onChange={(from) => set({ from })} big check={(v) => (v === 0 ? 'A change from 0 has no percentage' : undefined)} />
        <NumInput label="To" value={s.to} onChange={(to) => set({ to })} big />
      </Inputs>
      {good && (
        <>
          <Stats
            items={[
              { label: change >= 0 ? 'Increase' : 'Decrease', value: pct(change), key: 'change', tone: change < 0 ? 'bad' : change > 0 ? 'good' : undefined },
              { label: 'Difference', value: `${s.to - s.from >= 0 ? '+' : '−'}${fmtNum(Math.abs(s.to - s.from))}`, key: 'diff' },
              { label: 'Multiplier', value: `× ${fmtNum(s.to / s.from, { sig: 6 })}`, key: 'mult' },
            ]}
          />
          <Rows
            rows={[
              ['To go back again', Number.isFinite(back) ? `${pct(back)} (not ${pct(-change)})` : '—', 'back'],
              ['Percentage difference', `${fmtNum(Math.abs(diff), { places: 2 })}% (compared with the average of both)`, 'pdiff'],
            ]}
          />
        </>
      )}
    </CalcLayout>
  );
}
