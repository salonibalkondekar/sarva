import { useEffect, useState } from 'react';
import { CalcLayout, Inputs, NumInput, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { makeRng, uniqueInts } from '../../lib/calc/random.ts';
import { fmtNum } from '../../lib/calc/format.ts';
import { GoBtn, SeedIn, useKeys } from './common.tsx';

interface S {
  min: number;
  max: number;
  count: number;
  places: number;
  unique: boolean;
  sorted: boolean;
  sep: 'line' | 'comma' | 'space';
  seed: string;
}

export default function RandomNumberGenerator() {
  const [s, set, reset] = useSaved<S>('rng', { min: 1, max: 100, count: 1, places: 0, unique: true, sorted: false, sep: 'line', seed: '' });
  const [drawn, setOut] = useState<number[]>([]);
  // Sorting applies to what is on screen, so ticking it re-orders the current draw.
  const out = s.sorted ? [...drawn].sort((x, y) => x - y) : drawn;
  const [error, setError] = useState<string | null>(null);
  const places = Number.isFinite(s.places) ? Math.max(0, Math.min(10, Math.round(s.places))) : 0;
  const count = Number.isFinite(s.count) ? Math.round(s.count) : 1;

  const go = () => {
    if (!Number.isFinite(s.min) || !Number.isFinite(s.max)) return setError('Fill in both ends of the range.');
    const lo = Math.min(s.min, s.max);
    const hi = Math.max(s.min, s.max);
    if (count < 1 || count > 10000) return setError('Pick between 1 and 10,000 numbers.');
    const rng = makeRng(s.seed);
    const f = 10 ** places;
    const a = Math.ceil(lo * f);
    const b = Math.floor(hi * f);
    if (b < a) return setError('There are no numbers in that range at this many decimal places.');
    if (b - a > Number.MAX_SAFE_INTEGER) return setError('That range is too wide.');
    if (s.unique && count > b - a + 1) return setError(`Only ${fmtNum(b - a + 1)} different numbers fit in that range.`);
    let list = s.unique ? uniqueInts(a, b, count, rng) : Array.from({ length: count }, () => rng.int(a, b));
    list = list.map((v) => v / f);
    setError(null);
    setOut(list);
  };
  // A first draw on arrival.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(go, []);
  useKeys({ Space: go });

  const show = (v: number) => v.toFixed(places);
  const sep = s.sep === 'line' ? '\n' : s.sep === 'comma' ? ', ' : ' ';
  const sum = out.reduce((a, b) => a + b, 0);
  return (
    <CalcLayout
      onReset={() => (reset(), setOut([]))}
      copy={() => out.map(show).join(sep)}
      copyLabel={out.length > 1 ? 'Copy numbers' : 'Copy number'}
      panel={
        <>
          <NumInput label="Decimal places" value={s.places} onChange={(p) => set({ places: p })} integer min={0} max={10} />
          <Check label="No repeats" checked={s.unique} onChange={(unique) => set({ unique })} />
          <Check label="Sort smallest first" checked={s.sorted} onChange={(sorted) => set({ sorted })} />
          <Segmented label="Copy as" name="rng-sep" value={s.sep} onChange={(v) => set({ sep: v })} options={[{ value: 'line', label: 'Lines' }, { value: 'comma', label: 'Commas' }, { value: 'space', label: 'Spaces' }]} />
          <SeedIn value={s.seed} onChange={(seed) => set({ seed })} />
        </>
      }
    >
      <Inputs cols={3}>
        <NumInput label="From" value={s.min} onChange={(min) => set({ min })} />
        <NumInput label="To" value={s.max} onChange={(max) => set({ max })} />
        <NumInput label="How many" value={s.count} onChange={(c) => set({ count: c })} integer min={1} max={10000} />
      </Inputs>
      <GoBtn onClick={go}>{count > 1 ? 'Draw numbers' : 'Draw a number'}</GoBtn>
      {error && <p className="m-0 rounded-xl bg-danger-soft p-3 text-[14px] text-danger" role="alert">{error}</p>}
      {!error && out.length === 1 && (
        <section className="card flex flex-col items-center gap-1 py-8" data-result>
          <span className="h-display text-[clamp(3rem,10vw,6rem)] leading-none font-semibold tabular-nums" data-n>{show(out[0])}</span>
          <span className="text-[13px] text-ink2">between {fmtNum(Math.min(s.min, s.max))} and {fmtNum(Math.max(s.min, s.max))}</span>
        </section>
      )}
      {!error && out.length > 1 && (
        <section className="card flex flex-col gap-2 p-3.5" data-result>
          <div className="flex flex-wrap gap-1.5" data-list>
            {out.slice(0, 2000).map((v, i) => (
              <span key={i} className="rounded-md bg-surface2 px-2 py-1 text-[14px] font-medium tabular-nums" data-n>
                {show(v)}
              </span>
            ))}
          </div>
          <div className="text-[12.5px] text-ink2" data-summary>
            {fmtNum(out.length)} numbers{out.length > 2000 ? ' (first 2,000 shown; copy gets all)' : ''} · total {fmtNum(Number(sum.toFixed(places)))} · average {fmtNum(sum / out.length, { sig: 6 })}
          </div>
        </section>
      )}
    </CalcLayout>
  );
}
