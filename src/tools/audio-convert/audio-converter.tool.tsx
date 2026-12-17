import MediaBatchTool from '../../ui/media/MediaBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import type { ToolProps } from '../ToolHost.tsx';
import { AUDIO_ACCEPT, AUDIO_FORMATS, AUDIO_QUALITY, LOSSLESS, VIDEO_ACCEPT, formatTime, type AudioFormat, type AudioQuality } from '../../lib/media/audio.ts';
import { convertAudioFile } from '../../lib/media/convert-audio.ts';
import { codecName, type Probe } from '../../lib/media/probe.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  fmt: AudioFormat;
  quality: AudioQuality;
  rate: number;
  channels: number;
  keepTags: boolean;
}

const describe = (p: Probe) => {
  const a = p.audio;
  const v = p.video ? `video ${p.video.width}×${p.video.height} · ` : '';
  return a ? `${v}${codecName(a.codec)} · ${formatTime(p.duration)} · ${(a.sampleRate / 1000).toFixed(1).replace('.0', '')} kHz · ${a.channels === 1 ? 'mono' : a.channels === 2 ? 'stereo' : `${a.channels} ch`}${a.bitrate ? ` · ${Math.round(a.bitrate / 1000)} kbps` : ''}` : `${v}no sound`;
};

export default function AudioConverter({ slug }: ToolProps) {
  const fromVideo = slug === 'extract-audio-from-video' || slug === 'mp4-to-mp3';
  return (
    <MediaBatchTool<S>
      dropTitle={fromVideo ? (slug === 'mp4-to-mp3' ? 'Drop MP4 videos to get MP3s' : 'Drop videos to take out their sound') : 'Drop sound files to convert'}
      dropHint={fromVideo ? 'MP4, MOV, WebM, MKV and more. Many at once is fine.' : 'MP3, WAV, M4A, OGG, FLAC, or videos. Many at once is fine.'}
      accept={fromVideo ? VIDEO_ACCEPT : AUDIO_ACCEPT}
      initial={{ fmt: 'mp3', quality: 'good', rate: 0, channels: 0, keepTags: true }}
      action="Convert"
      zipName="sounds.zip"
      noun={['sound', 'sounds']}
      describe={describe}
      reject={(p) => (!p.audio ? (p.video ? 'This video has no sound.' : 'No sound found.') : !p.audio.canDecode ? `This browser cannot play ${codecName(p.audio.codec)} sound.` : '')}
      convert={async (it, s, progress) => {
        const r = await convertAudioFile(it.file, { fmt: s.fmt, quality: s.quality, sampleRate: s.rate, channels: s.channels, keepTags: s.keepTags }, progress);
        return { name: `${baseName(it.file.name)}.${s.fmt}`, blob: r.blob, note: r.copied ? 'copied, no quality lost' : undefined };
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Convert to" name="fmt" value={s.fmt} onChange={(fmt) => set({ fmt })} options={AUDIO_FORMATS} />
          {LOSSLESS.has(s.fmt) ? (
            <p className="m-0 text-xs text-muted">{s.fmt === 'wav' ? 'WAV keeps every detail. Files are large.' : 'FLAC keeps every detail at about half the size of WAV.'}</p>
          ) : (
            <Segmented label="Quality" name="quality" value={s.quality} onChange={(quality) => set({ quality })} options={AUDIO_QUALITY.map((q) => ({ ...q, label: `${{ mp3: { small: 96, good: 192, best: 320 }, m4a: { small: 96, good: 160, best: 256 }, ogg: { small: 64, good: 128, best: 192 } }[s.fmt as 'mp3'][q.value]}k` }))} />
          )}
          <Segmented label="Sample rate" name="rate" value={s.rate} onChange={(rate) => set({ rate })} options={[{ value: 0, label: 'Keep' }, { value: 44100, label: '44.1 kHz' }, { value: 48000, label: '48 kHz' }]} />
          <Segmented label="Channels" name="channels" value={s.channels} onChange={(channels) => set({ channels })} options={[{ value: 0, label: 'Keep' }, { value: 1, label: 'Mono' }, { value: 2, label: 'Stereo' }]} />
          {s.fmt !== 'wav' && <Check label="Keep song details and cover" hint="Title, artist, album and artwork" checked={s.keepTags} onChange={(keepTags) => set({ keepTags })} />}
        </>
      )}
    />
  );
}
