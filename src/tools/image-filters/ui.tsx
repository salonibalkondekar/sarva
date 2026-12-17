import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CanvasView } from '../../ui/image/SingleImageTool.tsx';
import type { AnyCanvas } from '../../lib/image/convert.ts';
import type { Preset } from './presets.ts';

/** Preview with its own "Hold to compare" button (for tools that replace the main area). */
export function ComparePreview({ preview, original, children }: { preview: AnyCanvas | null; original: ImageBitmap; children?: ReactNode }) {
  const [orig, setOrig] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <button
          type="button"
          className="btn btn-ghost ml-auto"
          onPointerDown={() => setOrig(true)}
          onPointerUp={() => setOrig(false)}
          onPointerLeave={() => setOrig(false)}
          onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setOrig(true)}
          onKeyUp={() => setOrig(false)}
        >
          Hold to compare
        </button>
      </div>
      <CanvasView canvas={orig ? null : preview} original={original} />
    </>
  );
}

/** Small version of a picture for thumbnails. */
export function useSmall(bitmap: ImageBitmap, max = 120): ImageBitmap | null {
  const [small, setSmall] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    let live = true;
    const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    createImageBitmap(bitmap, { resizeWidth: Math.max(1, Math.round(bitmap.width * k)), resizeHeight: Math.max(1, Math.round(bitmap.height * k)), resizeQuality: 'high' }).then((b) => live && setSmall(b));
    return () => {
      live = false;
    };
  }, [bitmap, max]);
  return small;
}

/** A row of looks, each shown on a small copy of the picture. */
export function PresetGallery({ bitmap, presets, value, onPick, label }: { bitmap: ImageBitmap; presets: Preset[]; value: string; onPick: (id: string) => void; label: string }) {
  const small = useSmall(bitmap, 140);
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))' }}>
      {presets.map((p, i) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          aria-label={p.label}
          onClick={() => onPick(p.id)}
          className={`flex flex-col items-stretch gap-1 rounded-lg border bg-surface p-1.5 text-left ${value === p.id ? 'border-accent-strong ring-2 ring-accent-strong/40' : 'border-line hover:border-accent-strong'}`}
        >
          <Tile src={small} preset={p} delay={i * 30} scale={small ? small.width / bitmap.width : 1} />
          <span className="truncate px-0.5 text-[11px] font-medium text-ink2">{p.label}</span>
        </button>
      ))}
    </div>
  );
}

function Tile({ src, preset, delay, scale }: { src: ImageBitmap | null; preset: Preset; delay: number; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!src) return;
    const t = setTimeout(() => {
      const c = preset.run(src, scale);
      const el = ref.current;
      if (!el) return;
      el.width = c.width;
      el.height = c.height;
      el.getContext('2d')!.drawImage(c, 0, 0);
    }, delay);
    return () => clearTimeout(t);
  }, [src, preset, delay, scale]);
  return (
    <span className="flex aspect-square items-center justify-center overflow-hidden rounded bg-surface2">
      <canvas ref={ref} className="max-h-full max-w-full" aria-hidden="true" />
    </span>
  );
}

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Preview where the user can drag to mark an area (stored as 0–1 fractions). */
export function RegionPreview({ preview, region, onRegion }: { preview: AnyCanvas | null; region: Region | null; onRegion: (r: Region | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<Region | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !preview) return;
    el.width = preview.width;
    el.height = preview.height;
    el.getContext('2d')!.drawImage(preview, 0, 0);
  }, [preview]);
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const shown = draft ?? region;
  return (
    <div className="flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:20px_20px] p-3">
      <div className="relative max-w-full touch-none select-none">
        <canvas
          ref={ref}
          data-preview
          aria-label="Preview. Drag to mark an area."
          className="block max-h-[70vh] max-w-full cursor-crosshair"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = pos(e);
            setDraft({ ...start.current, w: 0, h: 0 });
          }}
          onPointerMove={(e) => {
            if (!start.current) return;
            const p = pos(e);
            const s = start.current;
            setDraft({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
          }}
          onPointerUp={() => {
            start.current = null;
            if (draft && draft.w > 0.01 && draft.h > 0.01) onRegion(draft);
            setDraft(null);
          }}
        />
        {shown && shown.w > 0 && (
          <div className="pointer-events-none absolute border-2 border-dashed border-accent-strong bg-accent-strong/10" style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }} />
        )}
      </div>
    </div>
  );
}
