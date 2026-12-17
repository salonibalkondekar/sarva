import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, Inputs, Rows, Stats, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { groupBig, modPow, readBig } from '../../lib/calc/numtheory.ts';

interface S {
  mode: 'mod' | 'pow';
  a: string;
  n: string;
  e: string;
}

export default function ModuloCalculator() {
  const [s, set, reset] = useSaved<S>('mod', { mode: 'mod', a: '-17', n: '5', e: '13' });
  const a = readBig(s.a);
  const n = readBig(s.n);
  const e = readBig(s.e);
  const nErr = s.n.trim() && n === undefined ? 'Whole numbers only' : n === 0n ? 'Can’t divide by 0' : undefined;
  const ok = a !== undefined && n !== undefined && n !== 0n;
  const floored = ok ? ((a % n) + n) % n : 0n; // takes the sign of the divisor (maths, Python)
  const truncated = ok ? a % n : 0n; // takes the sign of the dividend (C, Java, JavaScript)
  const q = ok ? (a - floored) / n : 0n;
  const pe = ok && e !== undefined && e >= 0n && n! > 0n ? modPow(a!, e, n!) : undefined;
  return (
    <CalcLayout onReset={reset} copy={() => (s.mode === 'mod' ? String(floored) : String(pe ?? ''))} panel={<Segmented label="Work out" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'mod', label: 'a mod n' }, { value: 'pow', label: 'aᵉ mod n' }]} />}>
      <Inputs cols={s.mode === 'pow' ? 3 : 2}>
        <TextIn label="Number (a)" big value={s.a} onChange={(v) => set({ a: v })} error={s.a.trim() && a === undefined ? 'Whole numbers only' : undefined} />
        {s.mode === 'pow' && <TextIn label="Power (e)" big value={s.e} onChange={(v) => set({ e: v })} error={s.e.trim() && (e === undefined || e < 0n) ? 'A whole number, 0 or more' : undefined} />}
        <TextIn label="Divide by (n)" big value={s.n} onChange={(v) => set({ n: v })} error={nErr} />
      </Inputs>
      {ok && s.mode === 'mod' && (
        <>
          <Stats items={[{ label: `${groupBig(a!)} mod ${groupBig(n!)}`, value: groupBig(floored), key: 'mod' }, { label: 'Quotient', value: groupBig(q), key: 'q' }]} />
          <Rows
            rows={[
              ['Check', `${groupBig(n!)} × ${groupBig(q)} + ${groupBig(floored)} = ${groupBig(a!)}`, 'check'],
              ...(floored !== truncated ? ([['In C, Java and JavaScript (a % n)', `${groupBig(truncated)}: the remainder keeps the sign of a`, 'trunc']] as [string, string, string][]) : []),
            ]}
          />
        </>
      )}
      {s.mode === 'pow' && pe !== undefined && <Stats items={[{ label: `${groupBig(a!)}^${groupBig(e!)} mod ${groupBig(n!)}`, value: groupBig(pe), sub: 'Worked out without the huge power, so any size is fast', key: 'pow' }]} />}
    </CalcLayout>
  );
}
