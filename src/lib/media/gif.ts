// Video (or canvases) to animated GIF, encoded in a worker.
import { mb, openInput } from './audio.ts';

export interface GifOpts {
  start: number;
  end: number;
  fps: number;
  width: number;
  colors: number;
  perFrame: boolean;
  loop: boolean;
  /** Playback speed, 2 = twice as fast. */
  speed: number;
}

export async function videoToGif(file: Blob, o: GifOpts, onProgress?: (p: number) => void): Promise<Blob> {
  const m = await mb();
  const input = await openInput(file);
  const worker = new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module' });
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) throw new Error('No video picture was found in this file.');
    const w = Math.max(16, Math.round(o.width));
    const sw = await vt.getSquarePixelWidth();
    const sh = await vt.getSquarePixelHeight();
    const rot = await vt.getRotation();
    const [dw, dh] = rot % 180 ? [sh, sw] : [sw, sh];
    const h = Math.max(16, Math.round((w * dh) / dw));
    const sink = new m.CanvasSink(vt, { width: w, height: h, fit: 'fill', poolSize: 1 });
    const step = 1 / o.fps;
    const times: number[] = [];
    for (let t = o.start; t < o.end - 1e-6; t += step * o.speed) times.push(t);
    if (!times.length) times.push(o.start);
    // GIF delays are in hundredths of a second.
    const delay = Math.max(2, Math.round(100 / o.fps)) * 10;
    let i = 0;
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      i += 1;
      if (!wc) continue;
      const c = wc.canvas;
      const g = (c as OffscreenCanvas).getContext('2d') as OffscreenCanvasRenderingContext2D;
      const data = g.getImageData(0, 0, w, h).data.buffer;
      worker.postMessage({ type: 'frame', data, width: w, height: h, delay }, [data]);
      onProgress?.((i / times.length) * 0.7);
    }
    return await new Promise<Blob>((ok, fail) => {
      worker.onmessage = (e) => {
        if (e.data.type === 'progress') onProgress?.(0.7 + e.data.value * 0.3);
        else if (e.data.type === 'done') ok(new Blob([e.data.bytes], { type: 'image/gif' }));
        else if (e.data.type === 'error') fail(new Error(e.data.message));
      };
      worker.postMessage({ type: 'finish', colors: o.colors, perFrame: o.perFrame, loop: o.loop });
    });
  } finally {
    worker.terminate();
    input.dispose();
  }
}
