import { useEffect, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Dropzone from '../../ui/Dropzone.tsx';
import { useVideoFile, videoSummary, type VideoFile } from '../../ui/media/SingleVideoTool.tsx';
import { Card, Stats, Table, jsonFile } from '../pdf-inspect/common.tsx';
import { openInput, VIDEO_ACCEPT, formatTime } from '../../lib/media/audio.ts';
import { codecName } from '../../lib/media/probe.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

const RAW_NAMES: Record<string, string> = { '©too': 'Made with', encoder: 'Made with', '©day': 'Date', '©xyz': 'Location', com_apple_quicktime_location_ISO6709: 'Location', com_apple_quicktime_make: 'Camera make', com_apple_quicktime_model: 'Camera model', com_apple_quicktime_software: 'Software', major_brand: 'Brand' };

interface TrackRow {
  kind: string;
  codec: string;
  detail: string;
  language: string;
  bitrate: number;
}

async function tracksOf(file: File): Promise<{ rows: TrackRow[]; codecString: string[] }> {
  const input = await openInput(file);
  try {
    const rows: TrackRow[] = [];
    const codecString: string[] = [];
    for (const t of await input.getTracks()) {
      const stats = await t.computePacketStats(300).catch(() => null);
      const lang = await t.getLanguageCode().catch(() => 'und');
      const cs = await t.getCodecParameterString().catch(() => null);
      if (cs) codecString.push(cs);
      if (t.isVideoTrack()) {
        rows.push({ kind: 'Video', codec: codecName((await t.getCodec()) ?? '?'), detail: `${await t.getSquarePixelWidth()}×${await t.getSquarePixelHeight()}${stats ? ` · ${Math.round(stats.averagePacketRate * 100) / 100} fps` : ''}${(await t.getRotation()) ? ` · turned ${await t.getRotation()}°` : ''}`, language: lang, bitrate: stats?.averageBitrate ?? 0 });
      } else if (t.isAudioTrack()) {
        rows.push({ kind: 'Sound', codec: codecName((await t.getCodec()) ?? '?'), detail: `${(await t.getSampleRate()) / 1000} kHz · ${await t.getNumberOfChannels()} ch`, language: lang, bitrate: stats?.averageBitrate ?? 0 });
      } else {
        rows.push({ kind: 'Subtitles', codec: String((await t.getCodec()) ?? '?'), detail: '', language: lang, bitrate: 0 });
      }
    }
    return { rows, codecString };
  } finally {
    input.dispose();
  }
}

function View({ v, open, clear }: { v: VideoFile; open: (f: File[]) => void; clear: () => void }) {
  const [tracks, setTracks] = useState<{ rows: TrackRow[]; codecString: string[] } | null>(null);
  useEffect(() => {
    tracksOf(v.file).then(setTracks).catch(() => setTracks({ rows: [], codecString: [] }));
  }, [v]);
  const p = v.probe;
  const t = p.tags;
  const tagRows = ([
    ['Title', t.title], ['Artist', t.artist], ['Album', t.album], ['Comment', t.comment], ['Description', t.description], ['Genre', t.genre],
    ['Date', t.date ? t.date.toLocaleString() : undefined], ['Recorded', t.creationTime ? t.creationTime.toLocaleString() : undefined],
    ...Object.entries(t.raw ?? {}).filter(([k, val]) => typeof val === 'string' && val.length < 200 && !/^(title|artist|album|comment|genre|date)$/i.test(k)).map(([k, val]) => [RAW_NAMES[k] ?? k, val as string]),
  ] as [string, string | undefined][]).filter((r): r is [string, string] => !!r[1]);
  const total = (v.file.size * 8) / p.duration;
  const report = () => ({ file: v.file.name, size: v.file.size, container: p.container, mime: p.mime, duration: p.duration, bitrate: total, tracks: tracks?.rows, codecs: tracks?.codecString, tags: Object.fromEntries(tagRows) });
  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to look at this video instead"
      mainLabel="Video"
      actions={<button type="button" className="btn btn-primary" onClick={() => { const f = jsonFile(`${baseName(v.file.name)} details.json`, report()); downloadBlob(f.blob, f.name); }}>Save report</button>}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong className="block truncate text-ink">{v.file.name}</strong>
          {videoSummary(v)}
        </p>
        <button type="button" className="btn btn-ghost" onClick={clear}>Change file</button>
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <video src={v.url} controls playsInline aria-label="Video" className="max-h-[40vh] w-full rounded-xl bg-black object-contain" />
        <Stats
          items={[
            { label: 'Length', value: formatTime(p.duration, true) },
            { label: 'Size', value: `${v.width}×${v.height}`, hint: v.width / v.height > 1.7 && v.width / v.height < 1.8 ? '16:9' : v.height > v.width ? 'portrait' : undefined },
            { label: 'Frame rate', value: p.video?.fps ? `${Math.round(p.video.fps * 100) / 100}` : '–', hint: 'frames a second' },
            { label: 'Bitrate', value: `${(total / 1_000_000).toFixed(2)} Mbps`, hint: 'whole file' },
            { label: 'Container', value: p.container.replace(/ \(.*\)/, '') },
            { label: 'File size', value: formatBytes(v.file.size) },
          ]}
        />
      </div>
      <Card title="Tracks">
        {tracks ? (
          <Table label="Tracks" head={['Kind', 'Format', 'Details', 'Language', 'Bitrate']} rows={tracks.rows.map((r) => [r.kind, r.codec, r.detail, r.language === 'und' ? '–' : r.language, r.bitrate ? `${Math.round(r.bitrate / 1000)} kbps` : '–'])} />
        ) : (
          <p className="m-0 p-4 text-sm text-ink2" role="status">Reading tracks…</p>
        )}
      </Card>
      {tagRows.length > 0 && (
        <Card title="Details saved in the file">
          <Table label="Tags" head={['', '']} rows={tagRows} />
        </Card>
      )}
    </ToolLayout>
  );
}

export default function VideoMetadata() {
  const f = useVideoFile();
  if (!f.v) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        {f.file ? <p role="status" className="m-0 text-sm text-ink2">Opening {f.file.name}…</p> : <Dropzone variant="hero" title="Drop a video to see its details" hint="Format, size, frame rate, tracks and hidden details." accept={VIDEO_ACCEPT} multiple={false} onFiles={f.open} />}
        {f.error && <p role="alert" className="m-0 text-sm font-medium text-danger">{f.error}</p>}
      </div>
    );
  }
  return <View key={f.v.url} v={f.v} open={f.open} clear={f.clear} />;
}
