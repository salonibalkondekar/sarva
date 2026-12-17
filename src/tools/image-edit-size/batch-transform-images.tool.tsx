import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField } from '../../ui/fields.tsx';
import { crop, flip, ratioRect, rotate, scaleHQ } from './ops.ts';
import { ASPECTS, ratioOf } from './aspects.ts';

interface S {
  turn: number;
  flipH: boolean;
  flipV: boolean;
  aspect: string;
  cw: number;
  ch: number;
  focus: 'center' | 'smart';
  limit: boolean;
  maxSide: number;
}

export default function BatchTransform() {
  return (
    <ImageBatchTool<S>
      dropTitle="Drop images to rotate, flip and crop"
      dropHint="All three steps in one go, for every image."
      action="Apply to all"
      initial={{ turn: 0, flipH: false, flipV: false, aspect: 'free', cw: 3, ch: 2, focus: 'center', limit: false, maxSide: 1920 }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Rotate" name="turn" columns={4} value={s.turn} onChange={(turn) => set({ turn })} options={[{ value: 0, label: 'None' }, { value: 90, label: '↻ 90°' }, { value: 180, label: '180°' }, { value: 270, label: '↺ 90°' }]} />
          <div className="flex gap-4">
            <Check label="Flip left ↔ right" checked={s.flipH} onChange={(flipH) => set({ flipH })} />
            <Check label="Flip upside down" checked={s.flipV} onChange={(flipV) => set({ flipV })} />
          </div>
          <Segmented label="Crop to" name="aspect" columns={4} value={s.aspect} onChange={(aspect) => set({ aspect })} options={ASPECTS.map(({ value, label }) => ({ value, label: value === 'free' ? 'No crop' : label }))} />
          {s.aspect === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Ratio width" value={s.cw} min={1} onChange={(cw) => set({ cw })} />
              <NumberField label="Ratio height" value={s.ch} min={1} onChange={(ch) => set({ ch })} />
            </div>
          )}
          {s.aspect !== 'free' && <Segmented label="Keep" name="focus" value={s.focus} onChange={(focus) => set({ focus })} options={[{ value: 'center', label: 'Centre' }, { value: 'smart', label: 'Busiest area' }]} />}
          <Check label="Limit size" checked={s.limit} onChange={(limit) => set({ limit })} />
          {s.limit && <NumberField label="Longest side" unit="px" value={s.maxSide} min={16} onChange={(maxSide) => set({ maxSide })} />}
        </>
      )}
      outName={(b) => `${b} (edited)`}
      zipName="edited images.zip"
      render={(src, s, { scale }) => {
        let c: OffscreenCanvas = s.turn ? rotate(src, s.turn, true) : flip(src, false, false);
        if (s.flipH || s.flipV) c = flip(c, s.flipH, s.flipV);
        const r = ratioOf(s);
        if (s.aspect !== 'free' && r) c = crop(c, ratioRect(c, r, s.focus));
        const max = s.maxSide * scale;
        if (s.limit && Math.max(c.width, c.height) > max) {
          const k = max / Math.max(c.width, c.height);
          c = scaleHQ(c, c.width * k, c.height * k);
        }
        return c;
      }}
    />
  );
}
