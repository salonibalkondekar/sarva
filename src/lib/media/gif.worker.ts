// Builds an animated GIF from frames sent one by one.
// @ts-ignore gifenc ships no type declarations
import { GIFEncoder, quantize, applyPalette } from 'gifenc';

type Msg =
  | { type: 'frame'; data: ArrayBuffer; width: number; height: number; delay: number }
  | { type: 'finish'; colors: number; perFrame: boolean; loop: boolean };

const frames: { data: Uint8Array; width: number; height: number; delay: number }[] = [];

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data;
  if (m.type === 'frame') {
    frames.push({ data: new Uint8Array(m.data), width: m.width, height: m.height, delay: m.delay });
    return;
  }
  try {
    const gif = GIFEncoder();
    let shared: number[][] | null = null;
    if (!m.perFrame && frames.length) {
      // One palette for the whole animation, from a sample of every frame.
      const per = Math.max(1, Math.floor(400_000 / frames.length));
      const sample = new Uint8Array(per * frames.length * 4);
      let o = 0;
      for (const f of frames) {
        const px = f.data.length / 4;
        const step = Math.max(1, Math.floor(px / per));
        for (let i = 0; i < px && o < sample.length; i += step) {
          sample.set(f.data.subarray(i * 4, i * 4 + 4), o);
          o += 4;
        }
      }
      shared = quantize(sample.subarray(0, o), m.colors);
    }
    frames.forEach((f, i) => {
      const palette = shared ?? quantize(f.data, m.colors);
      const index = applyPalette(f.data, palette);
      gif.writeFrame(index, f.width, f.height, { palette, delay: f.delay, repeat: i === 0 ? (m.loop ? 0 : -1) : undefined });
      (self as unknown as Worker).postMessage({ type: 'progress', value: (i + 1) / frames.length });
    });
    gif.finish();
    const bytes = gif.bytes().slice().buffer;
    (self as unknown as Worker).postMessage({ type: 'done', bytes }, [bytes]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
  frames.length = 0;
};
