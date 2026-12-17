import { useRef } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { toHex } from '../../lib/design/color.ts';
import { meshCss, meshImages, MESH_START, paintMesh, type MeshPoint } from '../../lib/design/mesh.ts';
import { NOISE, noiseUrl, paintNoise } from '../../lib/design/noise.ts';
import { randomColors } from '../../lib/design/palette.ts';
import { canvasBlob, ColorIn } from './common.tsx';

const SIZES = ['1920x1080', '1080x1080', '1080x1920', '3840x2160'] as const;
type Size = (typeof SIZES)[number];

export default function MeshGradientGenerator() {
  const [s, set, reset] = useSaved('design-mesh', { ...MESH_START, sel: 0, grain: false, grainAmount: 30, png: '1920x1080' as Size });
  const box = useRef<HTMLDivElement>(null);
  const sel = Math.min(s.sel, s.points.length - 1);
  const p = s.points[sel];
  const grainNoise = { ...NOISE, opacity: s.grainAmount / 100 };
  const grain = s.grain ? noiseUrl(grainNoise) : undefined;
  const code = meshCss(s, grain);
  const images = meshImages(s);
  if (grain) images.unshift(grain);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    const c = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
    return { x: c(((e.clientX - r.left) / r.width) * 100), y: c(((e.clientY - r.top) / r.height) * 100) };
  };
  const setPoint = (i: number, q: Partial<MeshPoint>) => set({ points: s.points.map((x, j) => (j === i ? { ...x, ...q } : x)) });
  const shuffle = () => {
    const n = 3 + Math.floor(Math.random() * 3);
    const cols = randomColors(Math.floor(Math.random() * 1e9), n + 1).map((c) => toHex(c));
    set({
      bg: cols[0],
      sel: 0,
      points: cols.slice(1).map((color) => ({ color, x: Math.round(Math.random() * 100), y: Math.round(Math.random() * 100), size: 40 + Math.round(Math.random() * 30) })),
    });
  };
  const savePng = async () => {
    const [w, h] = s.png.split('x').map(Number);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    paintMesh(ctx, s, w, h);
    if (s.grain) await paintNoise(ctx, grainNoise, w, h);
    downloadBlob(await canvasBlob(c), `mesh-gradient-${w}x${h}.png`);
  };

  return (
    <ToolLayout
      mainLabel="Mesh gradient"
      actions={
        <>
          <ResetBtn onClick={reset} />
          <button type="button" className="btn" onClick={shuffle}>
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
          <ColorIn label="Background" value={s.bg} onChange={(bg) => set({ bg })} compact />
          <Check label="Add grain" checked={s.grain} onChange={(g) => set({ grain: g })} />
          {s.grain && <Slider label="Grain" value={s.grainAmount} min={5} max={80} onChange={(grainAmount) => set({ grainAmount })} format={(v) => `${v}%`} />}
          <Segmented label="PNG size" name="mg-png" columns={2} value={s.png} options={SIZES.map((v) => ({ value: v, label: v.replace('x', ' × ') }))} onChange={(png) => set({ png })} />
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-3">
        <div
          ref={box}
          className="relative h-[340px] cursor-copy overflow-hidden rounded-xl border border-line select-none"
          style={{ backgroundColor: s.bg, backgroundImage: images.join(', ') }}
          data-preview
          onPointerDown={(e) => {
            if (e.target !== e.currentTarget || s.points.length >= 8) return;
            const cols = randomColors(Math.floor(Math.random() * 1e9), 1);
            set({ points: [...s.points, { ...at(e), color: toHex(cols[0]), size: 50 }], sel: s.points.length });
          }}
        >
          {s.points.map((q, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Point ${i + 1}: ${q.color}`}
              aria-pressed={i === sel}
              data-point={i}
              className={`absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-[3px] shadow-md ${i === sel ? 'border-white ring-2 ring-black/40' : 'border-white/90'}`}
              style={{ left: `${q.x}%`, top: `${q.y}%`, background: q.color }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                set({ sel: i });
              }}
              onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && setPoint(i, at(e))}
              onKeyDown={(e) => {
                const d = e.shiftKey ? 10 : 1;
                const k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
                if (k) {
                  e.preventDefault();
                  setPoint(i, { x: Math.min(100, Math.max(0, q.x + k[0])), y: Math.min(100, Math.max(0, q.y + k[1])) });
                }
              }}
            />
          ))}
        </div>
        {p && (
          <section className="card grid items-end gap-3 p-3.5 sm:grid-cols-[1fr_200px_auto]" data-point-edit>
            <ColorIn label={`Point ${sel + 1} colour`} value={p.color} onChange={(color) => setPoint(sel, { color })} />
            <Slider label="Spread" value={p.size} min={10} max={100} onChange={(size) => setPoint(sel, { size })} format={(v) => `${v}%`} />
            <button type="button" className="btn btn-ghost" disabled={s.points.length <= 1} onClick={() => set({ points: s.points.filter((_, j) => j !== sel), sel: Math.max(0, sel - 1) })}>
              Remove point
            </button>
          </section>
        )}
        <section className="card overflow-hidden" data-code>
          <pre className="m-0 max-h-[220px] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-all text-ink" data-out>
            {code}
          </pre>
        </section>
      </div>
    </ToolLayout>
  );
}
