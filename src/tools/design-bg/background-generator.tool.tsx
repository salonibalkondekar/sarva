import { useMemo } from 'react';
import { CopyBtn, NumInput, PickGrid, ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { toHex } from '../../lib/design/color.ts';
import { randomColors } from '../../lib/design/palette.ts';
import { rasterize } from '../../lib/design/svg.ts';
import { BG_KINDS, backgroundSvg, svgUrl, type Background, type BgKind } from '../../lib/design/backgrounds.ts';
import { canvasBlob, ColorIn } from '../design-color/common.tsx';
import { SvgImg } from '../design-svg/common.tsx';

const SIZES = [
  { value: '1920x1080', label: 'Desktop 1920 × 1080' },
  { value: '2560x1440', label: 'Large 2560 × 1440' },
  { value: '1080x1920', label: 'Phone 1080 × 1920' },
  { value: '1200x630', label: 'Link preview 1200 × 630' },
  { value: '1080x1080', label: 'Square 1080 × 1080' },
  { value: 'custom', label: 'Your own size' },
];
const START = { kind: 'waves' as BgKind, colors: ['#fef6e4', '#f3d2c1', '#f582ae', '#8bd3dd', '#001858'], seed: 11, amount: 4, wildness: 50, flip: false, size: '1920x1080', w: 1600, h: 900 };
const roll = () => Math.floor(Math.random() * 1e9);

export default function BackgroundGenerator() {
  const [s, set, reset] = useSaved('design-bg', START);
  const [W, H] = s.size === 'custom' ? [s.w, s.h] : s.size.split('x').map(Number);
  const ok = W >= 16 && H >= 16 && W <= 8192 && H <= 8192;
  const bg: Background = s;
  const svg = useMemo(() => (ok ? backgroundSvg(bg, W, H) : ''), [JSON.stringify(bg), W, H, ok]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = `background-${s.kind}-${W}x${H}`;
  const savePng = async () => downloadBlob(await canvasBlob(await rasterize(svg, W, H)), `${name}.png`);
  const recolor = () => {
    set({ colors: randomColors(roll(), s.colors.length).map((c) => toHex(c)) });
  };

  return (
    <ToolLayout
      mainLabel="Background"
      wide
      actions={
        <>
          <ResetBtn onClick={reset} />
          <button type="button" className="btn" onClick={() => set({ seed: roll() })} data-roll>
            New shapes
          </button>
          <button type="button" className="btn" onClick={recolor}>
            New colours
          </button>
          <button type="button" className="btn" disabled={!ok} onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`)}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            Save SVG
          </button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={savePng}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            Save PNG
          </button>
        </>
      }
      panel={
        <>
          <PickGrid label="Style" value={s.kind} options={BG_KINDS} columns={3} onChange={(kind) => set({ kind })} />
          <Slider label="How many" value={s.amount} min={1} max={10} onChange={(amount) => set({ amount })} />
          <Slider label="Wildness" value={s.wildness} min={0} max={100} onChange={(wildness) => set({ wildness })} format={(v) => `${v}%`} />
          {(s.kind === 'waves' || s.kind === 'peaks') && <Check label="Hang from the top" checked={s.flip} onChange={(flip) => set({ flip })} />}
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" data-colors>
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Colours</legend>
            {s.colors.map((c, i) => (
              <div key={i} className="flex items-end gap-1.5">
                <div className="min-w-0 flex-1">
                  <ColorIn compact hideLabel label={i === 0 ? 'Base colour' : `Colour ${i + 1}`} value={c} onChange={(v) => set({ colors: s.colors.map((x, j) => (j === i ? v : x)) })} />
                </div>
                <button type="button" className="icon-btn h-9 w-9 flex-none" aria-label={`Remove colour ${i + 1}`} disabled={s.colors.length <= 2} onClick={() => set({ colors: s.colors.filter((_, j) => j !== i) })}>
                  ×
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost" disabled={s.colors.length >= 6} onClick={() => set({ colors: [...s.colors, toHex(randomColors(roll(), 1)[0])] })}>
              Add a colour
            </button>
          </fieldset>
          <PickGrid label="Size" value={s.size} options={SIZES} columns={1} onChange={(size) => set({ size })} />
          {s.size === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <NumInput label="Width" value={s.w} onChange={(w) => set({ w })} unit="px" min={16} max={8192} integer />
              <NumInput label="Height" value={s.h} onChange={(h) => set({ h })} unit="px" min={16} max={8192} integer />
            </div>
          )}
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-3">
        <section className="checker flex min-h-[300px] items-center justify-center overflow-hidden rounded-xl border border-line p-4" data-stage>
          {ok && <SvgImg text={svg} alt="Background preview" className="max-h-[62vh] max-w-full rounded-md shadow-sm" style={{ aspectRatio: `${W} / ${H}` }} />}
        </section>
        <section className="card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]">
          <span className="text-ink2 tabular-nums" data-dims>
            {ok ? `${W} × ${H} px` : 'Pick a size from 16 to 8192 px'}
          </span>
          <span className="flex gap-2">
            <CopyBtn small label="Copy SVG" text={() => svg} />
            <CopyBtn small label="Copy CSS" text={() => `background: ${svgUrl(svg)} center / cover no-repeat;`} />
          </span>
        </section>
      </div>
    </ToolLayout>
  );
}
