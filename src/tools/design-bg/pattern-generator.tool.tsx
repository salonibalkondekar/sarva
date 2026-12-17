import { CopyBtn, ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { rasterize } from '../../lib/design/svg.ts';
import { svgUrl, TILE_KINDS, tiledSvg, tileSvg, type Tile, type TileKind } from '../../lib/design/backgrounds.ts';
import { canvasBlob, ColorIn } from '../design-color/common.tsx';

const START: Tile & { big: string; out: 'css' | 'svg' } = { kind: 'hexagons', fg: '#0f766e', fg2: '#f59e0b', bg: '#ecfdf5', clear: false, size: 40, stroke: 2, scale: 90, seed: 3, big: '1920x1080', out: 'css' };
const STROKED = new Set<TileKind>(['grid', 'plus', 'hexagons', 'waves', 'zigzag', 'rings', 'bricks']);
const SCALED = new Set<TileKind>(['dots', 'plus', 'hexagons', 'waves', 'zigzag', 'rings', 'diamonds', 'stars', 'confetti']);
const TWO = new Set<TileKind>(['triangles', 'confetti']);

export default function PatternGenerator() {
  const [s, set, reset] = useSaved('design-svg-pattern', START);
  const tile = tileSvg(s);
  const url = svgUrl(tile.svg);
  const css = [s.clear ? '' : `background-color: ${s.bg};`, `background-image: ${url};`, `background-size: ${tile.w}px ${tile.h}px;`].filter(Boolean).join('\n');
  const code = s.out === 'css' ? css : tile.svg;
  const [BW, BH] = s.big.split('x').map(Number);
  const savePng = async (whole: boolean) => {
    const w = whole ? BW : tile.w * 2, h = whole ? BH : tile.h * 2;
    const svg = whole ? tiledSvg(s, BW, BH) : tile.svg;
    downloadBlob(await canvasBlob(await rasterize(svg, w, h)), whole ? `pattern-${s.kind}-${BW}x${BH}.png` : `pattern-${s.kind}-tile@2x.png`);
  };

  return (
    <ToolLayout
      mainLabel="Pattern"
      wide
      actions={
        <>
          <ResetBtn onClick={reset} />
          {s.kind === 'confetti' && (
            <button type="button" className="btn" onClick={() => set({ seed: Math.floor(Math.random() * 1e9) })}>
              Scatter again
            </button>
          )}
          <button type="button" className="btn" onClick={() => set({ fg: s.bg, bg: s.fg })}>
            Swap colours
          </button>
          <button type="button" className="btn" onClick={() => downloadBlob(new Blob([tile.svg], { type: 'image/svg+xml' }), `pattern-${s.kind}-tile.svg`)}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            Save tile
          </button>
          <CopyBtn primary label={s.out === 'css' ? 'Copy CSS' : 'Copy SVG'} text={() => code} />
        </>
      }
      panel={
        <>
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">Pattern</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {TILE_KINDS.map((k) => {
                const t = tileSvg({ ...s, kind: k.value, size: 14, stroke: Math.max(1, s.stroke / 2) });
                return (
                  <button key={k.value} type="button" aria-pressed={k.value === s.kind} data-kind={k.value} onClick={() => set({ kind: k.value })} className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[12px] font-medium whitespace-nowrap ${k.value === s.kind ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`}>
                    <span className="h-9 w-full rounded border border-line" style={{ backgroundColor: s.clear ? undefined : s.bg, backgroundImage: svgUrl(t.svg), backgroundSize: `${t.w}px ${t.h}px` }} />
                    {k.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <ColorIn compact label="Shapes" value={s.fg} onChange={(fg) => set({ fg })} />
          {TWO.has(s.kind) && <ColorIn compact label="Second shapes" value={s.fg2} onChange={(fg2) => set({ fg2 })} />}
          {!s.clear && <ColorIn compact label="Background" value={s.bg} onChange={(bg) => set({ bg })} />}
          <Check label="See-through background" checked={s.clear} onChange={(clear) => set({ clear })} />
          <Slider label="Tile size" value={s.size} min={8} max={160} onChange={(size) => set({ size })} format={(v) => `${v}px`} />
          {SCALED.has(s.kind) && <Slider label="Shape size" value={s.scale} min={10} max={100} onChange={(scale) => set({ scale })} format={(v) => `${v}%`} />}
          {STROKED.has(s.kind) && <Slider label="Line width" value={s.stroke} min={0.5} max={12} step={0.5} onChange={(stroke) => set({ stroke })} format={(v) => `${v}px`} />}
          <Segmented label="Full picture size" name="pg-big" columns={2} value={s.big} options={[{ value: '1920x1080', label: '1920 × 1080' }, { value: '2560x1440', label: '2560 × 1440' }, { value: '1080x1920', label: '1080 × 1920' }, { value: '1080x1080', label: '1080 × 1080' }]} onChange={(big) => set({ big })} />
          <div className="flex flex-col gap-1.5">
            <button type="button" className="btn" onClick={() => savePng(true)}>
              Save full picture (PNG)
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => savePng(false)}>
              Save tile (PNG, 2×)
            </button>
          </div>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-3">
        <section className={`min-h-[380px] rounded-xl border border-line ${s.clear ? 'checker' : ''}`} data-stage>
          <div className="h-full min-h-[380px] w-full rounded-xl" style={{ backgroundColor: s.clear ? undefined : s.bg, backgroundImage: url, backgroundSize: `${tile.w}px ${tile.h}px` }} data-preview />
        </section>
        <section className="card overflow-hidden" data-code>
          <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
            <div className="w-[208px]">
              <Segmented label="Code" hideLabel name="pg-out" value={s.out} options={[{ value: 'css', label: 'CSS' }, { value: 'svg', label: 'SVG tile' }]} onChange={(out) => set({ out })} />
            </div>
            <span className="text-[12px] text-muted tabular-nums" data-tile>
              Tile {tile.w} × {tile.h} px
            </span>
          </div>
          <pre className="m-0 max-h-[240px] overflow-auto p-3.5 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-all text-ink" data-out>
            {code}
          </pre>
        </section>
      </div>
    </ToolLayout>
  );
}
