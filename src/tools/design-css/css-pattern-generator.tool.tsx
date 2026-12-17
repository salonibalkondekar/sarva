import { useSaved } from '../../ui/calc/kit.tsx';
import { Slider } from '../../ui/fields.tsx';
import { PATTERNS, patternCss, patternStyle, type Pattern, type PatternKind } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';
import { CodeBox, CssTool } from './common.tsx';

const START: Pattern = { kind: 'polka', back: '#fef3c7', fore: '#f59e0b', size: 32, weight: 4 };
const WEIGHT_LABEL: Partial<Record<PatternKind, string>> = { dots: 'Dot size', polka: 'Dot size', waves: 'Line width', checks: '', diamonds: '', zigzag: '' };

export default function PatternGenerator() {
  const [s, set, reset] = useSaved('design-css-pattern', START);
  const code = patternCss(s);
  const wl = WEIGHT_LABEL[s.kind] ?? 'Line width';
  return (
    <CssTool
      label="Pattern"
      code={() => code}
      onReset={reset}
      actions={
        <button type="button" className="btn" onClick={() => set({ back: s.fore, fore: s.back })}>
          Swap colours
        </button>
      }
      panel={
        <>
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Pattern</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {PATTERNS.map((p) => (
                <button key={p.value} type="button" aria-pressed={p.value === s.kind} data-kind={p.value} className={`flex h-10 items-center gap-2 rounded-lg border px-1.5 text-[13px] font-medium whitespace-nowrap ${p.value === s.kind ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => set({ kind: p.value })}>
                  <span className="h-7 w-7 flex-none rounded border border-line" style={patternStyle({ ...s, kind: p.value, size: 12, weight: Math.max(1, Math.round((s.weight / s.size) * 12)) })} />
                  {p.label}
                </button>
              ))}
            </div>
          </fieldset>
          <ColorIn compact label="Background" value={s.back} onChange={(back) => set({ back })} />
          <ColorIn compact label="Pattern colour" value={s.fore} onChange={(fore) => set({ fore })} />
          <Slider label="Repeat every" value={s.size} min={6} max={120} onChange={(size) => set({ size, weight: Math.min(s.weight, size) })} format={(v) => `${v}px`} />
          {wl && <Slider label={wl} value={s.weight} min={1} max={Math.max(2, Math.round(s.size / 2))} onChange={(weight) => set({ weight })} format={(v) => `${v}px`} />}
        </>
      }
    >
      <section className="min-h-[400px] rounded-xl border border-line" style={patternStyle(s)} data-stage data-preview />
      <CodeBox code={code} />
    </CssTool>
  );
}
