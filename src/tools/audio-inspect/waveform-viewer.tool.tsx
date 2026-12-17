import { useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { ColorField, Check, Slider, Icon, icons } from '../../ui/fields.tsx';
import Waveform from '../../ui/media/Waveform.tsx';
import { PlayButton, usePlayer } from '../../ui/media/player.tsx';
import { OneAudio, audioSummary, type Loaded } from '../../ui/media/SingleAudioTool.tsx';
import { peaks } from '../../lib/media/dsp.ts';
import { formatTime } from '../../lib/media/audio.ts';
import { baseName } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';

interface Pic {
  style: 'wave' | 'bars' | 'line';
  color: string;
  bg: string;
  clear: boolean;
  width: number;
  height: number;
}

/** Peaks of the whole sound mixed to one channel, for drawing pictures. */
function mixedPeaks(buf: AudioBuffer, n: number): Float32Array {
  const out = new Float32Array(n * 2);
  for (let c = 0; c < buf.numberOfChannels; c += 1) {
    const p = peaks(buf.getChannelData(c), n);
    for (let i = 0; i < n * 2; i += 1) out[i] = i % 2 ? Math.max(out[i], p[i]) : Math.min(out[i], p[i]);
  }
  return out;
}

function drawShape(buf: AudioBuffer, o: Pic): { path: string; bars: [number, number, number, number][] } {
  const W = o.width;
  const H = o.height;
  const mid = H / 2;
  if (o.style === 'bars') {
    const step = Math.max(4, Math.round(W / 120));
    const n = Math.floor(W / step);
    const p = mixedPeaks(buf, n);
    const max = Math.max(1e-6, ...Array.from(p).map(Math.abs));
    return { path: '', bars: Array.from({ length: n }, (_, i) => {
      const h = Math.max(2, (Math.max(Math.abs(p[i * 2]), p[i * 2 + 1]) / max) * (H - 4));
      return [i * step + step * 0.15, mid - h / 2, step * 0.7, h];
    }) };
  }
  const n = Math.min(W, 4000);
  const p = mixedPeaks(buf, n);
  const max = Math.max(1e-6, ...Array.from(p).map(Math.abs));
  const x = (i: number) => ((i + 0.5) / n) * W;
  const y = (v: number) => mid - (v / max) * (mid - 2);
  if (o.style === 'line') {
    let d = '';
    for (let i = 0; i < n; i += 1) d += `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(i % 2 ? p[i * 2 + 1] : p[i * 2]).toFixed(1)}`;
    return { path: d, bars: [] };
  }
  let d = '';
  for (let i = 0; i < n; i += 1) d += `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[i * 2 + 1]).toFixed(1)}`;
  for (let i = n - 1; i >= 0; i -= 1) d += `L${x(i).toFixed(1)} ${y(p[i * 2]).toFixed(1)}`;
  return { path: `${d}Z`, bars: [] };
}

export function waveSvg(buf: AudioBuffer, o: Pic): string {
  const { path, bars } = drawShape(buf, o);
  const bg = o.clear ? '' : `<rect width="100%" height="100%" fill="${o.bg}"/>`;
  const body = bars.length
    ? bars.map(([x, y, w, h]) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(w / 2, 3).toFixed(1)}"/>`).join('')
    : o.style === 'line' ? `<path d="${path}" fill="none" stroke="${o.color}" stroke-width="1.5"/>` : `<path d="${path}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.width}" height="${o.height}" viewBox="0 0 ${o.width} ${o.height}">${bg}<g fill="${o.color}">${body}</g></svg>`;
}

async function wavePng(buf: AudioBuffer, o: Pic): Promise<Blob> {
  const svg = new Blob([waveSvg(buf, o)], { type: 'image/svg+xml' });
  const img = await createImageBitmap(await (async () => {
    const url = URL.createObjectURL(svg);
    const el = new Image();
    el.src = url;
    await el.decode();
    URL.revokeObjectURL(url);
    return el;
  })());
  const c = new OffscreenCanvas(o.width, o.height);
  c.getContext('2d')!.drawImage(img, 0, 0);
  return c.convertToBlob({ type: 'image/png' });
}

function View({ l, open, clear }: { l: Loaded; open: (f: File[]) => void; clear: () => void }) {
  const b = l.buf;
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState(0);
  const [pic, setPic] = useState<Pic>({ style: 'wave', color: '#0f766e', bg: '#ffffff', clear: false, width: 1600, height: 300 });
  const player = usePlayer();
  const span = b.duration / zoom;
  const start = Math.min(pos, Math.max(0, b.duration - span));
  const view: [number, number] = [start, start + span];
  const set = (p: Partial<Pic>) => setPic((x) => ({ ...x, ...p }));
  const name = baseName(l.file.name);
  const previewUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(waveSvg(b, { ...pic, width: 800, height: Math.round((800 * pic.height) / pic.width) }))}`;

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to view this sound instead"
      mainLabel="Sound"
      actions={
        <>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => downloadBlob(new Blob([waveSvg(b, pic)], { type: 'image/svg+xml' }), `${name} waveform.svg`)}>
            <Icon d={icons.download} />
            Save .svg
          </button>
          <button type="button" className="btn btn-primary" onClick={async () => downloadBlob(await wavePng(b, pic), `${name} waveform.png`)}>
            <Icon d={icons.download} />
            Save .png
          </button>
        </>
      }
      panelTitle="Picture"
      panel={
        <>
          <Segmented label="Style" name="style" value={pic.style} onChange={(style) => set({ style })} options={[{ value: 'wave', label: 'Wave' }, { value: 'bars', label: 'Bars' }, { value: 'line', label: 'Line' }]} />
          <ColorField label="Colour" value={pic.color} onChange={(color) => set({ color })} />
          <Check label="See-through background" checked={pic.clear} onChange={(c) => set({ clear: c })} />
          {!pic.clear && <ColorField label="Background" value={pic.bg} onChange={(bg) => set({ bg })} />}
          <Segmented label="Size" name="size" value={`${pic.width}x${pic.height}`} onChange={(v) => { const [w, h] = v.split('x').map(Number); set({ width: w, height: h }); }} options={[{ value: '1600x300', label: 'Wide' }, { value: '1200x630', label: 'Social' }, { value: '1080x1080', label: 'Square' }, { value: '3000x500', label: 'Banner' }]} />
          <img src={previewUrl} alt="Picture preview" className="w-full rounded-lg border border-line" />
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
          <strong className="block truncate text-ink">{l.file.name}</strong>
          {audioSummary(l)}
        </p>
        <PlayButton player={player} id="a" buf={b} from={player.playing ? 0 : start} />
        <button type="button" className="btn btn-ghost" onClick={() => (player.stop(), clear())}>Change file</button>
      </div>
      <Waveform buffer={b} height={260} label="Waveform, zoomed" view={view} playhead={player.playing ? player.time : null} onSeek={(t) => (player.playing ? player.seek(t) : player.play('a', b, t))} />
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-[180px] flex-1">
          <Slider label="Zoom" value={zoom} min={1} max={200} step={1} format={(v) => `${v}× · ${formatTime(b.duration / v, true)} shown`} onChange={setZoom} />
        </div>
        <div className="min-w-[180px] flex-1">
          <Slider label="Position" value={start} min={0} max={Math.max(0, b.duration - span)} step={Math.max(0.001, span / 200)} format={(v) => formatTime(v, true)} onChange={setPos} />
        </div>
      </div>
      <Waveform buffer={b} height={50} label="Whole sound overview" selection={zoom > 1 ? view : null} onSeek={(t) => setPos(Math.max(0, t - span / 2))} />
    </ToolLayout>
  );
}

export default function WaveformViewer() {
  return <OneAudio dropTitle="Drop a sound to see its waveform">{(l, open, clear) => <View key={l.file.name + l.file.size} l={l} open={open} clear={clear} />}</OneAudio>;
}
