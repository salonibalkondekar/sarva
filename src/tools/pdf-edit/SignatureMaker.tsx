import { useEffect, useRef, useState } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { FAMILY } from './editor/fonts.ts';

const INKS = [
  { value: '#111111', label: 'Black' },
  { value: '#1e3a8a', label: 'Blue' },
];

export const TYPE_STYLES = [
  { id: 'script', label: 'Script', font: (px: number) => `italic 400 ${px}px "Snell Roundhand", "Segoe Script", "Apple Chancery", "Brush Script MT", "URW Chancery L", cursive` },
  { id: 'hand', label: 'Handwritten', font: (px: number) => `400 ${px}px "Bradley Hand", "Segoe Print", "Noteworthy", "Comic Sans MS", cursive` },
  { id: 'italic', label: 'Bold italic', font: (px: number) => `italic 700 ${px}px ${FAMILY}, sans-serif` },
];

/** Crops a canvas to its drawn pixels and returns PNG data. */
export function trimCanvas(c: HTMLCanvasElement, pad = 6): { src: string; w: number; h: number } | null {
  const ctx = c.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width - 1, x1 + pad);
  y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { src: out.toDataURL('image/png'), w: out.width, h: out.height };
}

export function typedSignature(text: string, styleId: string, color: string): { src: string; w: number; h: number } | null {
  const style = TYPE_STYLES.find((s) => s.id === styleId) ?? TYPE_STYLES[0];
  const px = 96;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  ctx.font = style.font(px);
  c.width = Math.ceil(ctx.measureText(text).width + px);
  c.height = Math.ceil(px * 1.8);
  ctx.font = style.font(px);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, c.height / 2);
  return trimCanvas(c);
}

export default function SignatureMaker({ onDone, onCancel }: { onDone: (sig: { src: string; w: number; h: number }) => void; onCancel?: () => void }) {
  const [mode, setMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [ink, setInk] = useState('#111111');
  const [name, setName] = useState('');
  const [typeStyle, setTypeStyle] = useState('script');
  const [removeBg, setRemoveBg] = useState(true);
  const [upload, setUpload] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState('');
  const pad = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false);
  const pts = useRef<[number, number][]>([]);

  useEffect(() => {
    const c = pad.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1) * 2;
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    drawn.current = false;
  }, [mode]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  function stroke(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!(e.buttons & 1)) return;
    const ctx = e.currentTarget.getContext('2d')!;
    const p = pos(e);
    const list = pts.current;
    list.push(p);
    ctx.strokeStyle = ink;
    ctx.lineWidth = e.pointerType === 'pen' && e.pressure ? 1 + e.pressure * 3 : 2.6;
    if (list.length < 3) {
      ctx.beginPath();
      ctx.moveTo(list[0][0], list[0][1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    } else {
      const [a, b, c] = list.slice(-3);
      ctx.beginPath();
      ctx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      ctx.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2);
      ctx.stroke();
    }
    drawn.current = true;
  }

  function clearPad() {
    const c = pad.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    drawn.current = false;
  }

  function finish() {
    setError('');
    if (mode === 'draw') {
      const sig = drawn.current && pad.current ? trimCanvas(pad.current) : null;
      if (!sig) return setError('Draw your signature in the box first.');
      return onDone(sig);
    }
    if (mode === 'type') {
      if (!name.trim()) return setError('Type your name first.');
      const sig = typedSignature(name.trim(), typeStyle, ink);
      if (sig) onDone(sig);
      return;
    }
    if (!upload) return setError('Choose a picture of your signature first.');
    const c = document.createElement('canvas');
    const scale = Math.min(1, 1600 / upload.width);
    c.width = Math.round(upload.width * scale);
    c.height = Math.round(upload.height * scale);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(upload, 0, 0, c.width, c.height);
    if (removeBg) {
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        // Light paper fades out; ink stays. A soft ramp avoids jagged edges.
        const a = lum > 215 ? 0 : lum < 150 ? 255 : Math.round(((215 - lum) / 65) * 255);
        d[i + 3] = Math.min(d[i + 3], a);
      }
      ctx.putImageData(img, 0, 0);
    }
    const sig = trimCanvas(c, 2);
    if (!sig) return setError('Nothing was left after removing the background. Untick “Remove white background”.');
    onDone(sig);
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface2/50 p-3">
      <Segmented label="Make a signature" name="sigmode" value={mode} onChange={setMode} options={[{ value: 'draw', label: 'Draw' }, { value: 'type', label: 'Type' }, { value: 'upload', label: 'Upload' }]} />
      {mode !== 'upload' && <Segmented label="Ink" name="ink" value={ink} onChange={setInk} options={INKS} />}
      {mode === 'draw' && (
        <div className="flex flex-col gap-1.5">
          <canvas
            ref={pad}
            aria-label="Signature pad. Draw with your mouse, finger or pen."
            className="h-32 w-full touch-none rounded-lg border border-line-strong bg-white"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              pts.current = [pos(e)];
            }}
            onPointerMove={stroke}
            onPointerUp={() => (pts.current = [])}
          />
          <button type="button" className="self-end border-0 bg-transparent p-0 text-[13px] font-medium text-accent-strong underline" onClick={clearPad}>Clear</button>
        </div>
      )}
      {mode === 'type' && (
        <>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Your name
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" autoComplete="name" />
          </label>
          <div role="radiogroup" aria-label="Signature style" className="flex flex-col gap-1.5">
            {TYPE_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={typeStyle === s.id}
                aria-label={s.label}
                onClick={() => setTypeStyle(s.id)}
                className={`truncate rounded-lg border bg-white px-3 py-1.5 text-left ${typeStyle === s.id ? 'border-accent-strong ring-2 ring-accent-strong/30' : 'border-line'}`}
                style={{ font: s.font(26), color: ink }}
              >
                {name || 'Your name'}
              </button>
            ))}
          </div>
        </>
      )}
      {mode === 'upload' && (
        <>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Picture of your signature
            <input
              type="file"
              accept="image/*"
              className="text-[13px]"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setUpload(await createImageBitmap(f));
                  setError('');
                } catch {
                  setError('That picture could not be read.');
                }
              }}
            />
          </label>
          <Check label="Remove white background" checked={removeBg} onChange={setRemoveBg} />
        </>
      )}
      {error && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" onClick={finish}>Use signature</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}
