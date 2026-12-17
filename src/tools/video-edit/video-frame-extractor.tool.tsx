import SingleVideoTool, { outBase } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/fields.tsx';
import { framesAt } from '../../lib/media/video.ts';
import { formatTime } from '../../lib/media/audio.ts';
import { zipFiles } from '../../lib/zip.ts';

interface S {
  mode: 'this' | 'every' | 'count';
  every: number;
  count: number;
  fmt: 'png' | 'jpg';
}

async function toBlob(c: HTMLCanvasElement | OffscreenCanvas, fmt: S['fmt']): Promise<Blob> {
  const type = fmt === 'png' ? 'image/png' : 'image/jpeg';
  if (c instanceof OffscreenCanvas) return c.convertToBlob({ type, quality: 0.92 });
  return new Promise((r) => c.toBlob((b) => r(b!), type, 0.92));
}

const stamp = (t: number) => formatTime(t, true).replace(/:/g, '-');

export default function VideoFrameExtractor() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to save frames as pictures"
      action="Save frames"
      initial={{ mode: 'this', every: 1, count: 10, fmt: 'png' }}
      run={async ({ v, s, time }, progress) => {
        const d = v.probe.duration;
        const times = s.mode === 'this' ? [Math.min(time, d - 0.001)] : s.mode === 'every' ? Array.from({ length: Math.max(1, Math.floor(d / s.every)) }, (_, i) => i * s.every) : Array.from({ length: s.count }, (_, i) => ((i + 0.5) / s.count) * d);
        const frames = await framesAt(v.file, times);
        const files = [];
        for (const [i, f] of frames.entries()) {
          files.push({ name: `${outBase(v)} ${stamp(f.t)}.${s.fmt}`, blob: await toBlob(f.canvas, s.fmt) });
          progress((i + 1) / frames.length);
        }
        if (files.length === 1) return files[0];
        return { name: `${outBase(v)} frames.zip`, blob: await zipFiles(files), note: `${files.length} frames` };
      }}
      panel={({ s, set, v, time }) => (
        <>
          <Segmented label="Save" name="mode" columns={3} value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'this', label: 'This frame' }, { value: 'every', label: 'Every…' }, { value: 'count', label: 'A number' }]} />
          {s.mode === 'this' && <p className="m-0 text-[13px] text-ink2">Play or scrub the video to the frame you want. Now at <strong className="tabular-nums">{formatTime(time, true)}</strong>.</p>}
          {s.mode === 'every' && <Slider label="Every" value={s.every} min={0.5} max={Math.max(1, Math.floor(v.probe.duration))} step={0.5} format={(x) => `${x} s · ${Math.max(1, Math.floor(v.probe.duration / x))} frames`} onChange={(every) => set({ every })} />}
          {s.mode === 'count' && <Slider label="Frames, spread evenly" value={s.count} min={2} max={60} format={(x) => `${x}`} onChange={(count) => set({ count })} />}
          <Segmented label="Picture type" name="fmt" value={s.fmt} onChange={(fmt) => set({ fmt })} options={[{ value: 'png', label: 'PNG (exact)' }, { value: 'jpg', label: 'JPG (smaller)' }]} />
          <p className="m-0 text-xs text-muted">Frames are saved at the full {v.width}×{v.height} size.</p>
        </>
      )}
    />
  );
}
