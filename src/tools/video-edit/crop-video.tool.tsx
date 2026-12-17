import { useEffect, useState } from 'react';
import SingleVideoTool, { outBase, type VideoFile } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import CropBox, { clampRect, startRect } from '../image-edit-size/CropBox.tsx';
import { ASPECTS } from '../image-edit-size/aspects.ts';
import type { Rect } from '../image-edit-size/ops.ts';
import { convertVideo, even, framesAt, type Container, type VQuality } from '../../lib/media/video.ts';
import { formatTime } from '../../lib/media/audio.ts';
import { ContainerField, QualityField, startContainer } from './shared.tsx';

interface S {
  aspect: string;
  rect: Rect;
  at: number;
  quality: VQuality;
  container: Container;
}

const ratio = (a: string) => ASPECTS.find((x) => x.value === a)?.r ?? null;

function Frame({ v, at, rect, aspect, onChange }: { v: VideoFile; at: number; rect: Rect; aspect: string; onChange: (r: Rect) => void }) {
  const [img, setImg] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    let live = true;
    framesAt(v.file, [at]).then(async (f) => {
      if (!live || !f[0]) return;
      const b = await createImageBitmap(f[0].canvas);
      if (live) setImg(b);
    });
    return () => {
      live = false;
    };
  }, [v, at]);
  if (!img) return <div className="flex h-[52vh] items-center justify-center rounded-xl bg-surface2 text-sm text-ink2" role="status">Loading a frame…</div>;
  return (
    <div className="flex max-h-[56vh] justify-center">
      <CropBox image={img} rect={rect} ratio={ratio(aspect)} onChange={onChange} />
    </div>
  );
}

export default function CropVideo() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to crop"
      action="Save cropped video"
      initial={(v) => ({ aspect: 'free', rect: startRect(v.width, v.height, null), at: Math.min(1, v.probe.duration / 2), quality: 'good', container: startContainer(v) })}
      stage={({ v, s, set }) => <Frame v={v} at={s.at} rect={s.rect} aspect={s.aspect} onChange={(rect) => set({ rect })} />}
      run={async ({ v, s }, progress) => {
        const r = s.rect;
        const k = ratio(s.aspect);
        const left = Math.floor(r.x / 2) * 2;
        const top = Math.floor(r.y / 2) * 2;
        const width = Math.min(Math.floor(r.w / 2) * 2, v.width - left - (v.width - left) % 2);
        // With a fixed shape the height follows the width exactly.
        const height = k ? Math.min(Math.floor(width / k / 2) * 2, v.height - top) : Math.min(Math.floor(r.h / 2) * 2, v.height - top);
        const crop = { left, top, width: k ? Math.min(width, Math.floor((height * k) / 2) * 2) : width, height };
        const out = await convertVideo(v.file, { container: s.container, crop, quality: s.quality }, progress);
        return { blob: out.blob, name: `${outBase(v)} (cropped).${s.container}` };
      }}
      panel={({ s, set, v }) => (
        <>
          <Segmented label="Shape" name="aspect" columns={4} value={s.aspect} onChange={(aspect) => set({ aspect, rect: aspect === 'free' ? s.rect : clampRect(startRect(v.width, v.height, ratio(aspect)), v.width, v.height, ratio(aspect)) })} options={ASPECTS.filter((a) => a.value !== 'custom')} />
          <p className="m-0 text-[13px] text-ink2 tabular-nums">Crop {even(s.rect.w)} × {even(s.rect.h)} px from {v.width} × {v.height}</p>
          <Slider label="Frame shown" value={s.at} min={0} max={Math.max(0, v.probe.duration - 0.05)} step={0.1} format={(t) => formatTime(t)} onChange={(at) => set({ at })} />
          <QualityField value={s.quality} onChange={(quality) => set({ quality })} />
          <ContainerField value={s.container} onChange={(container) => set({ container })} />
        </>
      )}
    />
  );
}
