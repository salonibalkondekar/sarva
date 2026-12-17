import { useEffect, useRef, useState, type ReactNode } from 'react';
import Dropzone from '../Dropzone.tsx';
import ToolLayout, { PrimaryButton } from '../ToolLayout.tsx';
import { useRunner, useResetOn, type Runner } from '../run.tsx';
import { takeHandoff } from '../../lib/handoff.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { VIDEO_ACCEPT, formatTime } from '../../lib/media/audio.ts';
import { framesAt } from '../../lib/media/video.ts';
import { codecName, probe, type Probe } from '../../lib/media/probe.ts';

export interface VideoFile {
  file: File;
  url: string;
  probe: Probe;
  /** Display size after the file's own rotation. */
  width: number;
  height: number;
}

export function videoSummary(v: VideoFile): string {
  const p = v.probe;
  const vi = p.video!;
  return [codecName(vi.codec), `${v.width}×${v.height}`, vi.fps ? `${Math.round(vi.fps * 100) / 100} fps` : '', formatTime(p.duration), p.audio ? codecName(p.audio.codec) : 'no sound', formatBytes(v.file.size)].filter(Boolean).join(' · ');
}

/** Opens one video: handoff, probing and errors. */
export function useVideoFile() {
  const [file, setFile] = useState<File | null>(null);
  const [v, setV] = useState<VideoFile | null>(null);
  const [error, setError] = useState('');
  const open = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setV(null);
    setFile(f);
  };
  useEffect(() => {
    takeHandoff().then((f) => f.length && open(f));
  }, []);
  useEffect(() => {
    if (!file) return;
    let live = true;
    let url = '';
    probe(file)
      .then((p) => {
        if (!live) return;
        if (!p.video) throw new Error(p.audio ? 'This file has sound but no picture. Use the audio tools for it.' : 'No video was found in this file.');
        if (!p.video.canDecode) throw new Error(`This browser cannot play ${codecName(p.video.codec)} video. Try Chrome or Edge.`);
        url = URL.createObjectURL(file);
        const turned = p.video.rotation % 180 !== 0;
        setV({ file, url, probe: p, width: turned ? p.video.height : p.video.width, height: turned ? p.video.width : p.video.height });
      })
      .catch((e) => {
        if (!live) return;
        setError(e instanceof Error && !/^[A-Z][a-z]+Error/.test(e.name) ? e.message : 'This file could not be opened as a video.');
        setFile(null);
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  return { file, v, error, open, clear: () => (setFile(null), setV(null)) };
}

/** A strip of frames with a range you can drag at both ends. */
export function Timeline({ v, sel, onSel, time, onSeek }: { v: VideoFile; sel: [number, number]; onSel: (s: [number, number]) => void; time: number; onSeek: (t: number) => void }) {
  const dur = v.probe.duration;
  const [thumbs, setThumbs] = useState<string[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<'a' | 'b' | null>(null);
  useEffect(() => {
    let live = true;
    const n = 10;
    const h = 54;
    const w = Math.round((h * v.width) / v.height);
    framesAt(v.file, Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * dur), { width: w * 2, height: h * 2 })
      .then(async (fs) => {
        const urls = await Promise.all(fs.map(async (f) => {
          const c = f.canvas;
          const blob = c instanceof OffscreenCanvas ? await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 }) : await new Promise<Blob>((r) => (c as HTMLCanvasElement).toBlob((b) => r(b!), 'image/jpeg', 0.7));
          return URL.createObjectURL(blob);
        }));
        if (live) setThumbs(urls);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [v, dur]);
  useEffect(() => () => thumbs.forEach((u) => URL.revokeObjectURL(u)), [thumbs]);
  const at = (x: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(dur, ((x - r.left) / r.width) * dur));
  };
  const pct = (t: number) => `${(t / dur) * 100}%`;
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const t = at(e.clientX);
    if (drag.current === 'a') onSel([Math.min(t, sel[1] - 0.1), sel[1]]);
    else onSel([sel[0], Math.max(t, sel[0] + 0.1)]);
    onSeek(t);
  };
  const handle = (which: 'a' | 'b') => (
    <button
      type="button"
      aria-label={which === 'a' ? 'Start handle' : 'End handle'}
      className="absolute top-0 z-10 flex h-full w-3.5 -translate-x-1/2 cursor-ew-resize items-center justify-center rounded-md border-0 bg-accent-strong p-0"
      style={{ left: pct(which === 'a' ? sel[0] : sel[1]) }}
      onPointerDown={(e) => {
        drag.current = which;
        (e.target as Element).setPointerCapture(e.pointerId);
        e.stopPropagation();
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0;
        if (!d) return;
        e.preventDefault();
        if (which === 'a') onSel([Math.max(0, Math.min(sel[0] + d, sel[1] - 0.1)), sel[1]]);
        else onSel([sel[0], Math.min(dur, Math.max(sel[1] + d, sel[0] + 0.1))]);
      }}
    >
      <span className="h-5 w-0.5 rounded bg-on-accent" />
    </button>
  );
  return (
    <div className="select-none px-2">
      <div ref={bar} className="relative h-[54px] cursor-pointer" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerDown={(e) => onSeek(at(e.clientX))}>
        <div className="absolute inset-0 flex overflow-hidden rounded-md bg-surface2">
          {thumbs.map((u, i) => <img key={i} src={u} alt="" className="h-full min-w-0 flex-1 object-cover" draggable={false} />)}
        </div>
        <div className="absolute inset-y-0 left-0 rounded-l-md bg-black/55" style={{ width: pct(sel[0]) }} />
        <div className="absolute inset-y-0 right-0 rounded-r-md bg-black/55" style={{ left: pct(sel[1]) }} />
        <div className="absolute inset-y-0 border-y-[3px] border-accent-strong" style={{ left: pct(sel[0]), width: `calc(${pct(sel[1] - sel[0])})` }} />
        <div className="pointer-events-none absolute -inset-y-1 w-0.5 bg-ink" style={{ left: pct(time) }} />
        {handle('a')}
        {handle('b')}
      </div>
    </div>
  );
}

export interface VideoCtx<S> {
  v: VideoFile;
  s: S;
  set: (patch: Partial<S>) => void;
  sel: [number, number];
  setSel: (s: [number, number]) => void;
  time: number;
  seek: (t: number) => void;
  runner: Runner;
  video: React.RefObject<HTMLVideoElement | null>;
}

interface Props<S> {
  dropTitle: string;
  dropHint?: string;
  initial: S | ((v: VideoFile) => S);
  panel?: (c: VideoCtx<S>) => ReactNode;
  run: (c: VideoCtx<S>, progress: (p: number) => void) => Promise<{ blob: Blob; name: string; note?: string }>;
  action: string;
  /** Show the trim timeline. */
  trim?: boolean;
  /** Replaces the video player (e.g. a crop frame). */
  stage?: (c: VideoCtx<S>) => ReactNode;
  /** A line under the player, e.g. the expected size. */
  footer?: (c: VideoCtx<S>) => ReactNode;
}

/** One video in, one out, with a player, optional trim timeline and the result to watch. */
export default function SingleVideoTool<S extends object>(p: Props<S>) {
  const f = useVideoFile();
  if (!f.file) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={p.dropTitle} hint={p.dropHint ?? 'MP4, MOV, WebM, MKV and more. Nothing is uploaded.'} accept={VIDEO_ACCEPT} multiple={false} onFiles={f.open} />
        {f.error && <p role="alert" className="m-0 text-sm font-medium text-danger">{f.error}</p>}
      </div>
    );
  }
  if (!f.v) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
          Opening {f.file.name}…
        </p>
      </div>
    );
  }
  return <Workspace key={f.v.url} p={p} v={f.v} open={f.open} clear={f.clear} />;
}

function Workspace<S extends object>({ p, v, open, clear }: { p: Props<S>; v: VideoFile; open: (f: File[]) => void; clear: () => void }) {
  const [s, setS] = useState<S>(() => (typeof p.initial === 'function' ? (p.initial as (x: VideoFile) => S)(v) : p.initial));
  const [sel, setSel] = useState<[number, number]>([0, v.probe.duration]);
  const [time, setTime] = useState(0);
  const [out, setOut] = useState<{ url: string; name: string; size: number } | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const runner = useRunner();
  const set = (patch: Partial<S>) => setS((prev) => ({ ...prev, ...patch }));
  useResetOn(runner, [s, sel]);
  useEffect(() => {
    setOut((o) => {
      if (o) URL.revokeObjectURL(o.url);
      return null;
    });
  }, [s, sel]);
  useEffect(() => () => { if (out) URL.revokeObjectURL(out.url); }, [out]);

  const seek = (t: number) => {
    setTime(t);
    if (video.current) video.current.currentTime = t;
  };
  const ctx: VideoCtx<S> = { v, s, set, sel, setSel, time, seek, runner, video };

  const go = () => {
    video.current?.pause();
    runner.run(
      async (progress) => {
        progress('Starting…');
        const r = await p.run(ctx, (x) => progress(`Working… ${Math.round(x * 100)}%`));
        setOut({ url: URL.createObjectURL(r.blob), name: r.name, size: r.blob.size });
        return { name: r.name, blob: r.blob };
      },
      {
        title: () => 'Video saved',
        note: (files) => {
          const size = files[0].blob.size;
          const diff = Math.round((1 - size / v.file.size) * 100);
          return `${diff > 0 ? `${diff}% smaller` : diff < 0 ? `${-diff}% larger` : 'same size'} than the original`;
        },
      },
    );
  };

  return (
    <ToolLayout onFiles={open} overlayText="Drop to open this video instead" mainLabel="Video" actions={<PrimaryButton label={p.action} busy={!!runner.busy} onClick={go} />} panelTitle="Options" panel={p.panel?.(ctx)} runner={runner}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong data-name className="block truncate text-ink" title={v.file.name}>{v.file.name}</strong>
          <span data-summary>{videoSummary(v)}</span>
        </p>
        <button type="button" className="btn btn-ghost" onClick={clear}>Change file</button>
      </div>
      {p.stage ? (
        p.stage(ctx)
      ) : (
        <div className="flex min-h-0 items-center justify-center overflow-hidden rounded-xl bg-black">
          <video
            ref={video}
            src={v.url}
            controls
            playsInline
            preload="metadata"
            aria-label="Original video"
            className="max-h-[52vh] w-full object-contain"
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setTime(t);
              if (p.trim && t >= sel[1] && !e.currentTarget.paused) e.currentTarget.pause();
            }}
          />
        </div>
      )}
      {p.trim && <Timeline v={v} sel={sel} onSel={setSel} time={time} onSeek={seek} />}
      {p.footer?.(ctx)}
      {out && (
        <section aria-label="Result" className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
          <p className="m-0 text-[13px]">
            <strong>Result</strong> <span className="text-muted" data-result-info>{out.name} · {formatBytes(out.size)}</span>
          </p>
          {/\.(gif|png|jpe?g|webp)$/i.test(out.name) ? (
            <img src={out.url} alt="Result" className="max-h-[36vh] self-center rounded-lg object-contain" />
          ) : /\.(mp4|webm|mov|mkv)$/i.test(out.name) ? (
            <video src={out.url} controls playsInline aria-label="Result video" className="max-h-[36vh] w-full rounded-lg bg-black object-contain" />
          ) : null}
        </section>
      )}
    </ToolLayout>
  );
}

export const outBase = (v: VideoFile) => baseName(v.file.name);
