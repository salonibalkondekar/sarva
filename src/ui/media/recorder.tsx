import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../../lib/media/audio.ts';

export interface Device {
  id: string;
  label: string;
}

/** Cameras or microphones, with names once permission is given. */
export function useDevices(kind: 'videoinput' | 'audioinput', ready: boolean) {
  const [list, setList] = useState<Device[]>([]);
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const read = () =>
      navigator.mediaDevices.enumerateDevices().then((ds) =>
        setList(ds.filter((d) => d.kind === kind).map((d, i) => ({ id: d.deviceId, label: d.label || `${kind === 'videoinput' ? 'Camera' : 'Microphone'} ${i + 1}` }))),
      );
    read();
    navigator.mediaDevices.addEventListener('devicechange', read);
    return () => navigator.mediaDevices.removeEventListener('devicechange', read);
  }, [kind, ready]);
  return list;
}

/** The best recording format this browser offers. */
export function pickMime(video: boolean): string {
  const list = video
    ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    : ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
  return list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? '';
}

export function permissionText(e: unknown, what: string): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return `Permission to use the ${what} was refused. Allow it in the address bar and try again.`;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return `No ${what} was found.`;
  if (name === 'NotReadableError') return `The ${what} is busy in another app. Close it there and try again.`;
  if (name === 'AbortError') return 'Cancelled.';
  return `The ${what} could not be started.`;
}

export type RecState = 'idle' | 'recording' | 'paused';

/** Records a stream with MediaRecorder: start, pause, resume, stop → Blob. */
export function useRecorder() {
  const [state, setState] = useState<RecState>('idle');
  const [elapsed, setElapsed] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const clock = useRef({ base: 0, from: 0 });
  const timer = useRef(0);
  const done = useRef<((b: Blob) => void) | null>(null);

  const tick = () => setElapsed(clock.current.base + (performance.now() - clock.current.from) / 1000);

  const start = (stream: MediaStream, mime: string) => {
    chunks.current = [];
    const r = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 160_000 } : undefined);
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      clearInterval(timer.current);
      setState('idle');
      done.current?.(new Blob(chunks.current, { type: r.mimeType || mime || 'video/webm' }));
      done.current = null;
    };
    r.start(1000);
    rec.current = r;
    clock.current = { base: 0, from: performance.now() };
    setElapsed(0);
    timer.current = window.setInterval(tick, 200);
    setState('recording');
  };
  const pause = () => {
    if (rec.current?.state !== 'recording') return;
    rec.current.pause();
    clock.current.base += (performance.now() - clock.current.from) / 1000;
    clearInterval(timer.current);
    setState('paused');
  };
  const resume = () => {
    if (rec.current?.state !== 'paused') return;
    rec.current.resume();
    clock.current.from = performance.now();
    timer.current = window.setInterval(tick, 200);
    setState('recording');
  };
  const stop = () =>
    new Promise<Blob>((ok) => {
      if (!rec.current || rec.current.state === 'inactive') return;
      done.current = ok;
      rec.current.stop();
    });
  useEffect(() => () => {
    clearInterval(timer.current);
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
  }, []);
  return { state, elapsed, start, pause, resume, stop };
}

/** A live input level bar for a stream's sound. */
export function LevelMeter({ stream, label = 'Input level' }: { stream: MediaStream | null; label?: string }) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!stream || !stream.getAudioTracks().length) return;
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let raf = 0;
    const loop = () => {
      an.getFloatTimeDomainData(buf);
      let p = 0;
      for (const v of buf) p = Math.max(p, Math.abs(v));
      setLevel((prev) => Math.max(p, prev * 0.9));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      void ctx.close();
    };
  }, [stream]);
  const db = level > 0 ? 20 * Math.log10(level) : -100;
  const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
  return (
    <div className="flex items-center gap-2" aria-label={label} role="meter" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(db)}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface2">
        <div className={`h-full rounded-full transition-[width] duration-75 ${db > -3 ? 'bg-danger' : 'bg-accent-strong'}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-14 text-right text-xs tabular-nums text-muted">{db > -99 ? `${Math.round(db)} dB` : '–'}</span>
    </div>
  );
}

export function RecTimer({ state, elapsed }: { state: RecState; elapsed: number }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold tabular-nums" role="timer" aria-live="off">
      <span className={`h-2.5 w-2.5 rounded-full ${state === 'recording' ? 'animate-pulse bg-danger' : state === 'paused' ? 'bg-muted' : 'bg-line-strong'}`} aria-hidden="true" />
      {formatTime(elapsed)}
      {state === 'paused' && <span className="font-normal text-muted">paused</span>}
    </span>
  );
}

/** "3, 2, 1" before starting, if asked for. */
export function useCountdown() {
  const [n, setN] = useState(0);
  const run = (secs: number) =>
    new Promise<void>((ok) => {
      if (!secs) return ok();
      let left = secs;
      setN(left);
      const t = setInterval(() => {
        left -= 1;
        setN(left);
        if (left <= 0) {
          clearInterval(t);
          ok();
        }
      }, 1000);
    });
  return { n, run };
}

export const stopStream = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
