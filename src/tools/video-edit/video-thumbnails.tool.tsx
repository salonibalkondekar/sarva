import SingleVideoTool, { outBase, videoSummary, type VideoFile } from '../../ui/media/SingleVideoTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { framesAt } from '../../lib/media/video.ts';
import { formatTime } from '../../lib/media/audio.ts';

interface S {
  cols: number;
  rows: number;
  width: number;
  times: boolean;
  header: boolean;
  dark: boolean;
}

/** A contact sheet: frames in a grid, with times and a title line. */
export async function contactSheet(v: VideoFile, s: S, onProgress?: (p: number) => void): Promise<Blob> {
  const n = s.cols * s.rows;
  const gap = Math.round(s.width / 160);
  const cellW = Math.floor((s.width - gap * (s.cols + 1)) / s.cols);
  const cellH = Math.round((cellW * v.height) / v.width);
  const head = s.header ? Math.round(s.width / 28) : 0;
  const H = head + gap + s.rows * (cellH + gap);
  const c = new OffscreenCanvas(s.width, H);
  const g = c.getContext('2d')!;
  g.fillStyle = s.dark ? '#111' : '#fff';
  g.fillRect(0, 0, s.width, H);
  const times = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * v.probe.duration);
  const frames = await framesAt(v.file, times, { width: cellW * 2, height: cellH * 2 });
  const fs = Math.max(11, Math.round(cellW / 14));
  if (s.header) {
    g.fillStyle = s.dark ? '#eee' : '#222';
    g.font = `600 ${Math.round(head * 0.42)}px system-ui, sans-serif`;
    g.textBaseline = 'middle';
    g.fillText(v.file.name, gap, head * 0.38);
    g.font = `${Math.round(head * 0.3)}px system-ui, sans-serif`;
    g.fillStyle = s.dark ? '#aaa' : '#666';
    g.fillText(videoSummary(v), gap, head * 0.8);
  }
  frames.forEach((f, i) => {
    const x = gap + (i % s.cols) * (cellW + gap);
    const y = head + gap + Math.floor(i / s.cols) * (cellH + gap);
    g.drawImage(f.canvas, x, y, cellW, cellH);
    if (s.times) {
      const label = formatTime(f.t);
      g.font = `600 ${fs}px system-ui, sans-serif`;
      const tw = g.measureText(label).width + fs * 0.8;
      g.fillStyle = 'rgba(0,0,0,.65)';
      g.fillRect(x + cellW - tw - fs * 0.3, y + cellH - fs * 1.6, tw, fs * 1.35);
      g.fillStyle = '#fff';
      g.textBaseline = 'middle';
      g.fillText(label, x + cellW - tw - fs * 0.3 + fs * 0.4, y + cellH - fs * 0.92);
    }
    onProgress?.((i + 1) / frames.length);
  });
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
}

export default function VideoThumbnails() {
  return (
    <SingleVideoTool<S>
      dropTitle="Drop a video to make a sheet of thumbnails"
      action="Save sheet"
      initial={{ cols: 4, rows: 4, width: 1600, times: true, header: true, dark: false }}
      run={async ({ v, s }, progress) => ({ blob: await contactSheet(v, s, progress), name: `${outBase(v)} thumbnails.jpg` })}
      panel={({ s, set }) => (
        <>
          <Segmented label="Columns" name="cols" columns={4} value={s.cols} onChange={(cols) => set({ cols })} options={[2, 3, 4, 5, 6, 8].map((x) => ({ value: x, label: String(x) }))} />
          <Segmented label="Rows" name="rows" columns={4} value={s.rows} onChange={(rows) => set({ rows })} options={[1, 2, 3, 4, 5, 6, 8, 10].map((x) => ({ value: x, label: String(x) }))} />
          <p className="m-0 text-[13px] text-ink2">{s.cols * s.rows} frames, spread evenly through the video.</p>
          <Segmented label="Width" name="width" value={s.width} onChange={(width) => set({ width })} options={[{ value: 1200, label: '1200' }, { value: 1600, label: '1600' }, { value: 2400, label: '2400' }]} />
          <Check label="Show times" checked={s.times} onChange={(times) => set({ times })} />
          <Check label="Title line" hint="File name, size and length" checked={s.header} onChange={(header) => set({ header })} />
          <Check label="Dark background" checked={s.dark} onChange={(dark) => set({ dark })} />
        </>
      )}
    />
  );
}
