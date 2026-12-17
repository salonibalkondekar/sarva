import SingleVideoTool, { outBase, type VideoFile } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { TimeField } from '../../ui/media/fields.tsx';
import { videoToGif } from '../../lib/media/gif.ts';
import { formatBytes } from '../../lib/format.ts';

interface S {
  width: number;
  fps: number;
  colors: number;
  speed: number;
  loop: boolean;
}

/** A rough size guess: GIFs run about 0.5–1 byte per pixel per frame. */
const guess = (v: VideoFile, s: S, len: number) => {
  const h = (s.width * v.height) / v.width;
  return s.width * h * Math.ceil((len / s.speed) * s.fps) * (s.colors / 256) * 0.35;
};

export default function VideoToGif() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to turn into a GIF"
      trim
      action="Make GIF"
      initial={(v) => ({ width: Math.min(480, v.width - (v.width % 2)), fps: 12, colors: 256, speed: 1, loop: true })}
      run={async ({ v, s, sel }, progress) => {
        const blob = await videoToGif(v.file, { start: sel[0], end: sel[1], fps: s.fps, width: s.width, colors: s.colors, perFrame: false, loop: s.loop, speed: s.speed }, progress);
        return { blob, name: `${outBase(v)}.gif` };
      }}
      footer={({ v, s, sel }) => {
        const len = sel[1] - sel[0];
        const big = guess(v, s, len);
        return (
          <p className="m-0 text-[13px] text-ink2" data-plan>
            {Math.ceil((len / s.speed) * s.fps)} frames · {s.width}×{Math.round((s.width * v.height) / v.width)} · about {formatBytes(big)}
            {big > 15_000_000 && <span className="block text-danger">That is a big GIF. Shorten it, make it smaller or use fewer frames.</span>}
          </p>
        );
      }}
      panel={({ s, set, sel, setSel, v, seek }) => (
        <>
          <div className="flex gap-2">
            <TimeField label="Start" value={sel[0]} max={v.probe.duration} onChange={(t) => (setSel([Math.min(t, sel[1] - 0.1), sel[1]]), seek(t))} />
            <TimeField label="End" value={sel[1]} max={v.probe.duration} onChange={(t) => (setSel([sel[0], Math.max(t, sel[0] + 0.1)]), seek(t))} />
          </div>
          <Segmented label="Width" name="width" columns={4} value={s.width} onChange={(width) => set({ width })} options={[240, 320, 480, 640].filter((x) => x <= v.width + 1).map((x) => ({ value: x, label: `${x}px` }))} />
          <Segmented label="Smoothness" name="fps" columns={4} value={s.fps} onChange={(fps) => set({ fps })} options={[8, 12, 15, 24].map((x) => ({ value: x, label: `${x} fps` }))} />
          <Segmented label="Colours" name="colors" value={s.colors} onChange={(colors) => set({ colors })} options={[{ value: 64, label: '64' }, { value: 128, label: '128' }, { value: 256, label: '256' }]} />
          <Segmented label="Speed" name="speed" columns={4} value={s.speed} onChange={(speed) => set({ speed })} options={[0.5, 1, 1.5, 2].map((x) => ({ value: x, label: `${x}×` }))} />
          <Check label="Loop forever" checked={s.loop} onChange={(loop) => set({ loop })} />
        </>
      )}
    />
  );
}
