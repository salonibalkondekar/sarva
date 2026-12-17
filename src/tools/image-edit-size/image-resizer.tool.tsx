import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, ColorField, NumberField, SelectField, Slider } from '../../ui/fields.tsx';
import { resizeTo, scaleHQ, type FitMode } from './ops.ts';
import type { ToolProps } from '../ToolHost.tsx';

type By = 'pixels' | 'percent' | 'preset';

export const SIZE_PRESETS: { value: string; label: string; w: number; h: number }[] = [
  { value: 'ig-square', label: 'Instagram post, square (1080×1080)', w: 1080, h: 1080 },
  { value: 'ig-portrait', label: 'Instagram post, portrait (1080×1350)', w: 1080, h: 1350 },
  { value: 'story', label: 'Story / Reel (1080×1920)', w: 1080, h: 1920 },
  { value: 'x-post', label: 'X / Twitter post (1600×900)', w: 1600, h: 900 },
  { value: 'fb-cover', label: 'Facebook cover (820×312)', w: 820, h: 312 },
  { value: 'yt-thumb', label: 'YouTube thumbnail (1280×720)', w: 1280, h: 720 },
  { value: 'li-banner', label: 'LinkedIn banner (1584×396)', w: 1584, h: 396 },
  { value: 'hd', label: 'HD (1280×720)', w: 1280, h: 720 },
  { value: 'fhd', label: 'Full HD (1920×1080)', w: 1920, h: 1080 },
  { value: '4k', label: '4K (3840×2160)', w: 3840, h: 2160 },
];

interface S {
  by: By;
  width: number;
  height: number;
  lock: boolean;
  percent: number;
  preset: string;
  fit: FitMode;
  bg: string;
  noEnlarge: boolean;
}

/** The output size for an image of w×h. */
export function sizeFor(s: S, w: number, h: number): { w: number; h: number; fit: FitMode } {
  if (s.by === 'percent') return { w: Math.max(1, Math.round((w * s.percent) / 100)), h: Math.max(1, Math.round((h * s.percent) / 100)), fit: 'stretch' };
  if (s.by === 'preset') {
    const p = SIZE_PRESETS.find((x) => x.value === s.preset) ?? SIZE_PRESETS[0];
    return { w: p.w, h: p.h, fit: s.fit };
  }
  if (s.lock) {
    const k = s.width > 0 ? s.width / w : s.height / h;
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), fit: 'stretch' };
  }
  return { w: s.width, h: s.height, fit: s.fit };
}

function finalSize(s: S, w: number, h: number) {
  let t = sizeFor(s, w, h);
  if (s.noEnlarge && (t.w > w || t.h > h) && t.fit !== 'fill' && t.fit !== 'pad') {
    const k = Math.min(1, w / t.w, h / t.h);
    t = { ...t, w: Math.round(t.w * k), h: Math.round(t.h * k) };
  }
  if (t.fit === 'fit') {
    const k = Math.min(t.w / w, t.h / h);
    return { ...t, w: Math.round(w * k), h: Math.round(h * k) };
  }
  return t;
}

export default function ImageResizer({ slug }: ToolProps) {
  const batch = slug === 'batch-resize-images';
  return (
    <ImageBatchTool<S>
      dropTitle={batch ? 'Drop images to resize them all' : 'Drop images to resize'}
      dropHint="By pixels, by percent, or to a ready-made size for social media."
      action="Resize"
      initial={{ by: 'pixels', width: 1200, height: 800, lock: true, percent: 50, preset: 'ig-square', fit: 'pad', bg: '#ffffff', noEnlarge: false }}
      panel={({ s, set, items }) => {
        const first = items.find((i) => i.state === 'ready');
        return (
          <>
            <Segmented label="Resize by" name="by" value={s.by} onChange={(by) => set({ by })} options={[{ value: 'pixels', label: 'Pixels' }, { value: 'percent', label: 'Percent' }, { value: 'preset', label: 'Preset' }]} />
            {s.by === 'pixels' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <NumberField label="Width" unit="px" value={s.width} min={1} max={20000} onChange={(width) => set({ width, ...(s.lock && first ? { height: Math.round((width / first.width) * first.height) } : {}) })} />
                  <NumberField label="Height" unit="px" value={s.height} min={1} max={20000} onChange={(height) => set({ height, ...(s.lock && first ? { width: Math.round((height / first.height) * first.width) } : {}) })} />
                </div>
                <Check label="Keep proportions" hint={s.lock && items.length > 1 ? 'Each image gets this width; heights follow.' : undefined} checked={s.lock} onChange={(lock) => set({ lock })} />
              </>
            )}
            {s.by === 'percent' && <Slider label="Scale" value={s.percent} min={1} max={400} format={(v) => `${v}%`} onChange={(percent) => set({ percent })} />}
            {s.by === 'preset' && <SelectField label="Size" value={s.preset} onChange={(preset) => set({ preset })} options={SIZE_PRESETS.map(({ value, label }) => ({ value, label }))} />}
            {(s.by === 'preset' || (s.by === 'pixels' && !s.lock)) && (
              <>
                <Segmented label="If the shape differs" name="fit" columns={2} value={s.fit} onChange={(fit) => set({ fit })} options={[{ value: 'pad', label: 'Add borders' }, { value: 'fill', label: 'Crop to fill' }, { value: 'fit', label: 'Fit inside' }, { value: 'stretch', label: 'Stretch' }]} />
                {s.fit === 'pad' && <ColorField label="Border colour" value={s.bg} onChange={(bg) => set({ bg })} />}
              </>
            )}
            <Check label="Never make images bigger" checked={s.noEnlarge} onChange={(noEnlarge) => set({ noEnlarge })} />
          </>
        );
      }}
      describe={(it, s) => {
        const t = finalSize(s, it.width, it.height);
        return `→ ${t.w}×${t.h}`;
      }}
      outName={(b, s) => `${b} (${s.by === 'percent' ? `${s.percent}%` : 'resized'})`}
      zipName="resized images.zip"
      render={(src, s, { scale, item }) => {
        const t = finalSize(s, item.width, item.height);
        if (t.fit === 'fit' || t.fit === 'stretch') return scaleHQ(src, t.w * scale, t.h * scale);
        return resizeTo(src, t.w * scale, t.h * scale, t.fit, t.fit === 'pad' ? s.bg : null);
      }}
    />
  );
}
