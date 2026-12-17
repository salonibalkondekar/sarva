import { useEffect, useRef, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Icon, icons, SelectField } from '../../ui/fields.tsx';
import Waveform from '../../ui/media/Waveform.tsx';
import { usePlayer } from '../../ui/media/player.tsx';
import { OneAudio, audioSummary, type Loaded } from '../../ui/media/SingleAudioTool.tsx';
import { formatTime, resample } from '../../lib/media/audio.ts';
import { LANGUAGES, languageName, toCues, toSrt, toText, toVtt, type Segment } from '../../lib/media/subtitles.ts';
import type { WhisperReply, WhisperRequest } from '../../lib/media/whisper.worker.ts';
import { baseName } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

type Mode = 'text' | 'subs';
interface S {
  language: string; // '' = find out
  task: 'transcribe' | 'translate';
  times: boolean;
  fmt: 'srt' | 'vtt';
  chars: number;
  lines: number;
}
type Phase = { kind: 'idle' } | { kind: 'busy'; text: string; load?: number; done: number } | { kind: 'done'; secs: number } | { kind: 'error'; text: string };

function Work({ l, mode, open, clear }: { l: Loaded; mode: Mode; open: (f: File[]) => void; clear: () => void }) {
  const [s, setS] = useState<S>({ language: '', task: 'transcribe', times: false, fmt: 'srt', chars: 42, lines: 2 });
  const [segs, setSegs] = useState<Segment[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [lang, setLang] = useState('');
  const [ran, setRan] = useState<Pick<S, 'language' | 'task'> | null>(null);
  const [copied, setCopied] = useState(false);
  const worker = useRef<Worker | null>(null);
  const player = usePlayer();
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));
  const dur = l.buf.duration;

  useEffect(() => () => worker.current?.terminate(), []);

  const run = async () => {
    worker.current?.terminate();
    setSegs([]);
    setLang('');
    setRan({ language: s.language, task: s.task });
    setPhase({ kind: 'busy', text: 'Getting the sound ready…', done: 0 });
    const t0 = performance.now();
    const mono = await resample(l.buf, 16000, 1);
    const audio = new Float32Array(mono.getChannelData(0));
    const w = new Worker(new URL('../../lib/media/whisper.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = (e: MessageEvent<WhisperReply>) => {
      const m = e.data;
      if (m.type === 'status') setPhase((p) => ({ kind: 'busy', text: m.text, load: m.load, done: p.kind === 'busy' ? p.done : 0 }));
      else if (m.type === 'language') setLang(m.code);
      else if (m.type === 'segment') setSegs((all) => [...all, m.seg]);
      else if (m.type === 'progress') setPhase((p) => (p.kind === 'busy' ? { ...p, load: undefined, done: m.done } : p));
      else if (m.type === 'done') setPhase({ kind: 'done', secs: (performance.now() - t0) / 1000 });
      else setPhase({ kind: 'error', text: `The speech model stopped: ${m.message}` });
    };
    w.onerror = () => setPhase({ kind: 'error', text: 'The speech model could not start in this browser.' });
    const base = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}`;
    const req: WhisperRequest = { type: 'run', audio, language: s.language || null, task: s.task, base };
    w.postMessage(req, [audio.buffer]);
  };
  const cancel = () => {
    worker.current?.terminate();
    worker.current = null;
    setPhase(segs.length ? { kind: 'done', secs: 0 } : { kind: 'idle' });
  };

  const busy = phase.kind === 'busy';
  const name = baseName(l.file.name);
  const out = () => {
    if (mode === 'text') return { text: toText(segs, s.times), file: `${name}.txt`, type: 'text/plain' };
    const cues = toCues(segs, s.chars, s.lines);
    return s.fmt === 'srt' ? { text: toSrt(cues), file: `${name}.srt`, type: 'application/x-subrip' } : { text: toVtt(cues), file: `${name}.vtt`, type: 'text/vtt' };
  };
  const save = () => {
    const o = out();
    downloadBlob(new Blob([o.text], { type: `${o.type};charset=utf-8` }), o.file);
  };
  const copy = async () => {
    if (!(await copyText(out().text))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const stale = ran && (ran.language !== s.language || ran.task !== s.task) && !busy;
  const ext = mode === 'text' ? 'txt' : s.fmt;
  const playingAt = player.playing === 'all' ? player.time : null;
  const current = playingAt === null ? -1 : segs.findIndex((x) => playingAt >= x.start && playingAt < x.end);
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (current >= 0) listRef.current?.children[current]?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  return (
    <ToolLayout
      mainLabel="Transcript"
      onFiles={open}
      overlayText="Drop to open this sound instead"
      actions={
        segs.length > 0 ? (
          <>
            <button type="button" className="btn btn-ghost" aria-label={copied ? 'Copied' : 'Copy'} onClick={copy}><Icon d={icons.copy} /><span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span></button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={save}><Icon d={icons.download} />Save .{ext}</button>
          </>
        ) : undefined
      }
      panelTitle="Options"
      panel={
        <>
          <SelectField label="Language" value={s.language} onChange={(language) => set({ language })} options={[{ value: '', label: 'Find out for me' }, ...LANGUAGES.map(([value, label]) => ({ value, label }))]} />
          <Segmented label="Write in" name="task" value={s.task} onChange={(task) => set({ task })} options={[{ value: 'transcribe', label: 'As spoken' }, { value: 'translate', label: 'English' }]} />
          {mode === 'text' ? (
            <Check label="Show times" hint="Each line starts with [m:ss]" checked={s.times} onChange={(times) => set({ times })} />
          ) : (
            <>
              <Segmented label="File type" name="fmt" value={s.fmt} onChange={(fmt) => set({ fmt })} options={[{ value: 'srt', label: 'SRT' }, { value: 'vtt', label: 'VTT' }]} />
              <Segmented label="Line length" name="chars" value={s.chars} onChange={(chars) => set({ chars })} options={[{ value: 32, label: '32' }, { value: 42, label: '42' }, { value: 60, label: '60' }]} />
              <Segmented label="Lines per card" name="lines" value={s.lines} onChange={(lines) => set({ lines })} options={[{ value: 1, label: '1' }, { value: 2, label: '2' }]} />
            </>
          )}
        </>
      }
    >
      <section aria-label="Sound" className="card flex flex-col gap-3 p-3">
        <div className="flex items-center gap-2">
          <button type="button" className="icon-quiet h-9 w-9 flex-none" aria-label={player.playing ? 'Pause' : 'Play'} onClick={() => (player.playing ? player.stop() : player.play('all', l.buf, player.time < dur - 0.05 ? player.time : 0))}>
            {player.playing ? <Icon d="M7 5h3v14H7zM14 5h3v14h-3z" /> : <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>}
          </button>
          <p className="m-0 min-w-0 flex-1 truncate text-[13px]"><span className="font-medium">{l.file.name}</span> <span className="text-muted" data-info>{audioSummary(l)}</span></p>
          <button type="button" className="btn btn-ghost h-8 flex-none px-2.5 text-xs" onClick={() => (player.stop(), worker.current?.terminate(), clear())}>Change file</button>
        </div>
        <Waveform buffer={l.buf} height={72} label={`Waveform of ${l.file.name}`} playhead={playingAt ?? (player.time || null)} onSeek={(t) => (player.playing ? player.seek(t) : player.play('all', l.buf, t))} />
        <div className="flex flex-wrap items-center gap-3">
          {busy ? (
            <>
              <div className="min-w-[160px] flex-1">
                <p className="m-0 mb-1 text-[13px] text-ink2" role="status">{phase.load !== undefined ? `${phase.text} ${Math.round(phase.load * 100)}%` : `${phase.text} ${formatTime(phase.done)} of ${formatTime(dur)}`}</p>
                <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round((phase.load ?? phase.done / dur) * 100)}%` }} /></div>
              </div>
              <button type="button" className="btn btn-ghost" onClick={cancel}>Stop</button>
            </>
          ) : (
            <>
              <p className="m-0 flex-1 text-[13px] text-ink2" data-done>
                {phase.kind === 'done' && `${segs.length} line${segs.length === 1 ? '' : 's'}${lang ? ` · ${languageName(lang)}${ran?.task === 'translate' && lang !== 'en' ? ' → English' : ''}` : ''}${phase.secs ? ` · took ${formatTime(phase.secs)}` : ''}`}
                {phase.kind === 'idle' && 'Speech is turned into text on this device. The 78 MB speech model loads once, then works offline.'}
                {phase.kind === 'error' && <span role="alert" className="font-medium text-danger">{phase.text}</span>}
              </p>
              <button type="button" className="btn btn-primary" onClick={run}>{phase.kind === 'idle' ? (mode === 'text' ? 'Write it down' : 'Make subtitles') : stale ? 'Run again with new options' : 'Run again'}</button>
            </>
          )}
        </div>
      </section>
      {segs.length > 0 && (
        <ol ref={listRef} className="card m-0 flex list-none flex-col gap-0.5 p-2" aria-label="Lines">
          {segs.map((x, i) => (
            <li key={i} className={`flex items-start gap-2 rounded-lg px-1.5 py-1 ${i === current ? 'bg-accent-soft' : ''}`} data-seg>
              <button type="button" className="mt-1 flex-none rounded px-1.5 py-0.5 text-xs tabular-nums text-muted hover:bg-line hover:text-ink" aria-label={`Play from ${formatTime(x.start)}`} data-at={x.start.toFixed(2)} onClick={() => player.play('all', l.buf, x.start)}>{formatTime(x.start)}</button>
              <textarea
                aria-label={`Line ${i + 1}`}
                className="field min-h-0 flex-1 resize-none [field-sizing:content] border-transparent bg-transparent px-1.5 py-1 text-sm leading-relaxed hover:border-line focus:border-accent"
                rows={Math.max(1, Math.ceil(x.text.length / 90))}
                value={x.text}
                onChange={(e) => setSegs((all) => all.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)))}
              />
            </li>
          ))}
        </ol>
      )}
    </ToolLayout>
  );
}

export default function Transcriber({ mode }: { mode: Mode }) {
  return (
    <OneAudio dropTitle={mode === 'text' ? 'Drop a recording to turn into text' : 'Drop a video or recording to subtitle'} dropHint="MP3, M4A, WAV, MP4, MOV, WebM and more. It never leaves your device.">
      {(l, open, clear) => <Work key={l.file.name + l.file.size} l={l} mode={mode} open={open} clear={clear} />}
    </OneAudio>
  );
}
