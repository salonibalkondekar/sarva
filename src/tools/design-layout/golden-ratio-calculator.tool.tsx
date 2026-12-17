import { Answer, CalcLayout, NumInput, Rows, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { rd } from '../../lib/design/color.ts';
import { golden, goldenType, PHI, type GoldenFrom } from '../../lib/design/layout.ts';

type Mode = 'split' | 'type';
const START = { mode: 'split' as Mode, value: 960, from: 'total' as GoldenFrom, font: 18, width: 640 };
const fmt = (v: number) => String(rd(v, 2));

/** A golden rectangle cut into squares, drawn as a spiral of boxes. */
function Spiral() {
  const W = 323.6, H = 200;
  const rects: [number, number, number, number][] = [];
  let x = 0, y = 0, w = W, h = H;
  for (let i = 0; i < 7; i++) {
    const s = Math.min(w, h);
    const side = i % 4;
    if (side === 0) {
      rects.push([x, y, s, s]);
      x += s;
      w -= s;
    } else if (side === 1) {
      rects.push([x, y, s, s]);
      y += s;
      h -= s;
    } else if (side === 2) {
      rects.push([x + w - s, y, s, s]);
      w -= s;
    } else {
      rects.push([x, y + h - s, s, s]);
      h -= s;
    }
  }
  return (
    <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className="mx-auto w-full max-w-[340px]" role="img" aria-label="A golden rectangle cut into squares" data-spiral>
      {rects.map(([a, b, c, d], i) => (
        <rect key={i} x={a} y={b} width={c} height={d} fill="var(--accent-strong)" fillOpacity={0.08 + i * 0.07} stroke="var(--accent-strong)" strokeWidth="1" />
      ))}
    </svg>
  );
}

export default function GoldenRatio() {
  const [s, set, reset] = useSaved('design-golden', START);
  const ok = Number.isFinite(s.value) && s.value > 0;
  const g = ok ? golden(s.value, s.from) : null;
  const t = s.font > 0 && s.width > 0 ? goldenType(s.font, s.width) : null;
  const copy = s.mode === 'split' ? () => (g ? `Total ${fmt(g.total)}\nLonger part ${fmt(g.long)}\nShorter part ${fmt(g.short)}\nNext size up ${fmt(g.bigger)}` : '') : () => (t ? `font-size: ${s.font}px;\nline-height: ${t.lineHeight}px;\nmax-width: ${t.idealWidth}px;` : '');
  return (
    <CalcLayout
      onReset={reset}
      copy={copy}
      copyLabel={s.mode === 'split' ? 'Copy results' : 'Copy CSS'}
      panel={
        <>
          <Segmented label="Use it for" name="gr-mode" value={s.mode} options={[{ value: 'split', label: 'Sizes' }, { value: 'type', label: 'Text' }]} onChange={(mode: Mode) => set({ mode })} />
          <p className="m-0 text-[13px] text-ink2 tabular-nums">φ = {PHI.toFixed(6)}</p>
        </>
      }
    >
      {s.mode === 'split' ? (
        <>
          <section className="card flex flex-col gap-3 p-3.5">
            <NumInput big label="Length" value={s.value} onChange={(value) => set({ value })} min={0} />
            <Segmented label="This length is" name="gr-from" value={s.from} options={[{ value: 'total', label: 'The whole' }, { value: 'long', label: 'The longer part' }, { value: 'short', label: 'The shorter part' }]} onChange={(from: GoldenFrom) => set({ from })} />
          </section>
          {g && (
            <>
              <Answer label="Split by the golden ratio" value={`${fmt(g.long)} + ${fmt(g.short)}`} sub={`Together ${fmt(g.total)}. The longer part is ${PHI.toFixed(3)}× the shorter.`} />
              <section className="card p-3.5" data-bar>
                <div className="flex h-10 overflow-hidden rounded-md text-[12px] font-medium text-white">
                  <span className="flex items-center justify-center bg-accent-strong" style={{ width: `${(g.long / g.total) * 100}%` }}>
                    {fmt(g.long)}
                  </span>
                  <span className="flex items-center justify-center bg-accent-strong/55" style={{ width: `${(g.short / g.total) * 100}%` }}>
                    {fmt(g.short)}
                  </span>
                </div>
              </section>
              <Rows rows={[['The whole', fmt(g.total), 'total'], ['Longer part', fmt(g.long), 'long'], ['Shorter part', fmt(g.short), 'short'], ['Next size up', fmt(g.bigger), 'bigger'], ['Golden rectangle', `${fmt(g.total)} × ${fmt(g.long)}`, 'rect']]} />
              <section className="card p-3.5">
                <Spiral />
              </section>
            </>
          )}
        </>
      ) : (
        <>
          <section className="card grid gap-3 p-3.5 sm:grid-cols-2">
            <NumInput label="Font size" value={s.font} onChange={(font) => set({ font })} unit="px" min={1} />
            <NumInput label="Line width" value={s.width} onChange={(width) => set({ width })} unit="px" min={1} />
          </section>
          {t && (
            <>
              <Answer label="Line height" value={`${t.lineHeight}px`} sub={`${t.ratio} times the font size, for lines ${s.width}px wide`} />
              <Rows rows={[['Best line width for this size', `${t.idealWidth}px`, 'ideal'], ['Heading one step up', `${fmt(s.font * PHI)}px`, 'h-up'], ['Small text one step down', `${fmt(s.font / PHI)}px`, 'h-down']]} />
              <section className="card p-3.5">
                <p className="m-0 text-ink" style={{ fontSize: s.font, lineHeight: `${t.lineHeight}px`, maxWidth: s.width }} data-sample>
                  Good spacing between lines makes long reading easier. Too tight and the eye slips to the wrong line; too loose and the paragraph falls apart. This sample uses the line height worked out above.
                </p>
              </section>
            </>
          )}
        </>
      )}
    </CalcLayout>
  );
}
