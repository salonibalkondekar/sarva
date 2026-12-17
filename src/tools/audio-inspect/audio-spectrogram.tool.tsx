import { useEffect, useRef, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Icon, icons, Slider } from '../../ui/fields.tsx';
import { PlayButton, usePlayer } from '../../ui/media/player.tsx';
import { useWidth } from '../../ui/media/Waveform.tsx';
import { OneAudio, audioSummary, type Loaded } from '../../ui/media/SingleAudioTool.tsx';
import { runDsp } from '../../lib/media/dsp-client.ts';
import { formatTime } from '../../lib/media/audio.ts';
import { baseName } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

interface S {
  size: number;
  scale: 'log' | 'linear';
  colors: 'heat' | 'mono' | 'ocean';
  floor: number;
}

// Colour ramps: [position, r, g, b]
const RAMPS: Record<S['colors'], [number, number, number, number][]> = {
  heat: [[0, 0, 0, 4], [0.25, 60, 15, 110], [0.5, 180, 40, 100], [0.75, 250, 140, 40], [1, 252, 253, 191]],
  mono: [[0, 0, 0, 0], [1, 255, 255, 255]],
  ocean: [[0, 3, 5, 26], [0.35, 20, 70, 140], [0.7, 40, 190, 180], [1, 230, 255, 220]],
};
function ramp(name: S['colors']): Uint8ClampedArray {
  const stops = RAMPS[name];
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i += 1) {
    const t = i / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k += 1;
    const [p0, r0, g0, b0] = stops[k];
    const [p1, r1, g1, b1] = stops[k + 1];
    const f = (t - p0) / (p1 - p0 || 1);
    lut[i * 3] = r0 + (r1 - r0) * f;
    lut[i * 3 + 1] = g0 + (g1 - g0) * f;
    lut[i * 3 + 2] = b0 + (b1 - b0) * f;
  }
  return lut;
}

const AXIS = 46;

function paint(canvas: HTMLCanvasElement, spec: { data: Float32Array; bins: number; columns: number }, sr: number, dur: number, s: S, H: number, ink: string) {
  const W = spec.columns + AXIS;
  canvas.width = W;
  canvas.height = H + 22;
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, W, H + 22);
  const img = g.createImageData(spec.columns, H);
  const lut = ramp(s.colors);
  const nyq = sr / 2;
  const fMin = 30;
  const binOf = (y: number) => {
    const t = 1 - y / (H - 1);
    const f = s.scale === 'log' ? fMin * (nyq / fMin) ** t : t * nyq;
    return Math.min(spec.bins - 1, Math.max(0, Math.round((f / nyq) * spec.bins)));
  };
  const rows = Array.from({ length: H }, (_, y) => binOf(y));
  for (let x = 0; x < spec.columns; x += 1) {
    for (let y = 0; y < H; y += 1) {
      const v = spec.data[x * spec.bins + rows[y]];
      const t = Math.max(0, Math.min(1, (v - s.floor) / -s.floor));
      const c = Math.round(t * 255) * 3;
      const o = (y * spec.columns + x) * 4;
      img.data[o] = lut[c];
      img.data[o + 1] = lut[c + 1];
      img.data[o + 2] = lut[c + 2];
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, AXIS, 0);
  g.fillStyle = ink;
  g.font = '11px system-ui, sans-serif';
  g.textAlign = 'right';
  const ticks = s.scale === 'log' ? [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000] : [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => Math.round(t * nyq));
  for (const f of ticks) {
    if (f > nyq) continue;
    const t = s.scale === 'log' ? Math.log(f / fMin) / Math.log(nyq / fMin) : f / nyq;
    if (t < 0) continue;
    const y = Math.round((1 - t) * (H - 1));
    g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, AXIS - 6, Math.min(H - 2, Math.max(10, y + 4)));
    g.fillRect(AXIS - 4, y, 3, 1);
  }
  g.textAlign = 'center';
  const steps = Math.max(1, Math.min(Math.round(spec.columns / 110), Math.floor(dur * 2)));
  for (let i = 0; i <= steps; i += 1) {
    const x = AXIS + (i / steps) * (spec.columns - 1);
    g.fillText(formatTime((i / steps) * dur, dur < 30), Math.min(W - 18, Math.max(AXIS + 14, x)), H + 15);
  }
}

function View({ l, open, clear }: { l: Loaded; open: (f: File[]) => void; clear: () => void }) {
  const b = l.buf;
  const [s, setS] = useState<S>({ size: 2048, scale: 'log', colors: 'heat', floor: -100 });
  const [spec, setSpec] = useState<{ data: Float32Array; bins: number; columns: number } | null>(null);
  const [busy, setBusy] = useState(true);
  const [wrap, width] = useWidth<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = usePlayer();
  const set = (p: Partial<S>) => setS((x) => ({ ...x, ...p }));
  const H = 380;
  const cols = Math.max(200, Math.min(4000, (width || 800) - AXIS));

  useEffect(() => {
    if (!width) return;
    let live = true;
    setBusy(true);
    runDsp('spectrogram', b, s.size, cols).then((r) => {
      if (live) {
        setSpec(r);
        setBusy(false);
      }
    });
    return () => {
      live = false;
    };
  }, [b, s.size, cols, width]);

  useEffect(() => {
    if (spec && canvas.current) paint(canvas.current, spec, b.sampleRate, b.duration, s, H, getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || '#888');
  }, [spec, s, b]);

  const savePng = async () => {
    const c = document.createElement('canvas');
    const big = await runDsp('spectrogram', b, s.size, 2400);
    paint(c, big, b.sampleRate, b.duration, s, 800, '#666');
    c.toBlob((blob) => blob && downloadBlob(blob, `${baseName(l.file.name)} spectrogram.png`), 'image/png');
  };

  const playX = player.playing ? AXIS + (player.time / b.duration) * ((spec?.columns ?? cols) - 1) : null;

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to view this sound instead"
      mainLabel="Sound"
      actions={
        <button type="button" className="btn btn-primary" disabled={!spec} onClick={savePng}>
          <Icon d={icons.download} />
          Save .png
        </button>
      }
      panelTitle="Options"
      panel={
        <>
          <Segmented label="Frequency scale" name="scale" value={s.scale} onChange={(scale) => set({ scale })} options={[{ value: 'log', label: 'Musical (log)' }, { value: 'linear', label: 'Even' }]} />
          <Segmented label="Detail" name="size" value={s.size} onChange={(size) => set({ size })} options={[{ value: 1024, label: 'Timing' }, { value: 2048, label: 'Balanced' }, { value: 8192, label: 'Pitch' }]} />
          <Segmented label="Colours" name="colors" value={s.colors} onChange={(colors) => set({ colors })} options={[{ value: 'heat', label: 'Heat' }, { value: 'ocean', label: 'Ocean' }, { value: 'mono', label: 'Grey' }]} />
          <Slider label="Show sounds down to" value={s.floor} min={-140} max={-40} step={5} format={(v) => `${v} dB`} onChange={(floor) => set({ floor })} />
          <p className="m-0 text-xs text-muted">Time runs left to right, pitch bottom to top. Brighter means louder. Click to play from a point.</p>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong className="block truncate text-ink">{l.file.name}</strong>
          {audioSummary(l)}
        </p>
        <PlayButton player={player} id="a" buf={b} />
        <button type="button" className="btn btn-ghost" onClick={() => (player.stop(), clear())}>Change file</button>
      </div>
      <div ref={wrap} className="relative w-full overflow-hidden rounded-xl border border-line bg-surface p-2">
        <canvas
          ref={canvas}
          role="img"
          aria-label="Spectrogram"
          className={`block max-w-full cursor-crosshair ${busy ? 'opacity-60' : ''}`}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - r.left) / r.width) * e.currentTarget.width - AXIS;
            const t = Math.max(0, (x / ((spec?.columns ?? cols) - 1)) * b.duration);
            player.play('a', b, t);
          }}
        />
        {playX !== null && canvas.current && <div className="pointer-events-none absolute top-2 w-px bg-white/80" style={{ left: 8 + (playX * canvas.current.clientWidth) / canvas.current.width, height: (H * canvas.current.clientWidth) / canvas.current.width }} />}
        {busy && <p role="status" className="absolute left-1/2 top-1/2 m-0 -translate-x-1/2 text-sm text-ink2">Working out the frequencies…</p>}
      </div>
    </ToolLayout>
  );
}

export default function AudioSpectrogram() {
  return <OneAudio dropTitle="Drop a sound to see its spectrogram">{(l, open, clear) => <View key={l.file.name + l.file.size} l={l} open={open} clear={clear} />}</OneAudio>;
}
