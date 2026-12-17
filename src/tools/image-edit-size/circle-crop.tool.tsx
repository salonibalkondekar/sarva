import { useEffect } from 'react';
import SingleImageTool, { type ImgCtx } from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, NumberField, Slider } from '../../ui/fields.tsx';
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';
import CropBox, { startRect } from './CropBox.tsx';
import type { Rect } from './ops.ts';

interface S {
  rect: Rect | null;
  size: number;
  border: boolean;
  borderWidth: number;
  borderColor: string;
  bgOn: boolean;
  bg: string;
}

function Main({ c }: { c: ImgCtx<S> }) {
  const { bitmap, s, set } = c;
  useEffect(() => {
    if (!s.rect) set({ rect: startRect(bitmap.width, bitmap.height, 1) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.rect]);
  if (!s.rect) return null;
  return (
    <div className="flex flex-1 flex-col gap-3 lg:flex-row">
      <CropBox image={bitmap} rect={s.rect} ratio={1} circle onChange={(rect) => set({ rect })} />
      <Result canvas={c.preview} />
    </div>
  );
}

function Result({ canvas }: { canvas: OffscreenCanvas | HTMLCanvasElement | null }) {
  return (
    <div className="flex flex-none flex-col items-center justify-center gap-2 rounded-xl border border-line bg-[repeating-conic-gradient(var(--surface-2)_0%_25%,var(--surface)_0%_50%)] bg-[length:16px_16px] p-4 lg:w-56">
      <canvas
        data-preview
        aria-label="Result"
        className="h-40 w-40"
        ref={(el) => {
          if (!el || !canvas) return;
          el.width = canvas.width;
          el.height = canvas.height;
          const g = el.getContext('2d')!;
          g.clearRect(0, 0, el.width, el.height);
          g.drawImage(canvas, 0, 0);
        }}
      />
      <span className="text-xs text-muted">Result</span>
    </div>
  );
}

export default function CircleCrop() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop an image to cut a circle"
      dropHint="For profile pictures and avatars. The outside is see-through."
      action="Save circle"
      initial={{ rect: null, size: 0, border: false, borderWidth: 8, borderColor: '#ffffff', bgOn: false, bg: '#ffffff' }}
      formats={['png', 'webp']}
      defaultFormat="png"
      previewSize={900}
      main={(c) => <Main c={c} />}
      panel={({ s, set, bitmap }) => {
        const side = Math.round(s.rect?.w ?? Math.min(bitmap.width, bitmap.height));
        return (
          <>
            <Segmented label="Size" name="size" columns={4} value={[0, 1024, 512, 256].includes(s.size) ? s.size : -1} onChange={(size) => size !== -1 && set({ size })} options={[{ value: 0, label: `${side}px` }, { value: 1024, label: '1024' }, { value: 512, label: '512' }, { value: 256, label: '256' }]} />
            <Check label="Border" checked={s.border} onChange={(border) => set({ border })} />
            {s.border && (
              <>
                <Slider label="Border width" value={s.borderWidth} min={1} max={60} format={(v) => `${v}px`} onChange={(borderWidth) => set({ borderWidth })} />
                <ColorField label="Border colour" value={s.borderColor} onChange={(borderColor) => set({ borderColor })} />
              </>
            )}
            <Check label="Fill outside with a colour" checked={s.bgOn} onChange={(bgOn) => set({ bgOn })} />
            {s.bgOn && <ColorField label="Outside colour" value={s.bg} onChange={(bg) => set({ bg })} />}
            <NumberField label="Diameter" unit="px" value={s.size || side} min={16} max={8000} onChange={(size) => set({ size })} />
          </>
        );
      }}
      outName={(b) => `${b} (circle)`}
      render={(src, s, { scale, preview }) => {
        const r = s.rect ?? startRect(src.width / scale, src.height / scale, 1);
        const want = preview ? 320 : s.size || Math.round(r.w);
        const out = makeCanvas(want, want);
        const g = ctx2d(out);
        g.imageSmoothingQuality = 'high';
        if (s.bgOn) {
          g.fillStyle = s.bg;
          g.fillRect(0, 0, want, want);
        }
        g.save();
        g.beginPath();
        g.arc(want / 2, want / 2, want / 2, 0, Math.PI * 2);
        g.clip();
        g.drawImage(src, r.x * scale, r.y * scale, r.w * scale, r.h * scale, 0, 0, want, want);
        g.restore();
        if (s.border) {
          const bw = s.borderWidth * (want / (s.size || r.w));
          g.lineWidth = bw;
          g.strokeStyle = s.borderColor;
          g.beginPath();
          g.arc(want / 2, want / 2, want / 2 - bw / 2, 0, Math.PI * 2);
          g.stroke();
        }
        return out;
      }}
    />
  );
}
