import SingleVideoTool, { outBase, type VideoFile } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import { convertVideo, even, type Container, type VQuality } from '../../lib/media/video.ts';
import { ContainerField, QualityField, startContainer } from './shared.tsx';

interface S {
  preset: number;
  width: number;
  height: number;
  fit: 'contain' | 'cover' | 'fill';
  quality: VQuality;
  container: Container;
}

const PRESETS = [2160, 1080, 720, 480, 360];

/** Output size for a "720p"-style preset: the short side becomes p, aspect kept. */
export function sizeFor(v: VideoFile, p: number): [number, number] {
  const portrait = v.height > v.width;
  const short = Math.min(v.width, v.height);
  const k = p / short;
  return portrait ? [even(v.width * k), p] : [even(v.width * k), even(v.height * k)];
}

export default function ResizeVideo() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to resize"
      action="Save resized video"
      initial={(v) => {
        const p = PRESETS.find((x) => x < Math.min(v.width, v.height)) ?? 360;
        const [w, h] = sizeFor(v, p);
        return { preset: p, width: w, height: h, fit: 'contain', quality: 'good', container: startContainer(v) };
      }}
      run={async ({ v, s }, progress) => {
        const r = await convertVideo(v.file, { container: s.container, width: even(s.width), height: even(s.height), fit: s.fit, quality: s.quality }, progress);
        return { blob: r.blob, name: `${outBase(v)} (${r.width}x${r.height}).${s.container}` };
      }}
      panel={({ s, set, v }) => (
        <>
          <Segmented
            label="Size"
            name="preset"
            columns={3}
            value={s.preset}
            onChange={(preset) => {
              if (!preset) return set({ preset });
              const [width, height] = sizeFor(v, preset);
              set({ preset, width, height });
            }}
            options={[...PRESETS.map((p) => ({ value: p, label: p === 2160 ? '4K' : `${p}p` })), { value: 0, label: 'Custom' }]}
          />
          <div className="flex gap-2">
            <NumberField label="Width" value={s.width} min={16} max={7680} unit="px" onChange={(width) => set({ width, preset: 0, height: s.fit === 'contain' ? even((width * v.height) / v.width) : s.height })} />
            <NumberField label="Height" value={s.height} min={16} max={4320} unit="px" onChange={(height) => set({ height, preset: 0 })} />
          </div>
          {Math.abs(s.width / s.height - v.width / v.height) > 0.01 && (
            <Segmented label="Different shape" name="fit" value={s.fit} onChange={(fit) => set({ fit })} options={[{ value: 'contain', label: 'Add bars' }, { value: 'cover', label: 'Fill & crop' }, { value: 'fill', label: 'Stretch' }]} />
          )}
          <QualityField value={s.quality} onChange={(quality) => set({ quality })} />
          <ContainerField value={s.container} onChange={(container) => set({ container })} />
        </>
      )}
    />
  );
}
