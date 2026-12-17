import { useRef } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { toHex } from '../../lib/design/color.ts';
import { colorAt, cssBlock, paint, PRESETS, START, tailwind, toCss, type Blend, type Grad, type GradType } from '../../lib/design/gradient.ts';
import { randomColors } from '../../lib/design/palette.ts';
import { canvasBlob, ColorIn } from './common.tsx';

const SIZES = ['1920x1080', '1080x1080', '1080x1920', '3840x2160'] as const;
type Size = (typeof SIZES)[number];
type Out = 'css' | 'tailwind';

/** The stops on a bar: drag to move, click the bar to add, arrows to nudge, Delete to remove. */
function StopBar({ g, sel, onSel, onChange }: { g: Grad; sel: number; onSel: (i: number) => void; onChange: (stops: Grad['stops'], sel?: number) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const posAt = (x: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.round(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)));
  };
  const move = (i: number, pos: number) => onChange(g.stops.map((s, j) => (j === i ? { ...s, pos } : s)));
  const remove = (i: number) => g.stops.length > 2 && onChange(g.stops.filter((_, j) => j !== i), Math.max(0, i - 1));
  const lin = toCss({ ...g, type: 'linear', angle: 90, repeat: false }).value;
  return (
    <div className="relative px-2 pt-1 pb-1">
      <div
        ref={bar}
        className="checker h-9 cursor-copy rounded-lg border border-line-strong"
        data-bar
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget || g.stops.length >= 10) return;
          const pos = posAt(e.clientX);
          onChange([...g.stops, { color: toHex(colorAt(g.stops, pos, g.blend)), pos }], g.stops.length);
          // let the keyboard carry on with the new stop
          const next = g.stops.length;
          requestAnimationFrame(() => bar.current?.parentElement?.querySelector<HTMLElement>(`[data-stop="${next}"]`)?.focus());
        }}
      >
        <div className="pointer-events-none h-full w-full rounded-[7px]" style={{ background: lin }} />
      </div>
      {g.stops.map((s, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Stop ${i + 1}: ${s.color} at ${s.pos}%`}
          aria-pressed={i === sel}
          data-stop={i}
          className={`absolute top-0 h-11 w-4 -translate-x-1/2 cursor-ew-resize rounded-md border-2 shadow ${i === sel ? 'border-accent-strong ring-2 ring-accent-strong/40' : 'border-white'}`}
          style={{ left: `calc(${s.pos}% * (100% - 16px) / 100% + 8px)`, background: s.color }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            onSel(i);
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(i, posAt(e.clientX))}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 10 : 1;
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              move(i, Math.min(100, Math.max(0, s.pos + (e.key === 'ArrowLeft' ? -step : step))));
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
              e.preventDefault();
              remove(i);
            }
          }}
        />
      ))}
    </div>
  );
}

export default function GradientGenerator() {
  const [s, set, reset] = useSaved('design-gradient', { ...START, sel: 0, png: '1920x1080' as Size, out: 'css' as Out });
  const g: Grad = s;
  const sel = Math.min(s.sel, s.stops.length - 1);
  const stop = s.stops[sel];
  const { value } = toCss(g);
  const block = cssBlock(g);
  const code = s.out === 'css' ? block : tailwind(g);

  const random = () => {
    const n = 2 + Math.floor(Math.random() * 2);
    const cols = randomColors(Math.floor(Math.random() * 1e9), n);
    set({ stops: cols.map((c, i) => ({ color: toHex(c), pos: Math.round((i / (n - 1)) * 100) })), angle: Math.round(Math.random() * 24) * 15, sel: 0 });
  };
  const savePng = async () => {
    const [w, h] = s.png.split('x').map(Number);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d')!, g, w, h);
    downloadBlob(await canvasBlob(c), `gradient-${w}x${h}.png`);
  };

  return (
    <ToolLayout
      mainLabel="Gradient"
      actions={
        <>
          <ResetBtn onClick={reset} />
          <button type="button" className="btn" onClick={random}>
            Random
          </button>
          <button type="button" className="btn" onClick={savePng}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            Save PNG
          </button>
          <CopyBtn primary label="Copy CSS" text={() => code} />
        </>
      }
      panel={
        <>
          <Segmented label="Type" name="gg-type" value={s.type} options={[{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }, { value: 'conic', label: 'Conic' }]} onChange={(type: GradType) => set({ type })} />
          {s.type !== 'radial' && <Slider label={s.type === 'linear' ? 'Angle' : 'Start angle'} value={s.angle} min={0} max={360} onChange={(angle) => set({ angle })} format={(v) => `${v}°`} />}
          {s.type === 'radial' && <Segmented label="Shape" name="gg-shape" value={s.shape} options={[{ value: 'ellipse', label: 'Ellipse' }, { value: 'circle', label: 'Circle' }]} onChange={(shape) => set({ shape })} />}
          {s.type !== 'linear' && (
            <>
              <Slider label="Centre across" value={s.x} min={0} max={100} onChange={(x) => set({ x })} format={(v) => `${v}%`} />
              <Slider label="Centre down" value={s.y} min={0} max={100} onChange={(y) => set({ y })} format={(v) => `${v}%`} />
            </>
          )}
          <Segmented label="Mix colours in" name="gg-blend" value={s.blend} options={[{ value: 'srgb', label: 'sRGB' }, { value: 'oklab', label: 'OKLab' }, { value: 'oklch', label: 'OKLCH' }]} onChange={(blend: Blend) => set({ blend })} />
          <Check label="Repeat" checked={s.repeat} onChange={(repeat) => set({ repeat })} />
          {s.repeat && <Slider label="Repeat every" value={s.size} min={s.type === 'conic' ? 5 : 8} max={s.type === 'conic' ? 180 : 400} onChange={(size) => set({ size })} format={(v) => (s.type === 'conic' ? `${v}°` : `${v}px`)} />}
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Starting points</legend>
            <div className="grid grid-cols-4 gap-1.5">
              {PRESETS.map((p) => {
                const pg = { ...START, ...p.g } as Grad;
                return (
                  <button key={p.name} type="button" title={p.name} aria-label={p.name} className="h-10 rounded-md border border-line hover:border-accent-strong" style={{ background: toCss(pg).value }} onClick={() => set({ ...START, ...p.g, sel: 0 })} />
                );
              })}
            </div>
          </fieldset>
          <Segmented label="PNG size" name="gg-png" columns={2} value={s.png} options={SIZES.map((v) => ({ value: v, label: v.replace('x', ' × ') }))} onChange={(png) => set({ png })} />
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-3">
        <div className="checker h-[300px] overflow-hidden rounded-xl border border-line">
          <div className="h-full w-full" style={{ background: value }} data-preview />
        </div>
        <section className="card flex flex-col gap-3 p-3.5">
          <StopBar g={g} sel={sel} onSel={(i) => set({ sel: i })} onChange={(stops, i) => set({ stops, ...(i !== undefined ? { sel: i } : {}) })} />
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_200px_auto]">
            <ColorIn label={`Stop ${sel + 1} colour`} value={stop.color} onChange={(color) => set({ stops: s.stops.map((x, j) => (j === sel ? { ...x, color } : x)) })} />
            <Slider label="Position" value={stop.pos} min={0} max={100} onChange={(pos) => set({ stops: s.stops.map((x, j) => (j === sel ? { ...x, pos } : x)) })} format={(v) => `${v}%`} />
            <button type="button" className="btn btn-ghost" disabled={s.stops.length <= 2} onClick={() => set({ stops: s.stops.filter((_, j) => j !== sel), sel: Math.max(0, sel - 1) })}>
              Remove stop
            </button>
          </div>
        </section>
        <section className="card overflow-hidden" data-code>
          <div className="flex items-center border-b border-line px-3 py-1.5">
            <div className="w-[200px]">
              <Segmented label="Code" hideLabel name="gg-out" value={s.out} options={[{ value: 'css', label: 'CSS' }, { value: 'tailwind', label: 'Tailwind' }]} onChange={(out) => set({ out })} />
            </div>
          </div>
          <pre className="m-0 overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-all text-ink" data-out>
            {code}
          </pre>
        </section>
      </div>
    </ToolLayout>
  );
}
