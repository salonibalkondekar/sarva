import { useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import SingleImageTool from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, Slider } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas, toCanvas } from '../../lib/image/canvas.ts';
import { boxBlur, Stage, useDrag, type StagePoint } from './shared.tsx';

type Effect = 'blur' | 'pixelate' | 'box';
interface Region {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: 'rect' | 'ellipse';
  effect: Effect;
  strength: number;
  color: string;
}
interface S {
  regions: Region[];
  sel: string | null;
  /** Settings for the next region drawn. */
  next: Pick<Region, 'shape' | 'effect' | 'strength' | 'color'>;
}

/** Replaces the pixels of one region; nothing of the original is left there. */
function redactRegion(g: OffscreenCanvasRenderingContext2D, W: number, H: number, r: Region) {
  const x0 = Math.max(0, Math.floor(r.x * W));
  const y0 = Math.max(0, Math.floor(r.y * H));
  const x1 = Math.min(W, Math.ceil((r.x + r.w) * W));
  const y1 = Math.min(H, Math.ceil((r.y + r.h) * H));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 1 || h < 1) return;
  const patch = makeCanvas(w, h);
  const pg = ctx2d(patch);
  if (r.effect === 'box') {
    pg.fillStyle = r.color;
    pg.fillRect(0, 0, w, h);
  } else {
    const img = g.getImageData(x0, y0, w, h);
    const d = img.data;
    const long = Math.max(W, H);
    if (r.effect === 'pixelate') pixelate(d, w, h, Math.max(2, Math.round((0.008 + (r.strength / 100) * 0.05) * long)));
    else {
      const rad = Math.max(1, Math.round((0.004 + (r.strength / 100) * 0.03) * long));
      // Average into blocks first so no fine detail survives, then blur smooth.
      pixelate(d, w, h, Math.max(1, Math.round(rad / 2)));
      boxBlur(d, w, h, rad, 3);
    }
    pg.putImageData(img, 0, 0);
  }
  g.save();
  if (r.shape === 'ellipse') {
    g.beginPath();
    g.ellipse(x0 + w / 2, y0 + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    g.clip();
  }
  g.drawImage(patch, x0, y0);
  g.restore();
}

function pixelate(d: Uint8ClampedArray, w: number, h: number, block: number) {
  if (block < 2) return;
  for (let by = 0; by < h; by += block) {
    for (let bx = 0; bx < w; bx += block) {
      const ex = Math.min(w, bx + block);
      const ey = Math.min(h, by + block);
      const sum = [0, 0, 0, 0];
      for (let y = by; y < ey; y += 1) for (let x = bx; x < ex; x += 1) {
        const i = (y * w + x) * 4;
        sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; sum[3] += d[i + 3];
      }
      const n = (ex - bx) * (ey - by);
      for (let y = by; y < ey; y += 1) for (let x = bx; x < ex; x += 1) {
        const i = (y * w + x) * 4;
        d[i] = sum[0] / n; d[i + 1] = sum[1] / n; d[i + 2] = sum[2] / n; d[i + 3] = sum[3] / n;
      }
    }
  }
}

export function redact(src: ImageBitmap, s: S) {
  const c = toCanvas(src);
  const g = ctx2d(c);
  for (const r of s.regions) redactRegion(g, c.width, c.height, r);
  return c;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const id = () => Math.random().toString(36).slice(2, 9);
const EFFECTS = [{ value: 'blur' as const, label: 'Blur' }, { value: 'pixelate' as const, label: 'Pixelate' }, { value: 'box' as const, label: 'Solid box' }];

function Editor({ s, set, preview }: { s: S; set: (p: Partial<S>) => void; preview: Parameters<typeof Stage>[0]['canvas'] }) {
  const [draft, setDraft] = useState<{ a: StagePoint; b: StagePoint } | null>(null);
  const live = useRef(s);
  live.current = s;
  const update = (rid: string, patch: Partial<Region>) => set({ regions: live.current.regions.map((r) => (r.id === rid ? { ...r, ...patch } : r)) });
  const move = useDrag((dx, dy, st) => {
    const r = st as Region;
    update(r.id, { x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) });
  });
  const resize = useDrag((dx, dy, st) => {
    const { r, corner } = st as { r: Region; corner: string };
    let { x, y, w, h } = r;
    if (corner.includes('l')) { const nx = clamp(x + dx, 0, x + w - 0.01); w += x - nx; x = nx; } else w = clamp(w + dx, 0.01, 1 - x);
    if (corner.includes('t')) { const ny = clamp(y + dy, 0, y + h - 0.01); h += y - ny; y = ny; } else h = clamp(h + dy, 0.01, 1 - y);
    update(r.id, { x, y, w, h });
  });
  const key = (r: Region) => (e: KeyboardEvent) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      set({ regions: s.regions.filter((x) => x.id !== r.id), sel: null });
      return;
    }
    const st = e.shiftKey ? 0.05 : 0.01;
    const d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (!d) return;
    e.preventDefault();
    update(r.id, { x: clamp(r.x + d[0], 0, 1 - r.w), y: clamp(r.y + d[1], 0, 1 - r.h) });
  };
  const rect = (a: StagePoint, b: StagePoint) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  return (
    <Stage
      canvas={preview}
      cursor="crosshair"
      label="Preview: drag to cover an area"
      onPointerDown={(p) => setDraft({ a: p, b: p })}
      onPointerMove={(p) => draft && setDraft({ ...draft, b: p })}
      onPointerUp={(p) => {
        if (!draft) return;
        const r = rect(draft.a, p);
        setDraft(null);
        if (r.w < 0.01 || r.h < 0.01) return set({ sel: null });
        const nr: Region = { id: id(), ...r, ...s.next };
        set({ regions: [...s.regions, nr], sel: nr.id });
      }}
    >
      {s.regions.map((r, i) => {
        const on = r.id === s.sel;
        return (
          <div
            key={r.id}
            data-handle
            data-region={i}
            role="button"
            tabIndex={0}
            aria-label={`Area ${i + 1}`}
            aria-pressed={on}
            className={`absolute cursor-move border-2 ${on ? 'border-[var(--accent)]' : 'border-white/80'} ${r.shape === 'ellipse' ? 'rounded-[50%]' : ''}`}
            style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, boxShadow: '0 0 0 1px rgba(0,0,0,0.5)' }}
            onFocus={() => set({ sel: r.id })}
            onKeyDown={key(r)}
            {...(() => {
              const h = move(r);
              return { ...h, onPointerDown: (e: RPointerEvent<HTMLElement>) => { set({ sel: r.id }); h.onPointerDown(e); } };
            })()}
          >
            {on && ['tl', 'tr', 'bl', 'br'].map((c) => (
              <span
                key={c}
                data-handle
                aria-hidden="true"
                className="absolute h-3.5 w-3.5 rounded-sm border-2 border-white bg-[var(--accent)]"
                style={{ left: c.includes('l') ? -8 : undefined, right: c.includes('r') ? -8 : undefined, top: c.includes('t') ? -8 : undefined, bottom: c.includes('b') ? -8 : undefined, cursor: c === 'tl' || c === 'br' ? 'nwse-resize' : 'nesw-resize' }}
                {...resize({ r, corner: c })}
              />
            ))}
          </div>
        );
      })}
      {draft && (() => {
        const r = rect(draft.a, draft.b);
        return <div className={`pointer-events-none absolute border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/15 ${s.next.shape === 'ellipse' ? 'rounded-[50%]' : ''}`} style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} />;
      })()}
    </Stage>
  );
}

export default function ImageRedact() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop a picture to hide parts of it"
      dropHint="Faces, number plates, names, card numbers…"
      action="Save image"
      initial={{ regions: [], sel: null, next: { shape: 'rect', effect: 'blur', strength: 60, color: '#000000' } }}
      outName={(b) => `${b} (redacted)`}
      render={(src, s) => redact(src, s)}
      main={({ s, set, preview }) => <Editor s={s} set={set} preview={preview} />}
      panel={({ s, set }) => {
        const r = s.regions.find((x) => x.id === s.sel);
        const cur = r ?? s.next;
        const up = (patch: Partial<Region>) => (r ? set({ regions: s.regions.map((x) => (x.id === r.id ? { ...x, ...patch } : x)), next: { ...s.next, ...patch } }) : set({ next: { ...s.next, ...patch } }));
        return (
          <>
            <p className="m-0 text-[13px] text-ink2">
              {s.regions.length ? `${s.regions.length} area${s.regions.length === 1 ? '' : 's'} · ${r ? `editing area ${s.regions.indexOf(r) + 1}` : 'drag on the picture to add'}` : 'Drag on the picture to cover an area.'}
            </p>
            <Segmented label="Effect" name="effect" value={cur.effect} onChange={(effect) => up({ effect })} options={EFFECTS} />
            {cur.effect === 'box' ? <ColorField label="Box colour" value={cur.color} onChange={(color) => up({ color })} /> : <Slider label="Strength" value={cur.strength} min={0} max={100} onChange={(strength) => up({ strength })} />}
            <Segmented label="Shape" name="shape" value={cur.shape} onChange={(shape) => up({ shape })} options={[{ value: 'rect', label: 'Rectangle' }, { value: 'ellipse', label: 'Oval' }]} />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost" disabled={!r} onClick={() => r && set({ regions: s.regions.filter((x) => x.id !== r.id), sel: null })}>Delete area</button>
              <button type="button" className="btn btn-ghost" disabled={!s.regions.length} onClick={() => set({ regions: [], sel: null })}>Clear all</button>
            </div>
          </>
        );
      }}
    />
  );
}
