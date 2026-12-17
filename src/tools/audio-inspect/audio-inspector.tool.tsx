import { useEffect, useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { useRunner } from '../../ui/run.tsx';
import Waveform from '../../ui/media/Waveform.tsx';
import { PlayButton, usePlayer } from '../../ui/media/player.tsx';
import { OneAudio, audioSummary, type Loaded } from '../../ui/media/SingleAudioTool.tsx';
import { Card, Note, Stats, Table, jsonFile } from '../pdf-inspect/common.tsx';
import { runDsp } from '../../lib/media/dsp-client.ts';
import type { Analysis } from '../../lib/media/dsp.ts';
import { probe, codecName, type Probe } from '../../lib/media/probe.ts';
import { formatTime, gainToDb } from '../../lib/media/audio.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

const db = (g: number, unit = 'dB') => (g > 0 ? `${gainToDb(g).toFixed(1)} ${unit}` : 'silent');

function advice(a: Analysis): { tone: 'ok' | 'warn'; text: string }[] {
  const out: { tone: 'ok' | 'warn'; text: string }[] = [];
  if (a.clipped > 0) out.push({ tone: 'warn', text: `${a.clipped.toLocaleString()} samples hit the ceiling, so it may sound distorted in places.` });
  if (gainToDb(a.truePeak) > -1 && a.clipped === 0) out.push({ tone: 'warn', text: 'Peaks go above -1 dB. Streaming services may distort it slightly when they convert it.' });
  if (Number.isFinite(a.lufs) && a.lufs < -20) out.push({ tone: 'warn', text: `Quiet (${a.lufs.toFixed(1)} LUFS). Most music is around -14 LUFS and podcasts around -16. Normalize Audio can fix this.` });
  if (Number.isFinite(a.lufs) && a.lufs > -9) out.push({ tone: 'warn', text: `Very loud (${a.lufs.toFixed(1)} LUFS). Streaming services will turn it down.` });
  if (a.correlation !== null && a.correlation > 0.999) out.push({ tone: 'warn', text: 'Both sides are the same: this is really mono saved as stereo. Saving as mono halves the size.' });
  if (a.correlation !== null && a.correlation < -0.3) out.push({ tone: 'warn', text: 'The two sides cancel each other out. On one speaker it may sound thin or vanish.' });
  if (Math.abs(a.dc) > 0.01) out.push({ tone: 'warn', text: 'The wave is off-centre (DC offset). This wastes headroom and can cause clicks at cuts.' });
  if (a.leadingSilence > 1 || a.trailingSilence > 1) out.push({ tone: 'warn', text: `Silence at the ${a.leadingSilence > 1 ? `start (${a.leadingSilence.toFixed(1)} s)` : ''}${a.leadingSilence > 1 && a.trailingSilence > 1 ? ' and ' : ''}${a.trailingSilence > 1 ? `end (${a.trailingSilence.toFixed(1)} s)` : ''}. Remove Silence can trim it.` });
  if (!out.length) out.push({ tone: 'ok', text: 'No problems found: no clipping, healthy level, centred wave.' });
  return out;
}

function Inspect({ l, open, clear }: { l: Loaded; open: (f: File[]) => void; clear: () => void }) {
  const [a, setA] = useState<Analysis | null>(null);
  const [p, setP] = useState<Probe | null>(null);
  const player = usePlayer();
  const runner = useRunner();
  useEffect(() => {
    runDsp('analyze', l.buf).then(setA).catch(console.error);
    probe(l.file).then(setP).catch(() => setP(null));
  }, [l]);
  const cover = useMemo(() => {
    const img = l.tags.images?.[0];
    return img ? URL.createObjectURL(new Blob([img.data as Uint8Array<ArrayBuffer>], { type: img.mimeType })) : '';
  }, [l]);
  useEffect(() => () => { if (cover) URL.revokeObjectURL(cover); }, [cover]);
  const b = l.buf;
  const t = l.tags;
  const tagRows: [string, string][] = [
    ['Title', t.title], ['Artist', t.artist], ['Album', t.album], ['Album artist', t.albumArtist], ['Track', t.trackNumber ? `${t.trackNumber}${t.tracksTotal ? ` of ${t.tracksTotal}` : ''}` : undefined],
    ['Genre', t.genre], ['Year', t.date ? String(t.date.getFullYear()) : undefined], ['Comment', t.comment],
  ].filter((r): r is [string, string] => !!r[1]);

  const report = () => ({
    file: l.file.name, size: l.file.size, container: p?.container, codec: p?.audio?.codec, bitrate: p?.audio?.bitrate, duration: b.duration, sampleRate: b.sampleRate, channels: b.numberOfChannels,
    tags: Object.fromEntries(tagRows), loudness: a && { integratedLufs: a.lufs, rangeLu: a.range, peakDb: gainToDb(a.peak), truePeakDb: gainToDb(a.truePeak), rmsDb: gainToDb(a.rms), dcOffset: a.dc, clippedSamples: a.clipped, stereoCorrelation: a.correlation, leadingSilence: a.leadingSilence, trailingSilence: a.trailingSilence },
  });

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to inspect this sound instead"
      mainLabel="Sound"
      actions={
        <button type="button" className="btn btn-primary" disabled={!a} onClick={() => { const f = jsonFile(`${baseName(l.file.name)} report.json`, report()); downloadBlob(f.blob, f.name); }}>
          Save report
        </button>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        {cover && <img src={cover} alt="Cover art" className="h-12 w-12 flex-none rounded-lg object-cover" />}
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong className="block truncate text-ink">{l.file.name}</strong>
          {audioSummary(l)}
        </p>
        <PlayButton player={player} id="a" buf={b} />
        <button type="button" className="btn btn-ghost" onClick={() => (player.stop(), clear())}>Change file</button>
      </div>
      <Waveform buffer={b} height={90} label="Waveform" playhead={player.playing ? player.time : null} onSeek={(x) => player.playing && player.seek(x)} />
      <Stats
        items={[
          { label: 'Length', value: formatTime(b.duration, true) },
          { label: 'Format', value: p?.audio ? codecName(p.audio.codec) : l.kind, hint: p?.container },
          { label: 'Bitrate', value: p?.audio?.bitrate ? `${Math.round(p.audio.bitrate / 1000)} kbps` : `${Math.round((l.file.size * 8) / b.duration / 1000)} kbps`, hint: p?.audio?.bitrate ? undefined : 'whole file' },
          { label: 'Sample rate', value: `${(b.sampleRate / 1000).toFixed(1).replace('.0', '')} kHz` },
          { label: 'Channels', value: b.numberOfChannels === 1 ? 'Mono' : b.numberOfChannels === 2 ? 'Stereo' : b.numberOfChannels },
          { label: 'Size', value: formatBytes(l.file.size) },
        ]}
      />
      {a ? (
        <>
          <Stats
            items={[
              { label: 'Loudness', value: Number.isFinite(a.lufs) ? `${a.lufs.toFixed(1)} LUFS` : 'silent', hint: 'How loud it sounds' },
              { label: 'Loudness range', value: `${a.range.toFixed(1)} LU`, hint: 'Quiet to loud parts' },
              { label: 'Peak', value: db(a.peak), hint: 'Loudest sample' },
              { label: 'True peak', value: db(a.truePeak, 'dBTP'), hint: 'Between samples' },
              { label: 'Average level', value: db(a.rms), hint: 'RMS' },
              { label: 'Clipped samples', value: a.clipped.toLocaleString() },
            ]}
          />
          <div className="flex flex-col gap-2">
            {advice(a).map((x) => <Note key={x.text} tone={x.tone}>{x.text}</Note>)}
          </div>
        </>
      ) : (
        <p role="status" className="m-0 text-sm text-ink2">Measuring loudness…</p>
      )}
      {tagRows.length > 0 && (
        <Card title="Song details">
          <Table label="Song details" head={['', '']} rows={tagRows} />
        </Card>
      )}
    </ToolLayout>
  );
}

export default function AudioInspector() {
  return <OneAudio dropTitle="Drop a sound to inspect it">{(l, open, clear) => <Inspect key={l.file.name + l.file.size} l={l} open={open} clear={clear} />}</OneAudio>;
}
