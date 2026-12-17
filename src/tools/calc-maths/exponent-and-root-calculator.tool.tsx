import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, CopyBtn, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum, plainNum, sup } from '../../lib/calc/format.ts';
import { bigSci, groupBig } from '../../lib/calc/numtheory.ts';

interface S {
  mode: 'power' | 'root';
  base: number;
  exp: number;
  x: number;
  n: number;
}

const f = (v: number) => fmtNum(v, { sig: 12 });

export default function ExponentAndRootCalculator() {
  const [s, set, reset] = useSaved<S>('power', { mode: 'power', base: 2, exp: 10, x: 125, n: 3 });
  let power = NaN;
  let exact: bigint | null = null;
  let note: string | undefined;
  if (s.mode === 'power' && Number.isFinite(s.base) && Number.isFinite(s.exp)) {
    power = s.base ** s.exp;
    if (Number.isInteger(s.base) && Number.isInteger(s.exp) && s.exp >= 0 && s.exp * Math.log10(Math.abs(s.base) || 1) < 20000) exact = BigInt(s.base) ** BigInt(s.exp);
    if (s.base < 0 && !Number.isInteger(s.exp)) note = 'A negative number to a fractional power has no real answer.';
    if (s.base === 0 && s.exp < 0) note = '0 to a negative power is undefined (it means dividing by 0).';
  }
  let root = NaN;
  let perfect: string | undefined;
  if (s.mode === 'root' && Number.isFinite(s.x) && Number.isFinite(s.n) && s.n !== 0) {
    const odd = Number.isInteger(s.n) && Math.abs(s.n) % 2 === 1;
    if (s.x < 0 && !odd) note = 'An even root of a negative number has no real answer.';
    else {
      root = s.x < 0 ? -((-s.x) ** (1 / s.n)) : s.x ** (1 / s.n);
      const r = Math.round(root);
      if (Number.isInteger(s.n) && s.n > 0 && Math.abs(root - r) < 1e-9 && r ** s.n === s.x) {
        root = r;
        perfect = `${r}${sup(String(s.n))} = ${f(s.x)}, so it is a perfect ${s.n === 2 ? 'square' : s.n === 3 ? 'cube' : `${s.n}th power`}`;
      }
    }
  }
  const digits = exact?.toString() ?? '';
  const sci = exact !== null && digits.length > 15 ? bigSci(exact) : null;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (s.mode === 'power' ? digits || plainNum(power) : plainNum(root))}
      panel={<Segmented label="Work out" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'power', label: 'Power xʸ' }, { value: 'root', label: 'Root ⁿ√x' }]} />}
    >
      {s.mode === 'power' ? (
        <>
          <Inputs cols={2}>
            <NumInput label="Base" big value={s.base} onChange={(base) => set({ base })} />
            <NumInput label="Exponent (power)" big value={s.exp} onChange={(exp) => set({ exp })} />
          </Inputs>
          {note ? <p role="alert" className="m-0 text-[14px] text-danger">{note}</p> : Number.isFinite(power) || exact !== null ? (
            <>
              <Stats items={[{ label: `${f(s.base)}${sup(String(s.exp).replace('.', '·'))}`, value: sci ? `${sci.mant} × 10${sup(String(sci.exp))}` : exact !== null ? groupBig(exact) : f(power), key: 'power' }, ...(digits.length > 15 ? [{ label: 'Digits', value: digits.length.toLocaleString(), key: 'digits' }] : [])]} />
              {digits.length > 15 && (
                <section className="card flex flex-col gap-2 p-4" data-exact>
                  <div className="flex items-center"><h2 className="m-0 mr-auto text-[13px] font-semibold">Exact</h2><CopyBtn small text={() => digits} /></div>
                  <p className="m-0 max-h-[240px] overflow-auto break-all font-mono text-[13px] text-ink2">{digits.length > 4000 ? `${digits.slice(0, 4000)}…` : digits}</p>
                </section>
              )}
              <Rows rows={[['Written out', Number.isInteger(s.exp) && s.exp > 0 && s.exp <= 8 ? Array(s.exp).fill(f(s.base)).join(' × ') : `${f(s.base)} to the power ${f(s.exp)}`, 'written'], ...(s.exp < 0 && Number.isInteger(s.exp) ? ([['Same as', `1 ÷ ${f(s.base)}${sup(String(-s.exp))} = 1 ÷ ${f(s.base ** -s.exp)}`, 'neg']] as [string, string, string][]) : [])]} />
            </>
          ) : <p className="m-0 text-[14px] text-ink2">Too large to show.</p>}
        </>
      ) : (
        <>
          <Inputs cols={2}>
            <NumInput label="Number" big value={s.x} onChange={(x) => set({ x })} />
            <NumInput label="Root (2 = square, 3 = cube)" big value={s.n} onChange={(n) => set({ n })} check={(v) => (v === 0 ? 'Can’t be 0' : undefined)} />
          </Inputs>
          {note ? <p role="alert" className="m-0 text-[14px] text-danger">{note}</p> : Number.isFinite(root) && (
            <>
              <Stats items={[{ label: `${s.n === 2 ? '√' : `${sup(String(s.n))}√`}${f(s.x)}`, value: f(root), key: 'root' }]} />
              <Rows rows={[[perfect ? 'Exact' : 'Check', perfect ?? `${f(root)}${sup(String(s.n))} ≈ ${f(root ** s.n)}`, 'check'], ['Same as', `${f(s.x)}${sup(`1/${s.n}`)}`, 'as-power']]} />
            </>
          )}
        </>
      )}
    </CalcLayout>
  );
}
