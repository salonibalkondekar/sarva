import MediaBatchTool from '../../ui/media/MediaBatchTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { convertVideo, type Container } from '../../lib/media/video.ts';
import { VIDEO_ACCEPT, formatTime } from '../../lib/media/audio.ts';
import { codecName } from '../../lib/media/probe.ts';
import { baseName } from '../../lib/format.ts';
import { ContainerField } from './shared.tsx';

interface S {
  container: Container;
  quality: 'keep' | 'small' | 'good' | 'best';
  maxP: number;
  sound: boolean;
}

export default function VideoConverter() {
  return (
    <MediaBatchTool<S>
      dropTitle="Drop videos to convert"
      dropHint="MP4, MOV, WebM, MKV and more. Many at once is fine."
      accept={VIDEO_ACCEPT}
      initial={{ container: 'mp4', quality: 'keep', maxP: 0, sound: true }}
      action="Convert"
      zipName="videos.zip"
      noun={['video', 'videos']}
      describe={(p) => (p.video ? `${codecName(p.video.codec)} · ${p.video.width}×${p.video.height} · ${formatTime(p.duration)}${p.audio ? ` · ${codecName(p.audio.codec)}` : ' · no sound'}` : 'no picture')}
      reject={(p) => (!p.video ? 'No video picture in this file.' : !p.video.canDecode ? `This browser cannot play ${codecName(p.video.codec)} video.` : '')}
      convert={async (it, s, progress) => {
        const v = it.probe!.video!;
        const short = Math.min(v.width, v.height);
        const scale = s.maxP && s.maxP < short ? s.maxP / short : 0;
        const r = await convertVideo(it.file, {
          container: s.container,
          ...(scale ? { width: Math.round(v.width * scale), height: Math.round(v.height * scale) } : {}),
          ...(s.quality !== 'keep' ? { quality: s.quality } : {}),
          audio: s.sound ? 'keep' : 'drop',
        }, progress);
        return { name: `${baseName(it.file.name)}.${s.container}`, blob: r.blob, note: r.copied ? 'picture copied, no quality lost' : `${r.width}×${r.height}` };
      }}
      panel={({ s, set }) => (
        <>
          <ContainerField label="Convert to" value={s.container} onChange={(container) => set({ container })} />
          <p className="m-0 text-xs text-muted">{s.container === 'mp4' ? 'MP4 plays on every phone, computer and TV.' : s.container === 'webm' ? 'WebM is made for websites.' : s.container === 'mov' ? 'MOV suits Apple apps like iMovie and Final Cut.' : 'MKV suits media players like VLC.'}</p>
          <Segmented label="Quality" name="quality" columns={4} value={s.quality} onChange={(quality) => set({ quality })} options={[{ value: 'keep', label: 'Same' }, { value: 'small', label: 'Smaller' }, { value: 'good', label: 'Good' }, { value: 'best', label: 'Best' }]} />
          <Segmented label="Largest size" name="maxP" columns={4} value={s.maxP} onChange={(maxP) => set({ maxP })} options={[{ value: 0, label: 'Keep' }, { value: 1080, label: '1080p' }, { value: 720, label: '720p' }, { value: 480, label: '480p' }]} />
          <Segmented label="Sound" name="sound" value={s.sound ? 'keep' : 'drop'} onChange={(x) => set({ sound: x === 'keep' })} options={[{ value: 'keep', label: 'Keep' }, { value: 'drop', label: 'Remove' }]} />
        </>
      )}
    />
  );
}
