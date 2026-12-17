import { useEffect, useRef, useState, type ReactNode } from 'react';
import type * as MB from 'mediabunny';
import Dropzone from '../Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../ToolLayout.tsx';
import Segmented from '../Segmented.tsx';
import { useRunner, useResetOn, type Runner } from '../run.tsx';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { AUDIO_ACCEPT, AUDIO_FORMATS, AUDIO_QUALITY, LOSSLESS, decodeAudio, encodeAudio, formatTime, openInput, type AudioFormat, type AudioQuality } from '../../lib/media/audio.ts';
import Waveform from './Waveform.tsx';
import { PlayButton, usePlayer, type Player } from './player.tsx';

export interface AudioOut {
  fmt: AudioFormat;
  quality: AudioQuality;
}

export function formatFromName(name: string): AudioFormat {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'wav' || ext === 'flac' || ext === 'mp3') return ext;
  if (ext === 'm4a' || ext === 'aac' || ext === 'mp4') return 'm4a';
  if (ext === 'ogg' || ext === 'oga' || ext === 'opus') return 'ogg';
  if (ext === 'aif' || ext === 'aiff') return 'wav';
  return 'mp3';
}

export function AudioOutputField({ value, onChange }: { value: AudioOut; onChange: (v: AudioOut) => void }) {
  return (
    <>
      <Segmented label="Save as" name="audio-format" value={value.fmt} onChange={(fmt) => onChange({ ...value, fmt })} options={AUDIO_FORMATS} />
      {!LOSSLESS.has(value.fmt) && <Segmented label="Quality" name="audio-quality" value={value.quality} onChange={(quality) => onChange({ ...value, quality })} options={AUDIO_QUALITY} />}
    </>
  );
}

export interface Loaded {
  file: File;
  buf: AudioBuffer;
  tags: MB.MetadataTags;
  /** e.g. "MP3" or "AAC in MP4". */
  kind: string;
}

/** Opens one sound file (or a video's sound): handoff, decoding, progress and errors. */
export function useAudioFile() {
  const [file, setFile] = useState<File | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const open = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setLoaded(null);
    setError('');
    setProgress(0);
  };
  useEffect(() => {
    takeHandoff().then((f) => f.length && open(f));
  }, []);
  useEffect(() => {
    if (!file) return;
    let live = true;
    (async () => {
      try {
        const buf = await decodeAudio(file, (p) => live && setProgress(p));
        let tags: MB.MetadataTags = {};
        let kind = file.name.split('.').pop()?.toUpperCase() ?? 'Audio';
        try {
          const input = await openInput(file);
          tags = await input.getMetadataTags();
          const track = await input.getPrimaryAudioTrack();
          const codec = track ? await track.getCodec() : null;
          const fmt = (await input.getFormat()).name;
          if (codec) kind = codecLabel(codec, fmt);
          input.dispose();
        } catch {
          /* tags are optional */
        }
        if (live) setLoaded({ file, buf, tags, kind });
      } catch (e) {
        console.error(e);
        if (live) {
          setError(e instanceof Error ? e.message : 'This file could not be opened.');
          setFile(null);
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [file]);
  return { file, loaded, progress, error, open, clear: () => (setFile(null), setLoaded(null)) };
}

export function codecLabel(codec: string, container: string): string {
  const c = codec.startsWith('pcm') ? 'PCM' : codec.toUpperCase();
  const box = container.replace(/ \(.*\)$/, '');
  if (c === box || (c === 'PCM' && /WAVE|WAV/.test(box)) || (c === 'MP3' && /MP3/.test(box)) || (c === 'FLAC' && /FLAC/.test(box))) return c === 'PCM' ? 'WAV' : c;
  return `${c} in ${box}`;
}

export function audioSummary(l: Loaded): string {
  const b = l.buf;
  return `${l.kind} · ${formatTime(b.duration)} · ${(b.sampleRate / 1000).toFixed(b.sampleRate % 1000 ? 1 : 0)} kHz · ${b.numberOfChannels === 1 ? 'mono' : b.numberOfChannels === 2 ? 'stereo' : `${b.numberOfChannels} channels`} · ${formatBytes(l.file.size)}`;
}

export function Opening({ name, progress }: { name: string; progress: number }) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
        Opening {name}… {progress > 0.02 ? `${Math.round(progress * 100)}%` : ''}
      </p>
    </div>
  );
}

export interface AudioCtx<S> {
  s: S;
  set: (patch: Partial<S>) => void;
  loaded: Loaded;
  buf: AudioBuffer;
  result: AudioBuffer | null;
  player: Player;
  runner: Runner;
  sel: [number, number] | null;
  setSel: (v: [number, number] | null) => void;
}

export interface Processed {
  buf: AudioBuffer;
  info?: string;
  regions?: [number, number][];
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  initial: S | ((buf: AudioBuffer) => S);
  panel?: (c: AudioCtx<S>) => ReactNode;
  process: (buf: AudioBuffer, s: S, sel: [number, number] | null) => Promise<Processed | AudioBuffer>;
  outName: (base: string, s: S) => string;
  /** Lets the user drag a range on the original waveform. */
  selectable?: boolean;
  initialSel?: (buf: AudioBuffer) => [number, number] | null;
  /** Shown above the waveforms. */
  extra?: (c: AudioCtx<S>) => ReactNode;
  action?: string;
}

/** One sound in, one sound out: original and result waveforms, play both, save in any format. */
export default function SingleAudioTool<S extends object>(p: Props<S>) {
  const a = useAudioFile();
  if (!a.file) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint ?? 'MP3, WAV, M4A, OGG, FLAC, or the sound of a video.'} accept={AUDIO_ACCEPT} multiple={false} onFiles={a.open} />
        {a.error && <p role="alert" className="m-0 text-sm font-medium text-danger">{a.error}</p>}
      </div>
    );
  }
  if (!a.loaded) return <Opening name={a.file.name} progress={a.progress} />;
  return <Workspace key={a.loaded.file.name + a.loaded.file.size + a.loaded.file.lastModified} p={p} loaded={a.loaded} open={a.open} clear={a.clear} />;
}

function Workspace<S extends object>({ p, loaded, open, clear }: { p: Props<S>; loaded: Loaded; open: (f: File[]) => void; clear: () => void }) {
  const buf = loaded.buf;
  const [s, setS] = useState<S>(() => (typeof p.initial === 'function' ? (p.initial as (b: AudioBuffer) => S)(buf) : p.initial));
  const [sel, setSel] = useState<[number, number] | null>(() => p.initialSel?.(buf) ?? null);
  const [out, setOut] = useState<AudioOut>({ fmt: formatFromName(loaded.file.name), quality: 'good' });
  const [res, setRes] = useState<Processed | null>(null);
  const [working, setWorking] = useState(false);
  const [err, setErr] = useState('');
  const player = usePlayer();
  const runner = useRunner();
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  useResetOn(runner, [s, out, sel]);

  const seq = useRef(0);
  useEffect(() => {
    const id = (seq.current += 1);
    setWorking(true);
    const t = setTimeout(async () => {
      try {
        const r = await p.process(buf, s, sel);
        if (id !== seq.current) return;
        setRes(r instanceof AudioBuffer ? { buf: r } : r);
        setErr('');
      } catch (e) {
        console.error(e);
        if (id === seq.current) setErr(e instanceof Error ? e.message : 'This could not be done.');
      } finally {
        if (id === seq.current) setWorking(false);
      }
    }, 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, sel, buf]);

  const result = res?.buf ?? null;
  const ctx: AudioCtx<S> = { s, set, loaded, buf, result, player, runner, sel, setSel };

  const save = () => {
    if (!result) return;
    player.stop();
    runner.run(
      async (progress) => {
        progress(`Saving as ${out.fmt.toUpperCase()}…`);
        const blob = await encodeAudio(result, out.fmt, out.quality, (x) => progress(`Saving as ${out.fmt.toUpperCase()}… ${Math.round(x * 100)}%`), loaded.tags);
        return { name: `${p.outName(baseName(loaded.file.name), s)}.${out.fmt}`, blob };
      },
      { title: () => 'Sound saved', note: () => `${out.fmt.toUpperCase()} · ${formatTime(result.duration)}` },
    );
  };

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to open this sound instead"
      mainLabel="Sound"
      actions={<PrimaryButton label={p.action ?? `Save .${out.fmt}`} busy={!!runner.busy} disabled={!result || working} onClick={save} />}
      panelTitle="Options"
      panel={
        <>
          {p.panel?.(ctx)}
          <AudioOutputField value={out} onChange={setOut} />
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink" title={loaded.file.name}>{loaded.file.name}</strong>
          {audioSummary(loaded)}
        </p>
        <button type="button" className="btn btn-ghost" onClick={() => (player.stop(), clear())}>Change file</button>
      </div>
      {p.extra?.(ctx)}
      <section aria-label="Original" className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-3">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold">Original</span>
          <span className="mr-auto min-w-0 truncate text-xs text-muted">{formatTime(buf.duration, true)}{sel && <span className="max-sm:hidden">{` · selected ${formatTime(sel[0], true)} – ${formatTime(sel[1], true)}`}</span>}</span>
          {sel && <PlayButton player={player} id="sel" buf={buf} from={sel[0]} to={sel[1]} label="Play selection" />}
          <PlayButton player={player} id="a" buf={buf} />
        </div>
        <Waveform
          buffer={buf}
          height={p.selectable ? 150 : 110}
          label="Waveform of the original sound"
          selection={sel}
          onSelect={p.selectable ? setSel : undefined}
          regions={res?.regions}
          playhead={player.playing === 'a' || player.playing === 'sel' ? player.time : null}
          onSeek={(t) => player.playing === 'a' && player.seek(t)}
        />
      </section>
      <section aria-label="Result" className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-3">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold">Result</span>
          <span className="mr-auto truncate text-xs text-muted" data-info>
            {working ? 'Working…' : err ? '' : result ? `${formatTime(result.duration, true)}${res?.info ? ` · ${res.info}` : ''}` : ''}
          </span>
          <PlayButton player={player} id="b" buf={working ? null : result} label="Play result" />
        </div>
        {err ? (
          <p role="alert" className="m-0 rounded-lg bg-danger-soft p-3 text-sm font-medium text-danger">{err}</p>
        ) : result ? (
          <Waveform buffer={result} height={110} label="Waveform of the result" dim={working} playhead={player.playing === 'b' ? player.time : null} onSeek={(t) => player.playing === 'b' && player.seek(t)} />
        ) : (
          <div className="h-[110px] rounded-lg bg-surface2" />
        )}
      </section>
    </ToolLayout>
  );
}

/** The empty → opening → open flow for tools that only look at one sound. */
export function OneAudio({ dropTitle, dropHint, children }: { dropTitle: string; dropHint?: string; children: (l: Loaded, open: (f: File[]) => void, clear: () => void) => ReactNode }) {
  const a = useAudioFile();
  if (!a.file) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={dropTitle} hint={dropHint ?? 'MP3, WAV, M4A, OGG, FLAC, or the sound of a video.'} accept={AUDIO_ACCEPT} multiple={false} onFiles={a.open} />
        {a.error && <p role="alert" className="m-0 text-sm font-medium text-danger">{a.error}</p>}
      </div>
    );
  }
  if (!a.loaded) return <Opening name={a.file.name} progress={a.progress} />;
  return <>{children(a.loaded, a.open, a.clear)}</>;
}
