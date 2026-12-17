import { CalcLayout, Inputs, NumInput, Rows, Stats, useSaved } from '../../ui/calc/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';
import { gcd } from '../../lib/calc/numtheory.ts';

interface S {
  w: number;
  h: number;
  newW: number;
  newH: number;
  last: 'w' | 'h';
}

export const NAMED: [string, number, number][] = [
  ['1:1', 1, 1], ['5:4', 5, 4], ['4:3', 4, 3], ['3:2', 3, 2], ['16:10', 16, 10], ['16:9', 16, 9], ['1.85:1', 1.85, 1], ['2:1', 2, 1], ['21:9', 64, 27], ['2.39:1', 2.39, 1],
  ['9:16', 9, 16], ['4:5', 4, 5], ['2:3', 2, 3], ['3:4', 3, 4],
];

const COMMON: Record<string, [number, number][]> = {
  '16:9': [[640, 360], [1280, 720], [1920, 1080], [2560, 1440], [3840, 2160], [7680, 4320]],
  '4:3': [[640, 480], [800, 600], [1024, 768], [1600, 1200], [2048, 1536]],
  '16:10': [[1280, 800], [1440, 900], [1680, 1050], [1920, 1200], [2560, 1600]],
  '1:1': [[1080, 1080], [2048, 2048]],
  '9:16': [[720, 1280], [1080, 1920]],
  '4:5': [[1080, 1350]],
  '21:9': [[2560, 1080], [3440, 1440], [5120, 2160]],
  '3:2': [[1500, 1000], [3000, 2000], [6000, 4000]],
};

/** The nearest well-known ratio, if it's within 1%. */
export function nearestNamed(r: number): string | undefined {
  let best: [string, number] | undefined;
  for (const [name, a, b] of NAMED) {
    const d = Math.abs(a / b - r) / r;
    if (!best || d < best[1]) best = [name, d];
  }
  return best && best[1] < 0.01 ? best[0] : undefined;
}

export default function AspectRatioCalculator() {
  const [s, set, reset] = useSaved<S>('aspect', { w: 1920, h: 1080, newW: 1280, newH: NaN, last: 'w' });
  const ok = s.w > 0 && s.h > 0;
  const whole = ok && Number.isInteger(s.w) && Number.isInteger(s.h);
  const g = whole ? gcd(BigInt(s.w), BigInt(s.h)) : 1n;
  const simple = whole ? `${BigInt(s.w) / g}:${BigInt(s.h) / g}` : '';
  const r = ok ? s.w / s.h : NaN;
  const named = ok ? nearestNamed(r) : undefined;
  const scaledH = s.last === 'w' && s.newW > 0 ? (s.newW * s.h) / s.w : NaN;
  const scaledW = s.last === 'h' && s.newH > 0 ? (s.newH * s.w) / s.h : NaN;
  const list = named ? COMMON[named] : undefined;
  return (
    <CalcLayout onReset={reset} copy={() => simple || `${fmtNum(r, { sig: 6 })}:1`}>
      <Inputs cols={2}>
        <NumInput label="Width" value={s.w} onChange={(w) => set({ w })} min={0} unit="px" />
        <NumInput label="Height" value={s.h} onChange={(h) => set({ h })} min={0} unit="px" />
      </Inputs>
      <div className="flex flex-wrap gap-1.5" data-presets>
        {NAMED.slice(0, 10).map(([name, a, b]) => (
          <button key={name} type="button" className={`h-8 rounded-lg border px-2.5 text-[12.5px] font-medium ${named === name ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => set({ h: Math.round((s.w > 0 ? s.w : 1920) * (b / a)) })}>
            {name}
          </button>
        ))}
      </div>
      {ok && (
        <>
          <section className="flex items-center gap-4">
            <div className="flex-1">
              <Stats
                items={[
                  { label: 'Ratio', value: simple && simple.length <= 11 ? simple.replace(':', ' : ') : `${fmtNum(r, { sig: 5 })} : 1`, key: 'ratio' },
                  { label: 'As a number', value: `${fmtNum(r, { sig: 6 })} : 1`, key: 'decimal' },
                  { label: 'Closest standard', value: named ?? 'None', sub: named && simple !== named.replace('.', '') ? `${named} is ${fmtNum((NAMED.find((n) => n[0] === named)![1] / NAMED.find((n) => n[0] === named)![2]), { sig: 5 })} : 1` : undefined, key: 'named' },
                ]}
              />
            </div>
            <div className="hidden h-24 w-24 flex-none items-center justify-center sm:flex" aria-hidden="true">
              <div className="rounded border-2 border-accent-strong bg-accent-soft" style={{ width: r >= 1 ? 96 : 96 * r, height: r >= 1 ? 96 / r : 96 }} />
            </div>
          </section>
          <Inputs cols={2}>
            <NumInput label="New width" value={s.last === 'w' ? s.newW : Math.round(scaledW * 100) / 100} onChange={(newW) => set({ newW, last: 'w' })} min={0} unit="px" />
            <NumInput label="New height" value={s.last === 'h' ? s.newH : Math.round(scaledH * 100) / 100} onChange={(newH) => set({ newH, last: 'h' })} min={0} unit="px" />
          </Inputs>
          {(Number.isFinite(scaledH) || Number.isFinite(scaledW)) && (
            <Rows
              rows={[
                [
                  'Same shape at that size',
                  s.last === 'w' ? `${fmtNum(s.newW)} × ${fmtNum(scaledH, { sig: 8 })}${Number.isInteger(scaledH) ? '' : ` (≈ ${fmtNum(Math.round(scaledH))})`}` : `${fmtNum(scaledW, { sig: 8 })}${Number.isInteger(scaledW) ? '' : ` (≈ ${fmtNum(Math.round(scaledW))})`} × ${fmtNum(s.newH)}`,
                  'scaled',
                ],
              ]}
            />
          )}
          {list && <Rows title={`Common ${named} sizes`} rows={list.map(([a, b]) => [`${a} × ${b}`, `${fmtNum((a * b) / 1e6, { sig: 3 })} MP`, `c-${a}`])} />}
        </>
      )}
    </CalcLayout>
  );
}
