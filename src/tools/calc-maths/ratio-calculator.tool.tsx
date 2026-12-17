import Segmented from '../../ui/Segmented.tsx';
import { CalcLayout, Inputs, NumInput, Rows, Stats, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { readNumber } from '../../lib/calc/expr.ts';
import { fmtNum } from '../../lib/calc/format.ts';
import { gcd } from '../../lib/calc/numtheory.ts';

interface S {
  mode: 'simplify' | 'scale' | 'split';
  ratio: string;
  part: number;
  known: number;
  total: number;
}

/** "1.5 : 2.25 : 3" → whole numbers in lowest terms (2 : 3 : 4). */
export function simplest(parts: number[]): number[] | undefined {
  const places = Math.max(...parts.map((p) => (String(p).split('.')[1] ?? '').length));
  if (places > 9) return undefined;
  const ints = parts.map((p) => BigInt(Math.round(p * 10 ** places)));
  const g = ints.reduce((a, b) => gcd(a, b));
  if (g === 0n) return undefined;
  return ints.map((v) => Number(v / g));
}

export function readRatio(text: string): number[] | undefined {
  const bits = text.split(/\s*(?::|∶|\bto\b|\/)\s*/i).filter((b) => b.trim());
  if (bits.length < 2) return undefined;
  const nums = bits.map((b) => readNumber(b));
  if (nums.some((n) => n === undefined || n < 0)) return undefined;
  return nums as number[];
}

const f = (v: number) => fmtNum(v, { sig: 10 });

export default function RatioCalculator() {
  const [s, set, reset] = useSaved<S>('ratio', { mode: 'simplify', ratio: '1920 : 1080', part: 1, known: 1280, total: 1000 });
  const parts = readRatio(s.ratio);
  const simple = parts ? simplest(parts) : undefined;
  const sum = parts ? parts.reduce((a, b) => a + b, 0) : 0;
  const error = s.ratio.trim() && !parts ? 'Write a ratio like 16:9 or 2 : 3 : 5' : parts && parts.every((p) => p === 0) ? 'At least one part must be more than 0' : undefined;
  const ok = parts && !error;
  const idx = Math.min(Math.max(1, Math.round(s.part)), parts?.length ?? 1) - 1;
  const scale = ok && Number.isFinite(s.known) && parts![idx] ? s.known / parts![idx] : NaN;
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (s.mode === 'simplify' && simple ? simple.join(':') : s.mode === 'scale' && ok ? parts!.map((p) => f(p * scale)).join(':') : ok ? parts!.map((p) => f((s.total * p) / sum)).join(', ') : '')}
      panel={<Segmented label="Do" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'simplify', label: 'Simplify' }, { value: 'scale', label: 'Scale' }, { value: 'split', label: 'Share out' }]} />}
    >
      <Inputs cols={s.mode === 'simplify' ? 1 : 2}>
        <TextIn label="Ratio" big value={s.ratio} onChange={(ratio) => set({ ratio })} placeholder="16 : 9" error={error} />
        {s.mode === 'scale' && (
          <div className="grid grid-cols-2 gap-3">
            <NumInput label="Part number" value={s.part} onChange={(part) => set({ part })} min={1} max={parts?.length ?? 9} integer />
            <NumInput label="Becomes" value={s.known} onChange={(known) => set({ known })} />
          </div>
        )}
        {s.mode === 'split' && <NumInput label="Total to share" value={s.total} onChange={(total) => set({ total })} />}
      </Inputs>
      {ok && s.mode === 'simplify' && simple && (
        <>
          <Stats items={[{ label: 'Simplest form', value: simple.join(' : '), key: 'simple' }, { label: 'As 1 : n', value: `1 : ${f(parts![1] / parts![0])}`, key: 'one' }, { label: 'As n : 1', value: `${f(parts![0] / parts![parts!.length - 1])} : 1`, key: 'per' }]} />
          <Rows title="Each part’s share" rows={parts!.map((p, i) => [`Part ${i + 1} (${f(p)})`, `${fmtNum((p / sum) * 100, { places: 2 })}%`, `share-${i}`])} />
        </>
      )}
      {ok && s.mode === 'scale' && Number.isFinite(scale) && <Stats items={[{ label: 'Scaled ratio', value: parts!.map((p) => f(p * scale)).join(' : '), key: 'scaled' }, { label: 'Multiplied by', value: f(scale), key: 'factor' }]} />}
      {ok && s.mode === 'split' && Number.isFinite(s.total) && <Rows title={`${f(s.total)} shared ${parts!.map(f).join(' : ')}`} rows={parts!.map((p, i) => [`Part ${i + 1}`, f((s.total * p) / sum), `part-${i}`])} />}
    </CalcLayout>
  );
}
