import { useState } from 'react';
import { Answer, CalcLayout, NumInput, Rows, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { rd } from '../../lib/design/color.ts';
import { columnLayout, numbersIn, snap, type Snap } from '../../lib/design/layout.ts';

type Mode = 'snap' | 'columns';
const START = { mode: 'snap' as Mode, grid: 8, how: 'nearest' as Snap, width: 1280, columns: 12, gutter: 24, margin: 32 };
const fmt = (v: number) => String(rd(v, 2));

export default function GridCalculator() {
  const [s, set, reset] = useSaved('design-8px-grid', START);
  const [text, setText] = useState('13, 22, 37, 50, 61, 99, 150');
  const nums = numbersIn(text);
  const g = s.grid > 0 ? s.grid : 8;
  const snapped = nums.map((n) => snap(n, g, s.how));
  const lay = columnLayout(s, g);
  const css = `.container {\n  max-width: ${s.width}px;\n  margin-inline: auto;\n  padding-inline: ${s.margin}px;\n}\n\n.grid {\n  display: grid;\n  grid-template-columns: repeat(${s.columns}, 1fr);\n  column-gap: ${s.gutter}px;\n}`;
  const flag = (ok: boolean) => (ok ? '✓ on the grid' : `✕ not a multiple of ${g}`);
  return (
    <CalcLayout
      onReset={reset}
      copy={s.mode === 'snap' ? () => snapped.join(', ') : () => css}
      copyLabel={s.mode === 'snap' ? 'Copy numbers' : 'Copy CSS'}
      panel={
        <>
          <Segmented label="Work out" name="gc-mode" value={s.mode} options={[{ value: 'snap', label: 'Round sizes' }, { value: 'columns', label: 'Columns' }]} onChange={(mode: Mode) => set({ mode })} />
          <Segmented label="Grid" name="gc-grid" columns={3} value={s.grid} options={[4, 5, 6, 8, 10, 12].map((v) => ({ value: v, label: `${v}px` }))} onChange={(grid) => set({ grid })} />
          {s.mode === 'snap' && <Segmented label="Round" name="gc-how" value={s.how} options={[{ value: 'nearest', label: 'Nearest' }, { value: 'down', label: 'Down' }, { value: 'up', label: 'Up' }]} onChange={(how: Snap) => set({ how })} />}
        </>
      }
    >
      {s.mode === 'snap' ? (
        <>
          <label className="card flex flex-col gap-1.5 p-3.5 text-[13px] font-medium text-ink2">
            Sizes to round, any way you like to write them
            <textarea className="field min-h-[80px] font-mono text-[14px]" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
          </label>
          <section className="card overflow-hidden" data-snapped>
            {nums.length ? (
              nums.map((n, i) => (
                <div key={i} className="grid grid-cols-[80px_80px_1fr] items-center gap-3 border-b border-line px-3.5 py-1.5 text-[13px] tabular-nums last:border-0" data-pair={`${n}`}>
                  <span className="text-ink2">{fmt(n)}</span>
                  <span className="font-semibold text-ink" data-v>
                    {fmt(snapped[i])}
                  </span>
                  <span className="text-muted">{snapped[i] === n ? 'already on the grid' : `${snapped[i] > n ? '+' : ''}${fmt(snapped[i] - n)}`}</span>
                </div>
              ))
            ) : (
              <p className="m-0 p-3.5 text-[13px] text-muted">Type some numbers above.</p>
            )}
          </section>
          <section className="card overflow-hidden">
            <p className="m-0 border-b border-line px-3.5 py-2 text-[13px] font-semibold">The {g}px steps</p>
            <p className="m-0 px-3.5 py-2 font-mono text-[13px] text-ink2 [overflow-wrap:anywhere]" data-steps>
              {Array.from({ length: 16 }, (_, i) => (i + 1) * g).join('  ')}
            </p>
          </section>
        </>
      ) : (
        <>
          <section className="card grid gap-3 p-3.5 sm:grid-cols-4">
            <NumInput label="Page width" value={s.width} onChange={(width) => set({ width })} unit="px" min={1} />
            <NumInput label="Columns" value={s.columns} onChange={(columns) => set({ columns })} min={1} max={48} integer />
            <NumInput label="Gap" value={s.gutter} onChange={(gutter) => set({ gutter })} unit="px" min={0} />
            <NumInput label="Side margin" value={s.margin} onChange={(margin) => set({ margin })} unit="px" min={0} />
          </section>
          {lay.ok ? (
            <>
              <Answer label="Each column" value={`${fmt(lay.col)}px`} tone={lay.colOnGrid ? 'good' : 'warn'} sub={lay.colOnGrid ? `A multiple of ${g}px` : `Not on the ${g}px grid. A ${fmt(lay.fitWidth)}px page gives ${lay.fitCol}px columns.`} />
              <section className="card p-3.5" data-cols>
                <div className="flex h-16 overflow-hidden rounded-md bg-surface2" style={{ paddingInline: `${(s.margin / s.width) * 100}%`, gap: `${(s.gutter / s.width) * 100}%` }}>
                  {Array.from({ length: Math.min(48, s.columns) }, (_, i) => (
                    <span key={i} className="flex-1 rounded-sm bg-accent-strong/40" />
                  ))}
                </div>
              </section>
              <Rows rows={[['Space for columns', `${fmt(lay.inner)}px`], ['Gap', `${s.gutter}px · ${flag(lay.gutterOnGrid)}`, 'gap'], ['Side margin', `${s.margin}px · ${flag(lay.marginOnGrid)}`, 'margin'], ['Two columns and a gap', `${fmt(lay.col * 2 + s.gutter)}px`], ['Half the page', `${fmt(lay.col * Math.floor(s.columns / 2) + s.gutter * (Math.floor(s.columns / 2) - 1))}px`]]} />
              <pre className="card m-0 overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-ink" data-out>
                {css}
              </pre>
            </>
          ) : (
            <p className="m-0 text-[13px] text-danger" role="alert">
              The gaps and margins are wider than the page.
            </p>
          )}
        </>
      )}
    </CalcLayout>
  );
}
