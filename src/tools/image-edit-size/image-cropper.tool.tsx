import { useEffect } from 'react';
import SingleImageTool, { type ImgCtx } from '../../ui/image/SingleImageTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import CropBox, { clampRect, startRect } from './CropBox.tsx';
import { crop, type Rect } from './ops.ts';
import { ASPECTS, ratioOf } from './aspects.ts';

interface S {
  rect: Rect | null;
  aspect: string;
  cw: number;
  ch: number;
}


function Main({ c }: { c: ImgCtx<S> }) {
  const { bitmap, s, set } = c;
  useEffect(() => {
    if (!s.rect) set({ rect: startRect(bitmap.width, bitmap.height, ratioOf(s)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.rect]);
  if (!s.rect) return null;
  return <CropBox image={bitmap} rect={s.rect} ratio={ratioOf(s)} onChange={(rect) => set({ rect })} />;
}

export default function ImageCropper() {
  return (
    <SingleImageTool<S>
      dropTitle="Drop an image to crop"
      action="Crop and save"
      initial={{ rect: null, aspect: 'free', cw: 3, ch: 2 }}
      main={(c) => <Main c={c} />}
      panel={({ s, set, bitmap }) => {
        const W = bitmap.width;
        const H = bitmap.height;
        const refit = (patch: Partial<S>) => {
          const next = { ...s, ...patch };
          const r = ratioOf(next);
          const cur = s.rect ?? startRect(W, H, r);
          // Keep the centre, take the biggest frame of the new shape that fits the old one's size.
          const area = r ? clampRect({ x: cur.x, y: cur.y, w: Math.max(cur.w, cur.h * r), h: Math.max(cur.h, cur.w / r) }, W, H, r) : cur;
          set({ ...patch, rect: r ? clampRect({ ...area, x: cur.x + cur.w / 2 - area.w / 2, y: cur.y + cur.h / 2 - area.h / 2 }, W, H, null) : cur });
        };
        const r = s.rect ?? { x: 0, y: 0, w: W, h: H };
        const num = (k: keyof Rect) => (v: number) => {
          const next = { ...r, [k]: v };
          const ratio = ratioOf(s);
          if (ratio && k === 'w') next.h = v / ratio;
          if (ratio && k === 'h') next.w = v * ratio;
          set({ rect: clampRect(next, W, H, null, 1) });
        };
        return (
          <>
            <Segmented label="Shape" name="aspect" columns={4} value={s.aspect} onChange={(aspect) => refit({ aspect })} options={ASPECTS.map(({ value, label }) => ({ value, label }))} />
            {s.aspect === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Ratio width" value={s.cw} min={1} onChange={(cw) => refit({ cw })} />
                <NumberField label="Ratio height" value={s.ch} min={1} onChange={(ch) => refit({ ch })} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="X" unit="px" value={Math.round(r.x)} min={0} max={W - 1} onChange={num('x')} />
              <NumberField label="Y" unit="px" value={Math.round(r.y)} min={0} max={H - 1} onChange={num('y')} />
              <NumberField label="Crop width" unit="px" value={Math.round(r.w)} min={1} max={W} onChange={num('w')} />
              <NumberField label="Crop height" unit="px" value={Math.round(r.h)} min={1} max={H} onChange={num('h')} />
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => set({ rect: startRect(W, H, ratioOf(s)) })}>Reset frame</button>
          </>
        );
      }}
      outName={(b) => `${b} (cropped)`}
      render={(src, s, { scale }) => {
        const r = s.rect ?? { x: 0, y: 0, w: src.width / scale, h: src.height / scale };
        return crop(src, { x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale });
      }}
    />
  );
}
