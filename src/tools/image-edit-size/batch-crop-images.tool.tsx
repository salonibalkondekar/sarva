import ImageBatchTool from '../../ui/image/ImageBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { crop, ratioRect } from './ops.ts';
import { ASPECTS, ratioOf } from './aspects.ts';

interface S {
  aspect: string;
  cw: number;
  ch: number;
  focus: 'center' | 'smart';
}

export default function BatchCrop() {
  const shapes = ASPECTS.filter((a) => a.value !== 'free');
  return (
    <ImageBatchTool<S>
      dropTitle="Drop images to crop them all to one shape"
      dropHint="Square for profiles, 16:9 for slides, 4:5 for posts…"
      action="Crop"
      initial={{ aspect: '1:1', cw: 3, ch: 2, focus: 'smart' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Shape" name="aspect" columns={4} value={s.aspect} onChange={(aspect) => set({ aspect })} options={shapes.map(({ value, label }) => ({ value, label }))} />
          {s.aspect === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Ratio width" value={s.cw} min={1} onChange={(cw) => set({ cw })} />
              <NumberField label="Ratio height" value={s.ch} min={1} onChange={(ch) => set({ ch })} />
            </div>
          )}
          <Segmented label="Keep" name="focus" value={s.focus} onChange={(focus) => set({ focus })} options={[{ value: 'smart', label: 'Busiest area' }, { value: 'center', label: 'Centre' }]} />
        </>
      )}
      describe={(it, s) => {
        const r = ratioRect({ width: it.width, height: it.height } as never, ratioOf(s) ?? 1, 'center');
        return `→ ${Math.round(r.w)}×${Math.round(r.h)}`;
      }}
      outName={(b, s) => `${b} (${s.aspect === 'custom' ? `${s.cw}x${s.ch}` : s.aspect.replace(':', 'x')})`}
      zipName="cropped images.zip"
      render={(src, s) => crop(src, ratioRect(src, ratioOf(s) ?? 1, s.focus))}
    />
  );
}
