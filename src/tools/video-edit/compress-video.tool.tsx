import SingleVideoTool, { outBase, type VideoFile } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/fields.tsx';
import type { ToolProps } from '../ToolHost.tsx';
import { convertVideo, pickVideoCodec } from '../../lib/media/video.ts';
import { formatBytes } from '../../lib/format.ts';
import { sizeFor } from './resize-video.tool.tsx';

interface S {
  mode: 'size' | 'quality';
  mb: number;
  level: 'light' | 'medium' | 'strong';
  maxP: number;
  smaller: boolean;
}

const AUDIO_BPS = 96_000;
const LEVEL_BPP: Record<S['level'], number> = { light: 0.1, medium: 0.06, strong: 0.035 };

/** Plan: which size and bitrate fits the target. */
export function plan(v: VideoFile, s: S): { width: number; height: number; bitrate: number; tooSmall: boolean; estimate: number } {
  const dur = Math.max(0.5, v.probe.duration);
  const fps = v.probe.video?.fps || 30;
  const audio = v.probe.audio ? AUDIO_BPS : 0;
  const short = Math.min(v.width, v.height);
  let p = Math.min(short, s.maxP || short);
  let bitrate: number;
  if (s.mode === 'size') {
    bitrate = Math.max(60_000, (s.mb * 1_000_000 * 8 * 0.94) / dur - audio);
    // Fewer pixels when the bitrate is low, so it stays sharp instead of blocky.
    const caps: [number, number][] = [[3_500_000, 1080], [1_500_000, 720], [700_000, 480], [350_000, 360], [0, 240]];
    const fit = caps.find(([b]) => bitrate >= b)![1];
    // Never more than the original's bitrate: that would only make it bigger.
    bitrate = Math.min(bitrate, (v.probe.video?.bitrate || (v.file.size * 8) / dur) * 0.9);
    if (!s.maxP || fit < p) p = Math.min(p, fit);
  } else {
    const [w, h] = sizeFor(v, p);
    bitrate = w * h * Math.min(fps, 60) * LEVEL_BPP[s.level];
    const cur = v.probe.video?.bitrate || (v.file.size * 8) / dur;
    bitrate = Math.min(bitrate, cur * 0.85);
  }
  const [width, height] = p >= short ? [v.width % 2 ? v.width + 1 : v.width, v.height % 2 ? v.height + 1 : v.height] : sizeFor(v, p);
  return { width, height, bitrate: Math.round(bitrate), tooSmall: s.mode === 'size' && bitrate < 150_000, estimate: ((bitrate + audio) * dur) / 8 };
}

const PRESET: Record<string, Partial<S>> = {
  'compress-video-for-whatsapp': { mode: 'size', mb: 16, maxP: 720 },
  'compress-video-for-email': { mode: 'size', mb: 20, maxP: 1080 },
};

export default function CompressVideo({ slug }: ToolProps) {
  const preset = PRESET[slug ?? ''] ?? {};
  const whats = slug === 'compress-video-for-whatsapp';
  const email = slug === 'compress-video-for-email';
  return (
    <SingleVideoTool<S>
      dropTitle={whats ? 'Drop a video to make it fit WhatsApp' : email ? 'Drop a video to make it small enough to email' : 'Drop a video to make it smaller'}
      action="Compress video"
      initial={(v) => ({ mode: 'quality', mb: Math.max(1, Math.round(v.file.size / 1_000_000 / 3)), level: 'medium', maxP: 0, smaller: false, ...preset })}
      run={async ({ v, s }, progress) => {
        const pl = plan(v, s);
        const codec = s.smaller ? await pickVideoCodec('mp4', pl.width, pl.height, 'hevc') : 'avc';
        const opts = { container: 'mp4' as const, codec, width: pl.width, height: pl.height, quality: pl.bitrate, audioBitrate: AUDIO_BPS, forceTranscode: true };
        let r = await convertVideo(v.file, opts, (x) => progress(s.mode === 'size' ? x * 0.9 : x));
        // Encoders can overshoot a little: if it missed the size, try once more a bit lower.
        const limit = s.mb * 1_000_000;
        if (s.mode === 'size' && r.blob.size > limit) {
          const k = (limit / r.blob.size) * 0.92;
          r = await convertVideo(v.file, { ...opts, quality: Math.round(pl.bitrate * k) }, (x) => progress(0.9 + x * 0.1));
        }
        const note = s.mode === 'size' && r.blob.size > limit ? ' (over target)' : '';
        return { blob: r.blob, name: `${outBase(v)} (compressed${note}).mp4` };
      }}
      footer={({ v, s }) => {
        const pl = plan(v, s);
        return (
          <p className="m-0 text-[13px] text-ink2" data-plan>
            Expected about <strong>{formatBytes(pl.estimate)}</strong> (now {formatBytes(v.file.size)}) · {pl.width}×{pl.height} · {(pl.bitrate / 1_000_000).toFixed(2)} Mbps
            {s.mode === 'size' && v.file.size <= s.mb * 1_000_000 && <span className="block">This video already fits under {s.mb} MB.</span>}
            {pl.tooSmall && <span className="block text-danger">This video is long for that size, so it will look rough. Pick a bigger size or trim it first.</span>}
          </p>
        );
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Aim for" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'quality', label: 'A quality' }, { value: 'size', label: 'A file size' }]} />
          {s.mode === 'size' ? (
            <>
              <Segmented label="Size" name="mb" columns={4} value={[8, 10, 16, 25].includes(s.mb) ? s.mb : 0} onChange={(mb) => mb && set({ mb })} options={[8, 10, 16, 25].map((x) => ({ value: x, label: `${x} MB` }))} />
              <NumberField label="Or exactly" value={s.mb} min={0.1} max={4000} step={0.1} unit="MB" onChange={(mb) => set({ mb })} />
              <p className="m-0 text-xs text-muted">{whats ? 'WhatsApp sends videos up to 16 MB without squeezing them further.' : email ? 'Gmail and Outlook take attachments up to 20–25 MB.' : 'The video is sized to land just under this.'}</p>
            </>
          ) : (
            <Segmented label="How much" name="level" value={s.level} onChange={(level) => set({ level })} options={[{ value: 'light', label: 'A little' }, { value: 'medium', label: 'Balanced' }, { value: 'strong', label: 'A lot' }]} />
          )}
          <Segmented label="Largest size" name="maxP" columns={3} value={s.maxP} onChange={(maxP) => set({ maxP })} options={[{ value: 0, label: s.mode === 'size' ? 'Auto' : 'Keep' }, { value: 1080, label: '1080p' }, { value: 720, label: '720p' }, { value: 480, label: '480p' }, { value: 360, label: '360p' }]} />
          <Segmented label="Format" name="smaller" value={s.smaller ? 'hevc' : 'avc'} onChange={(x) => set({ smaller: x === 'hevc' })} options={[{ value: 'avc', label: 'Plays anywhere' }, { value: 'hevc', label: 'Smallest (HEVC)' }]} />
        </>
      )}
    />
  );
}
