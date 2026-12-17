import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum, plainNum } from '../../lib/calc/format.ts';

interface S {
  mode: 'log' | 'anti';
  x: number;
  base: 'e' | '10' | '2' | 'other';
  b: number;
  y: number;
}

const f = (v: number) => fmtNum(v, { sig: 12 });

export default function LogarithmCalculator() {
  const [s, set, reset] = useSaved<S>('log', { mode: 'log', x: 1000, base: '10', b: 3, y: 2 });
  const B = s.base === 'e' ? Math.E : s.base === 'other' ? s.b : Number(s.base);
  const bName = s.base === 'e' ? 'e' : s.base === 'other' ? f(s.b) : s.base;
  const badBase = !(B > 0) || B === 1;
  const log = Math.log(s.x) / Math.log(B);
  const anti = B ** s.y;
  const name = s.base === 'e' ? 'ln' : `log${String(bName).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]).replace('.', '.')}`;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => plainNum(s.mode === 'log' ? log : anti)}
      panel={
        <>
          <Segmented label="Work out" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'log', label: 'Logarithm' }, { value: 'anti', label: 'Antilog' }]} />
          <Segmented label="Base" name="base" value={s.base} onChange={(base) => set({ base })} options={[{ value: '10', label: '10' }, { value: 'e', label: 'e' }, { value: '2', label: '2' }, { value: 'other', label: 'Other' }]} />
          {s.base === 'other' && <NumInput label="Base" value={s.b} onChange={(b) => set({ b })} check={(v) => (v <= 0 || v === 1 ? 'Must be above 0 and not 1' : undefined)} />}
        </>
      }
    >
      <Inputs cols={1}>
        {s.mode === 'log' ? <NumInput label="Number" big value={s.x} onChange={(x) => set({ x })} check={(v) => (v <= 0 ? 'Logarithms need a number above 0' : undefined)} /> : <NumInput label="Power" big value={s.y} onChange={(y) => set({ y })} />}
      </Inputs>
      {!badBase && s.mode === 'log' && s.x > 0 && (
        <>
          <Stats items={[{ label: `${name}(${f(s.x)})`, value: f(log), key: 'log' }]} />
          <Rows
            rows={[
              ['Means', `${bName}^${f(log)} = ${f(s.x)}`, 'means'],
              ['ln (base e)', f(Math.log(s.x)), 'ln'],
              ['log₁₀', f(Math.log10(s.x)), 'log10'],
              ['log₂', f(Math.log2(s.x)), 'log2'],
            ]}
          />
        </>
      )}
      {!badBase && s.mode === 'anti' && Number.isFinite(s.y) && <Stats items={[{ label: `${bName}^${f(s.y)}`, value: f(anti), key: 'anti' }]} />}
    </CalcLayout>
  );
}
