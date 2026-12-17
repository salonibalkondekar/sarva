// The U²-Net background model, run in a worker. Shared by the tools that cut people out of photos.
import { ctx2d, makeCanvas } from '../../lib/image/canvas.ts';
import type { SegReply, SegRequest } from './segment.worker.ts';

const SIZE = 320;
const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');

let worker: Worker | null = null;
let reqId = 0;

export function segment(work: OffscreenCanvas, onStatus: (t: string) => void): Promise<{ mask: Float32Array; backend: string }> {
  // U²-Net expects a 320×320 picture, scaled by its brightest value and normalised like ImageNet.
  const c = makeCanvas(SIZE, SIZE);
  const g = ctx2d(c);
  g.drawImage(work, 0, 0, SIZE, SIZE);
  const d = g.getImageData(0, 0, SIZE, SIZE).data;
  let max = 1;
  for (let i = 0; i < d.length; i += 4) max = Math.max(max, d[i], d[i + 1], d[i + 2]);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let p = 0; p < SIZE * SIZE; p += 1) for (let k = 0; k < 3; k += 1) input[k * SIZE * SIZE + p] = (d[p * 4 + k] / max - mean[k]) / std[k];
  if (!worker) worker = new Worker(new URL('./segment.worker.ts', import.meta.url), { type: 'module' });
  const id = (reqId += 1);
  return new Promise((resolve, reject) => {
    const w = worker!;
    const onMsg = (e: MessageEvent<SegReply>) => {
      const m = e.data;
      if (m.id !== id) return;
      if (m.type === 'status') onStatus(m.text);
      else {
        w.removeEventListener('message', onMsg);
        if (m.type === 'done') resolve({ mask: m.mask, backend: m.backend });
        else reject(new Error(m.message));
      }
    };
    w.addEventListener('message', onMsg);
    w.onerror = (e) => {
      worker = null;
      reject(new Error(e.message || 'The AI model stopped unexpectedly.'));
    };
    const req: SegRequest = { id, input, size: SIZE, modelUrl: `${base}models/u2netp.onnx`, wasmBase: `${base}vendor/ort/` };
    w.postMessage(req, [input.buffer]);
  });
}

/** Upscales the 320×320 mask to the working size (smooth), as 0–1 values. */
export function upscaleMask(mask: Float32Array, w: number, h: number): Float32Array {
  const small = makeCanvas(SIZE, SIZE);
  const sg = ctx2d(small);
  const img = sg.createImageData(SIZE, SIZE);
  for (let p = 0; p < SIZE * SIZE; p += 1) {
    img.data[p * 4 + 3] = Math.round(mask[p] * 255);
  }
  sg.putImageData(img, 0, 0);
  const big = makeCanvas(w, h);
  const bg = ctx2d(big);
  bg.imageSmoothingQuality = 'high';
  bg.drawImage(small, 0, 0, w, h);
  const d = bg.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let p = 0; p < out.length; p += 1) out[p] = d[p * 4 + 3] / 255;
  return out;
}
