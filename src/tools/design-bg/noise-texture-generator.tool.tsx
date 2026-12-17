import { useEffect, useRef, useState, type RefObject } from 'react';
import { CopyBtn, PickGrid, ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Check, Icon, Slider } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { paintTexture, TEX_KINDS, TEX_START, type TexKind, type Texture } from '../../lib/design/texture.ts';
import { canvasBlob, ColorIn } from '../design-color/common.tsx';

const LOOKS: Record<TexKind, Pick<Texture, 'dark' | 'light' | 'scale' | 'detail' | 'contrast' | 'grain'>> = {
  grain: { dark: '#1c1917', light: '#f5f5f4', scale: 5, detail: 1, contrast: 40, grain: 0 },
  clouds: { dark: '#5b7fcf', light: '#f1f5ff', scale: 6, detail: 5, contrast: 55, grain: 0 },
  paper: { dark: '#c8bda8', light: '#fbf8f1', scale: 5, detail: 4, contrast: 50, grain: 20 },
  concrete: { dark: '#5f5f5f', light: '#c4c4c2', scale: 4, detail: 5, contrast: 55, grain: 30 },
  marble: { dark: '#3f3f46', light: '#fafafa', scale: 6, detail: 5, contrast: 55, grain: 5 },
  wood: { dark: '#6b4226', light: '#d39b62', scale: 6, detail: 3, contrast: 55, grain: 10 },
};
const SIZES = [256, 512, 1024, 2048];
const START = { ...TEX_START, size: 512, tiled: true, fmt: 'png' as 'png' | 'webp' };

export default function NoiseTexture() {
  const [s, set, reset] = useSaved('design-texture', START);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const t: Texture = s;
  const preview = Math.min(512, s.size);
  const key = JSON.stringify({ ...t, size: undefined, tiled: undefined, fmt: undefined });

  useEffect(() => {
    const id = setTimeout(() => {
      const c = canvas.current;
      if (!c) return;
      c.width = c.height = preview;
      c.getContext('2d')!.putImageData(paintTexture(t, preview), 0, 0);
      c.dataset.drawn = key;
    }, 60);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, preview]);

  const file = `texture-${s.kind}-${s.size}.${s.fmt}`;
  const save = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    const c = document.createElement('canvas');
    c.width = c.height = s.size;
    c.getContext('2d')!.putImageData(paintTexture(t, s.size), 0, 0);
    const blob = s.fmt === 'png' ? await canvasBlob(c) : await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/webp', 0.9));
    downloadBlob(blob, file);
    setBusy(false);
  };
  const css = `background-image: url("${file}");\nbackground-repeat: repeat;\nbackground-size: ${s.size / 2}px ${s.size / 2}px; /* sharp on high-density screens */`;

  return (
    <ToolLayout
      mainLabel="Texture"
      wide
      actions={
        <>
          <ResetBtn onClick={reset} />
          <button type="button" className="btn" onClick={() => set({ seed: Math.floor(Math.random() * 1e9) })}>
            New pattern
          </button>
          <CopyBtn label="Copy CSS" text={() => css} />
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
            {busy ? 'Saving…' : `Save ${s.fmt === 'png' ? 'PNG' : 'WebP'}`}
          </button>
        </>
      }
      panel={
        <>
          <PickGrid label="Texture" value={s.kind} options={TEX_KINDS} columns={2} onChange={(kind) => set({ kind, ...LOOKS[kind] })} />
          <ColorIn compact label="Dark colour" value={s.dark} onChange={(dark) => set({ dark })} />
          <ColorIn compact label="Light colour" value={s.light} onChange={(light) => set({ light })} />
          {s.kind !== 'grain' && <Slider label="Feature size" value={s.scale} min={1} max={10} onChange={(scale) => set({ scale })} />}
          {s.kind !== 'grain' && <Slider label="Detail" value={s.detail} min={1} max={6} onChange={(detail) => set({ detail })} />}
          <Slider label="Contrast" value={s.contrast} min={0} max={100} onChange={(contrast) => set({ contrast })} format={(v) => `${v}%`} />
          {s.kind !== 'grain' && <Slider label="Speckle" value={s.grain} min={0} max={100} onChange={(grain) => set({ grain })} format={(v) => `${v}%`} />}
          <Segmented label="Size" name="tx-size" value={s.size} options={SIZES.map((v) => ({ value: v, label: String(v) }))} onChange={(size) => set({ size })} />
          <Segmented label="Format" name="tx-fmt" value={s.fmt} options={[{ value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }]} onChange={(fmt) => set({ fmt })} />
          <Check label="Show it repeating" checked={s.tiled} onChange={(tiled) => set({ tiled })} />
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-3">
        <section className="flex min-h-[420px] items-center justify-center overflow-hidden rounded-xl border border-line bg-surface2 p-4" data-stage>
          <div className={s.tiled ? 'grid grid-cols-2' : ''} style={{ width: s.tiled ? 'min(100%, 512px)' : 'min(100%, 400px)' }}>
            <canvas ref={canvas} className="block aspect-square w-full" aria-label="Texture preview" data-tex />
            {s.tiled &&
              [1, 2, 3].map((i) => (
                <CanvasCopy key={i} from={canvas} stamp={key + preview} />
              ))}
          </div>
        </section>
        <section className="card px-3.5 py-2.5 text-[13px]">
          <span className="text-ink2 tabular-nums" data-dims>
            {s.size} × {s.size} px · repeats without seams
          </span>
        </section>
      </div>
    </ToolLayout>
  );
}

/** A copy of the preview, to show how the tile repeats. */
function CanvasCopy({ from, stamp }: { from: RefObject<HTMLCanvasElement | null>; stamp: string }) {
  const me = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const id = setTimeout(() => {
      const src = from.current, dst = me.current;
      if (!src || !dst) return;
      dst.width = src.width;
      dst.height = src.height;
      dst.getContext('2d')!.drawImage(src, 0, 0);
    }, 120);
    return () => clearTimeout(id);
  }, [from, stamp]);
  return <canvas ref={me} className="block aspect-square w-full" aria-hidden="true" />;
}
