import { useEffect, useRef, useState, type ReactNode } from 'react';
import ToolLayout, { PrimaryButton } from '../ToolLayout.tsx';
import Segmented from '../Segmented.tsx';
import { Slider } from '../fields.tsx';
import { useRunner } from '../run.tsx';
import { TimeField } from './fields.tsx';
import { AudioOutputField, type AudioOut } from './SingleAudioTool.tsx';
import { useThemeColors, useWidth } from './Waveform.tsx';
import { bitrateOf, dbToGain, encodeStream, formatTime, LOSSLESS } from '../../lib/media/audio.ts';
import { RATE, noteName, type Fill } from '../../lib/media/synth.ts';
import { formatBytes } from '../../lib/format.ts';

/** Plays a fill function live, a short chunk at a time, a little ahead of the speakers. */
export function useStream() {
  const ctx = useRef<AudioContext | null>(null);
  const job = useRef<{ timer: number; master: GainNode; sources: Set<AudioBufferSourceNode>; started: number; doneAt: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const last = useRef<Float32Array>(new Float32Array(0));

  const stop = () => {
    const j = job.current;
    if (!j || !ctx.current) return;
    job.current = null;
    clearInterval(j.timer);
    const now = ctx.current.currentTime;
    j.master.gain.setTargetAtTime(0, now, 0.01);
    setTimeout(() => j.sources.forEach((s) => s.stop()), 80);
    setPlaying(false);
  };

  /** volume() is read for every chunk; length in seconds, or null to play until stopped. */
  const start = (fill: Fill, volume: () => number, length: number | null) => {
    stop();
    ctx.current ??= new AudioContext({ sampleRate: RATE });
    const c = ctx.current;
    void c.resume();
    const master = c.createGain();
    master.connect(c.destination);
    const started = c.currentTime + 0.06;
    const total = length === null ? Infinity : Math.round(length * RATE);
    const j = { timer: 0, master, sources: new Set<AudioBufferSourceNode>(), started, doneAt: Infinity };
    let pos = 0;
    let gain = volume();
    const pump = () => {
      const ahead = document.hidden ? 2 : 0.25;
      while (pos < total && started + pos / RATE < c.currentTime + ahead) {
        const n = Math.min(4800, total - pos);
        const buf = c.createBuffer(2, n, RATE);
        const l = buf.getChannelData(0);
        const r = buf.getChannelData(1);
        fill([l, r], n);
        const target = volume();
        for (let i = 0; i < n; i++) {
          const g = gain + ((target - gain) * i) / n;
          l[i] *= g;
          r[i] *= g;
        }
        gain = target;
        last.current = l;
        const src = c.createBufferSource();
        src.buffer = buf;
        src.connect(master);
        src.onended = () => j.sources.delete(src);
        src.start(started + pos / RATE);
        j.sources.add(src);
        pos += n;
      }
      if (pos >= total && c.currentTime > started + total / RATE + 0.05) stop();
    };
    pump();
    j.timer = window.setInterval(pump, 40);
    job.current = j;
    setPlaying(true);
  };

  /** Seconds heard so far, or -1 when stopped. */
  const position = () => (job.current && ctx.current ? ctx.current.currentTime - job.current.started : -1);
  useEffect(() => () => {
    stop();
    void ctx.current?.close();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { playing, start, stop, position, last };
}

/** A moving picture of the sound: live while playing, a still preview otherwise. */
export function Scope({ preview, live, playing, label, height = 180 }: { preview: Float32Array; live: { current: Float32Array }; playing: boolean; label: string; height?: number }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const col = useThemeColors(['accent-strong', 'border']);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const cv = canvas.current;
      if (!cv || !width) return;
      const dpr = devicePixelRatio || 1;
      cv.width = width * dpr;
      cv.height = height * dpr;
      const g = cv.getContext('2d')!;
      g.scale(dpr, dpr);
      g.strokeStyle = col.border;
      g.beginPath();
      g.moveTo(0, height / 2);
      g.lineTo(width, height / 2);
      g.stroke();
      let data = playing && live.current.length ? live.current : preview;
      // Start at an upward zero crossing so a steady tone stands still.
      let from = 0;
      for (let i = 1; i < Math.min(data.length / 2, 2400); i++) if (data[i - 1] < 0 && data[i] >= 0) { from = i; break; }
      data = data.subarray(from, from + 1200);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      const scale = (height / 2 - 8) / Math.max(peak, 0.05);
      g.strokeStyle = col['accent-strong'];
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 0; x < width; x++) {
        const v = data[Math.floor((x / width) * data.length)] ?? 0;
        const y = height / 2 - v * scale;
        if (x) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
      if (playing) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [width, height, playing, preview, col, live]);
  return (
    <div ref={box} className="w-full">
      <canvas ref={canvas} role="img" aria-label={label} style={{ width: '100%', height }} />
    </div>
  );
}

/** A frequency box with a log slider and the musical note it is closest to. */
export function FreqField({ label, value, onChange, min = 20, max = 20000 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  const toPos = (f: number) => Math.log(f / min) / Math.log(max / min);
  const fromPos = (p: number) => {
    const f = min * (max / min) ** p;
    return f < 100 ? Math.round(f * 10) / 10 : Math.round(f);
  };
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (t: string) => {
    const v = Number(t);
    if (Number.isFinite(v) && v > 0) onChange(Math.min(max, Math.max(min, v)));
    else setText(String(value));
  };
  return (
    <div className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
      <label className="flex flex-col gap-1.5">
        {label}
        <span className="flex items-center gap-2">
          <input aria-label={label} className="field w-full min-w-0 tabular-nums" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)} />
          <span className="flex-none text-[13px] font-normal text-muted">Hz</span>
        </span>
      </label>
      <input type="range" aria-label={`${label} slider`} className="accent-[var(--accent)]" min={0} max={1} step={0.001} value={toPos(value)} onChange={(e) => onChange(fromPos(e.target.valueAsNumber))} />
      <span className="text-xs font-normal text-muted">{noteName(value) || ' '}</span>
    </div>
  );
}

const LENGTHS = [
  { value: 10, label: '10 s' },
  { value: 60, label: '1 min' },
  { value: 600, label: '10 min' },
  { value: 3600, label: '1 h' },
];

export interface GenApi<S> {
  s: S;
  set: (p: Partial<S>) => void;
  playing: boolean;
  play: () => void;
  stop: () => void;
  position: () => number;
  /** Plays a short sound once, e.g. a keypad press. */
  blip: (fill: Fill, secs: number) => void;
}

interface Props<S> {
  initial: S;
  make: (get: () => S) => Fill;
  /** Length in seconds, or null for sounds that go on until stopped (then a length is chosen for saving). */
  length: (s: S) => number | null;
  mono: (s: S) => boolean;
  panel: (api: GenApi<S>) => ReactNode;
  /** Extra content under the player. */
  stage?: (api: GenApi<S>) => ReactNode;
  /** Replaces the waveform picture. */
  display?: (api: GenApi<S>) => ReactNode;
  name: (s: S) => string;
  label: string;
  volume?: number;
  /** Shown under the play button. */
  readout?: (s: S) => ReactNode;
  disabled?: (s: S) => boolean;
  /** For sounds that play until stopped but save to a length set in the panel. */
  saveLength?: (s: S) => number;
}

/** Shell for the sound generators: play live, change settings while listening, save a file. */
export default function GeneratorTool<S>({ initial, make, length, mono, panel, stage, display, name, label, volume = -12, readout, disabled, saveLength }: Props<S>) {
  const [s, setS] = useState(initial);
  const [vol, setVol] = useState(volume);
  const [secs, setSecs] = useState(60);
  const [out, setOut] = useState<AudioOut>({ fmt: 'mp3', quality: 'good' });
  const sRef = useRef(s);
  sRef.current = s;
  const volRef = useRef(vol);
  volRef.current = vol;
  const stream = useStream();
  const runner = useRunner();
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));
  const len = length(s);
  const saveLen = len ?? saveLength?.(s) ?? secs;

  const [preview, setPreview] = useState(() => new Float32Array(0));
  useEffect(() => {
    const f = make(() => s);
    const l = new Float32Array(2400);
    f([l, new Float32Array(2400)], 2400);
    setPreview(l);
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

  const play = () => stream.start(make(() => sRef.current), () => dbToGain(volRef.current), len);
  const blipCtx = useRef<AudioContext | null>(null);
  const blip = (fill: Fill, t: number) => {
    blipCtx.current ??= new AudioContext({ sampleRate: RATE });
    const c = blipCtx.current;
    void c.resume();
    const n = Math.round(t * RATE);
    const buf = c.createBuffer(2, n, RATE);
    fill([buf.getChannelData(0), buf.getChannelData(1)], n);
    const g = c.createGain();
    g.gain.value = dbToGain(volRef.current);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(g).connect(c.destination);
    src.start();
  };
  const api: GenApi<S> = { s, set, playing: stream.playing, play, stop: stream.stop, position: stream.position, blip };

  const save = () =>
    runner.run(async (progress) => {
      const f = make(() => s);
      const total = Math.round(saveLen * RATE);
      const g = dbToGain(vol);
      const edge = len === null && !saveLength ? RATE * 0.01 : 0;
      const one = mono(s);
      let at = 0;
      const pull = (n: number) => {
        const l = new Float32Array(n);
        const r = new Float32Array(n);
        f([l, r], n);
        for (let i = 0; i < n; i++) {
          const k = at + i;
          const e = edge ? Math.min(1, k / edge, (total - k) / edge) : 1;
          l[i] *= g * e;
          r[i] *= g * e;
        }
        at += n;
        return one ? [l] : [l, r];
      };
      const blob = await encodeStream(pull, total, RATE, out.fmt, out.quality, (p) => progress(`Making the file… ${Math.round(p * 100)}%`));
      return { name: `${name(s)}.${out.fmt}`, blob };
    });

  const bps = LOSSLESS.has(out.fmt) ? (out.fmt === 'wav' ? RATE * 16 * (mono(s) ? 1 : 2) : RATE * 16 * (mono(s) ? 1 : 2) * 0.6) : bitrateOf(out.fmt, out.quality) ?? 128000;
  const off = disabled?.(s) ?? false;

  return (
    <ToolLayout
      mainLabel="Sound"
      actions={<PrimaryButton label={`Save .${out.fmt}`} busy={!!runner.busy} disabled={off || saveLen <= 0} onClick={save} />}
      panelTitle="Options"
      panel={
        <>
          {panel(api)}
          <Slider label="Volume" value={vol} min={-40} max={0} onChange={setVol} format={(v) => `${v} dB`} />
          {len === null && !saveLength && (
            <>
              <Segmented label="Length to save" name="length" value={LENGTHS.some((x) => x.value === secs) ? secs : -1} onChange={(v) => v > 0 && setSecs(v)} options={LENGTHS} />
              <div className="flex"><TimeField label="Exact length" value={secs} max={3 * 3600} onChange={(v) => v > 0 && setSecs(v)} /></div>
            </>
          )}
          <AudioOutputField value={out} onChange={setOut} />
          <p className="m-0 text-xs text-muted" data-plan>{formatTime(saveLen)} · about {formatBytes((saveLen * bps) / 8)}</p>
        </>
      }
      runner={runner}
    >
      <section aria-label="Player" className="card flex flex-col items-center gap-4 p-5">
        {display ? display(api) : <Scope preview={preview} live={stream.last} playing={stream.playing} label={label} />}
        {readout && <div className="text-center">{readout(s)}</div>}
        {stream.playing ? (
          <button type="button" className="btn btn-primary min-w-[140px]" onClick={stream.stop}><span className="h-3 w-3 rounded-sm bg-on-accent" aria-hidden="true" />Stop</button>
        ) : (
          <button type="button" className="btn btn-primary min-w-[140px]" disabled={off} onClick={play}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>Play</button>
        )}
      </section>
      {stage?.(api)}
    </ToolLayout>
  );
}
