import type { CSSProperties, ReactNode } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, ResetBtn } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import type { Shadow } from '../../lib/design/css.ts';
import { ColorIn } from '../design-color/common.tsx';

export type StageBg = 'light' | 'dark' | 'colour' | 'checks';
const BG: Record<StageBg, CSSProperties> = {
  light: { background: '#f1f2f4' },
  dark: { background: '#18181b' },
  colour: { background: 'radial-gradient(at 15% 20%, #ff8a65 0, transparent 50%), radial-gradient(at 85% 25%, #4fc3f7 0, transparent 50%), radial-gradient(at 60% 90%, #9575cd 0, transparent 55%), #fde7d9' },
  checks: { backgroundColor: '#fff', backgroundImage: 'conic-gradient(#e4e4e7 25%, transparent 0 50%, #e4e4e7 0 75%, transparent 0)', backgroundSize: '20px 20px' },
};
const LABEL: Record<StageBg, string> = { light: 'Light', dark: 'Dark', colour: 'Colour', checks: 'Checks' };

/** The preview area, with a choice of what sits behind. */
export function Stage({ bg, onBg, children, height = 320, options = ['light', 'dark', 'colour'], style }: { bg: StageBg; onBg: (b: StageBg) => void; children: ReactNode; height?: number; options?: StageBg[]; style?: CSSProperties }) {
  return (
    <section className="relative flex items-center justify-center overflow-hidden rounded-xl border border-line p-6" style={{ ...BG[bg], minHeight: height, ...style }} data-stage>
      <div className="absolute top-2 right-2 flex gap-1 rounded-lg bg-white/80 p-1 shadow-sm backdrop-blur" role="group" aria-label="Behind the preview">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={o === bg} title={LABEL[o]} aria-label={LABEL[o]} onClick={() => onBg(o)} className={`h-5 w-5 rounded border ${o === bg ? 'border-zinc-900 ring-1 ring-zinc-900' : 'border-zinc-300'}`} style={BG[o]} />
        ))}
      </div>
      {children}
    </section>
  );
}

/** The code, with optional tabs (CSS, Tailwind…). */
export function CodeBox<T extends string>({ code, tabs, tab, onTab }: { code: string; tabs?: { value: T; label: string }[]; tab?: T; onTab?: (t: T) => void }) {
  return (
    <section className="card overflow-hidden" data-code>
      {tabs && tab && onTab && (
        <div className="flex items-center border-b border-line px-3 py-1.5">
          <div style={{ width: tabs.length * 104, maxWidth: "100%" }}>
            <Segmented label="Code" hideLabel name="code-tab" value={tab} options={tabs} onChange={onTab} />
          </div>
        </div>
      )}
      <pre className="m-0 max-h-[420px] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-all text-ink" data-out>
        {code}
      </pre>
    </section>
  );
}

/** Preview on the left, controls in the panel, Copy CSS in the top bar. */
export function CssTool({ label, code, onReset, panel, children, actions, copyLabel = 'Copy CSS', onFiles, overlayText }: { label: string; code: () => string; onReset: () => void; panel: ReactNode; children: ReactNode; actions?: ReactNode; copyLabel?: string; onFiles?: (f: File[]) => void; overlayText?: string }) {
  return (
    <ToolLayout
      mainLabel={label}
      wide
      onFiles={onFiles}
      overlayText={overlayText}
      actions={
        <>
          <ResetBtn onClick={onReset} />
          {actions}
          <CopyBtn primary label={copyLabel} text={code} />
        </>
      }
      panel={panel}
    >
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-3">{children}</div>
    </ToolLayout>
  );
}

export const TW_TABS = [
  { value: 'css' as const, label: 'CSS' },
  { value: 'tailwind' as const, label: 'Tailwind' },
];

export const DOWNLOAD = 'M12 4v12M6 10l6 6 6-6M4 20h16';

/** Layer picker plus the controls for the picked shadow. */
export function ShadowLayers({ layers, sel, onSel, onChange, text, fresh }: { layers: Shadow[]; sel: number; onSel: (i: number) => void; onChange: (l: Shadow[], sel?: number) => void; text?: boolean; fresh: Shadow }) {
  const i = Math.min(sel, layers.length - 1);
  const l = layers[i];
  const edit = (p: Partial<Shadow>) => onChange(layers.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <>
      <fieldset className="m-0 flex flex-col border-0 p-0" data-layers>
        <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Layers</legend>
        <div className="flex flex-wrap gap-1.5">
          {layers.map((_, j) => (
            <button key={j} type="button" aria-pressed={j === i} data-layer={j} className={`h-8 min-w-9 rounded-lg border px-2 text-[13px] font-medium tabular-nums ${j === i ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => onSel(j)}>
              {j + 1}
            </button>
          ))}
          <button type="button" className="h-8 rounded-lg border border-dashed border-line-strong px-2.5 text-[13px] font-medium text-ink2 hover:text-ink disabled:opacity-40" disabled={layers.length >= 8} onClick={() => onChange([...layers, { ...(l ?? fresh) }], layers.length)}>
            Add layer
          </button>
          <button type="button" className="h-8 rounded-lg px-2.5 text-[13px] font-medium text-ink2 hover:bg-surface2 hover:text-ink disabled:opacity-40" disabled={layers.length <= 1} onClick={() => onChange(layers.filter((_, j) => j !== i), Math.max(0, i - 1))}>
            Remove
          </button>
        </div>
      </fieldset>
      {l && (
        <>
          <Slider label="Across" value={l.x} min={-80} max={80} onChange={(x) => edit({ x })} format={(v) => `${v}px`} />
          <Slider label="Down" value={l.y} min={-80} max={80} onChange={(y) => edit({ y })} format={(v) => `${v}px`} />
          <Slider label="Blur" value={l.blur} min={0} max={120} onChange={(blur) => edit({ blur })} format={(v) => `${v}px`} />
          {!text && <Slider label="Spread" value={l.spread} min={-40} max={40} onChange={(spread) => edit({ spread })} format={(v) => `${v}px`} />}
          <ColorIn compact label="Colour" value={l.color} onChange={(color) => edit({ color })} />
          <Slider label="Opacity" value={l.alpha} min={0} max={100} onChange={(alpha) => edit({ alpha })} format={(v) => `${v}%`} />
          {!text && <Check label="Inside the box" checked={l.inset} onChange={(inset) => edit({ inset })} />}
        </>
      )}
    </>
  );
}

/** Small picture buttons for starting points. */
export function Presets<T>({ items, onPick, render, columns = 4 }: { items: { name: string; value: T }[]; onPick: (v: T) => void; render: (v: T) => ReactNode; columns?: number }) {
  return (
    <fieldset className="m-0 flex flex-col border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Starting points</legend>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {items.map((p) => (
          <button key={p.name} type="button" title={p.name} aria-label={p.name} data-preset={p.name} className="flex h-12 items-center justify-center overflow-hidden rounded-md border border-line bg-surface2 hover:border-accent-strong" onClick={() => onPick(p.value)}>
            {render(p.value)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
