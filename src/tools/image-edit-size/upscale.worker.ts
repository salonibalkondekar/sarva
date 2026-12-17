/// <reference lib="webworker" />
// Doubles a picture with Swin2SR (lightweight ×2) using ONNX Runtime, in overlapping tiles.
import * as ort from 'onnxruntime-web/all';

export type UpRequest = { id: number; rgba: Uint8ClampedArray; width: number; height: number; modelUrl: string; wasmBase: string };
export type UpReply =
  | { id: number; type: 'status'; text: string; done?: number }
  | { id: number; type: 'done'; rgb: Uint8Array; width: number; height: number; backend: string }
  | { id: number; type: 'error'; message: string };

const TILE = 128; // model input size per tile
const PAD = 8; // overlap on each side, thrown away to hide seams
const CORE = TILE - PAD * 2;

let session: Promise<{ s: ort.InferenceSession; backend: string }> | null = null;
const post = (m: UpReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

async function create(model: Uint8Array, ep: 'webgpu' | 'wasm') {
  const s = await ort.InferenceSession.create(model, { executionProviders: [ep], logSeverityLevel: 3 });
  // Run once so a backend that cannot handle the model fails now, not mid-picture.
  const probe = new ort.Tensor('float32', new Float32Array(3 * TILE * TILE), [1, 3, TILE, TILE]);
  await s.run({ [s.inputNames[0]]: probe });
  return s;
}

async function load(req: UpRequest) {
  // Load ORT's glue script ourselves (a blob URL works the same in dev and in the built site).
  const glue = await fetch(`${req.wasmBase}ort-wasm-simd-threaded.jsep.mjs`);
  if (!glue.ok) throw new Error('The AI runtime could not be loaded.');
  const mjs = URL.createObjectURL(new Blob([await glue.text()], { type: 'text/javascript' }));
  ort.env.wasm.wasmPaths = { mjs, wasm: `${req.wasmBase}ort-wasm-simd-threaded.jsep.wasm` };
  ort.env.logLevel = 'error';
  ort.env.wasm.numThreads = (self as { crossOriginIsolated?: boolean }).crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  post({ id: req.id, type: 'status', text: 'Loading the AI model (8 MB, only the first time)…' });
  const res = await fetch(req.modelUrl);
  if (!res.ok) throw new Error('The AI model could not be loaded.');
  const model = new Uint8Array(await res.arrayBuffer());
  const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (gpu && (await gpu.requestAdapter().catch(() => null))) {
    try {
      return { s: await create(model, 'webgpu'), backend: 'webgpu' };
    } catch {
      /* fall back to WebAssembly */
    }
  }
  return { s: await create(model, 'wasm'), backend: 'wasm' };
}

self.onmessage = async (e: MessageEvent<UpRequest>) => {
  const req = e.data;
  try {
    if (!session) {
      session = load(req);
      session.catch(() => (session = null));
    }
    const { s, backend } = await session;
    const { rgba, width: W, height: H } = req;
    const OW = W * 2;
    const OH = H * 2;
    const rgb = new Uint8Array(OW * OH * 3);
    const input = new Float32Array(3 * TILE * TILE);
    const plane = TILE * TILE;
    const cols = Math.ceil(W / CORE);
    const rows = Math.ceil(H / CORE);
    let n = 0;
    for (let ty = 0; ty < rows; ty += 1) {
      for (let tx = 0; tx < cols; tx += 1) {
        const cx = tx * CORE;
        const cy = ty * CORE;
        const cw = Math.min(CORE, W - cx);
        const ch = Math.min(CORE, H - cy);
        // Fill the tile, repeating edge pixels past the picture's border.
        for (let j = 0; j < TILE; j += 1) {
          const sy = Math.min(H - 1, Math.max(0, cy - PAD + j));
          for (let i = 0; i < TILE; i += 1) {
            const sx = Math.min(W - 1, Math.max(0, cx - PAD + i));
            const si = (sy * W + sx) * 4;
            const p = j * TILE + i;
            input[p] = rgba[si] / 255;
            input[plane + p] = rgba[si + 1] / 255;
            input[plane * 2 + p] = rgba[si + 2] / 255;
          }
        }
        const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, TILE, TILE]) });
        const t = out[s.outputNames[0]];
        const od = t.data as Float32Array;
        const ow = t.dims[3];
        const op = t.dims[2] * ow;
        for (let j = 0; j < ch * 2; j += 1) {
          for (let i = 0; i < cw * 2; i += 1) {
            const q = (PAD * 2 + j) * ow + PAD * 2 + i;
            const d = ((cy * 2 + j) * OW + cx * 2 + i) * 3;
            rgb[d] = Math.max(0, Math.min(255, Math.round(od[q] * 255)));
            rgb[d + 1] = Math.max(0, Math.min(255, Math.round(od[op + q] * 255)));
            rgb[d + 2] = Math.max(0, Math.min(255, Math.round(od[op * 2 + q] * 255)));
          }
        }
        n += 1;
        post({ id: req.id, type: 'status', text: `Upscaling… ${Math.round((n / (rows * cols)) * 100)}%`, done: n / (rows * cols) });
      }
    }
    post({ id: req.id, type: 'done', rgb, width: OW, height: OH, backend }, [rgb.buffer]);
  } catch (err) {
    post({ id: req.id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
