import { useState } from 'react';
import { CalcLayout, CopyBtn, NumInput, useSaved } from '../../ui/calc/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { rd } from '../../lib/design/color.ts';
import { cssPxTo, fromPx, toPx, type CssUnit, type UnitCtx } from '../../lib/design/layout.ts';

const UNITS: CssUnit[] = ['px', 'rem', 'em', '%', 'pt', 'vw'];
const COMMON = [4, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64, 72, 96];
const START = { value: 24, from: 'px' as CssUnit, root: 16, parent: 16, vw: 1440, mode: 'one' as 'one' | 'css', to: 'rem' as 'rem' | 'em', skip: 2, keep1: true };
const fmt = (v: number) => String(rd(v, 4));

export default function PxToRem() {
  const [s, set, reset] = useSaved('design-px-rem', START);
  const [css, setCss] = useState('.card {\n  padding: 24px 32px;\n  margin-bottom: 16px;\n  border: 1px solid #ddd;\n  font-size: 18px;\n  border-radius: 12px;\n}');
  const c: UnitCtx = { root: s.root, parent: s.parent, vw: s.vw, vh: 900 };
  const ok = [s.value, s.root, s.parent, s.vw].every(Number.isFinite) && s.root > 0 && s.parent > 0 && s.vw > 0;
  const px = ok ? toPx(s.value, s.from, c) : NaN;
  const conv = cssPxTo(css, s.to, s.to === 'rem' ? s.root : s.parent, s.keep1 ? s.skip : 0);
  const row = (u: CssUnit) => `${fmt(fromPx(px, u, c))}${u}`;
  return (
    <CalcLayout
      onReset={reset}
      copy={s.mode === 'one' ? () => UNITS.filter((u) => u !== s.from).map(row).join('\n') : () => conv.css}
      copyLabel={s.mode === 'one' ? 'Copy all' : 'Copy CSS'}
      panel={
        <>
          <Segmented label="Convert" name="pr-mode" value={s.mode} options={[{ value: 'one', label: 'A value' }, { value: 'css', label: 'Whole CSS' }]} onChange={(mode) => set({ mode })} />
          <NumInput label="1rem is (root font size)" value={s.root} onChange={(root) => set({ root })} unit="px" min={1} />
          <NumInput label="1em is (parent font size)" value={s.parent} onChange={(parent) => set({ parent })} unit="px" min={1} />
          {s.mode === 'one' && <NumInput label="Screen width, for vw" value={s.vw} onChange={(vw) => set({ vw })} unit="px" min={1} />}
          {s.mode === 'css' && (
            <>
              <Segmented label="Change px to" name="pr-to" value={s.to} options={[{ value: 'rem', label: 'rem' }, { value: 'em', label: 'em' }]} onChange={(to) => set({ to })} />
              <Check label="Leave tiny values in px" hint="Like 1px borders, which should stay sharp" checked={s.keep1} onChange={(keep1) => set({ keep1 })} />
              {s.keep1 && <NumInput label="Keep px below" value={s.skip} onChange={(skip) => set({ skip })} unit="px" min={0} />}
            </>
          )}
        </>
      }
    >
      {s.mode === 'one' ? (
        <>
          <section className="card flex flex-col gap-3 p-3.5">
            <NumInput big label="Value" value={s.value} onChange={(value) => set({ value })} />
            <Segmented label="Unit" name="pr-from" value={s.from} options={UNITS.map((u) => ({ value: u, label: u }))} onChange={(from) => set({ from })} />
          </section>
          <section className="grid gap-2 sm:grid-cols-3" data-results>
            {UNITS.filter((u) => u !== s.from).map((u) => (
              <div key={u} className="card flex items-center justify-between gap-2 px-3.5 py-3" data-unit={u}>
                <span className="text-[20px] font-semibold text-ink tabular-nums [overflow-wrap:anywhere]" data-v>
                  {ok ? row(u) : '—'}
                </span>
                {ok && <CopyBtn small text={() => row(u)} />}
              </div>
            ))}
          </section>
          <section className="card overflow-hidden" data-table>
            <p className="m-0 border-b border-line px-3.5 py-2 text-[13px] font-semibold">Common sizes at {s.root}px per rem</p>
            <div className="grid grid-cols-3 gap-x-4 px-3.5 py-2 text-[13px] tabular-nums sm:grid-cols-6">
              {COMMON.map((p) => (
                <span key={p} className="py-1 text-ink2">
                  {p}px = <span className="text-ink">{fmt(p / s.root)}rem</span>
                </span>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Your CSS
            <textarea className="field min-h-[320px] font-mono text-[12.5px]" spellCheck={false} value={css} onChange={(e) => setCss(e.target.value)} />
          </label>
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            <span data-changed>
              In {s.to} · {conv.changed} value{conv.changed === 1 ? '' : 's'} changed
            </span>
            <pre className="field m-0 min-h-[320px] overflow-auto font-mono text-[12.5px] whitespace-pre-wrap text-ink" data-out>
              {conv.css}
            </pre>
          </div>
        </div>
      )}
    </CalcLayout>
  );
}
