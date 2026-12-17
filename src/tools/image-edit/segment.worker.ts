/// <reference lib="webworker" />
// Runs the background-removal model (U²-Net small) with ONNX Runtime.
import * as ort from 'onnxruntime-web/all';

export type SegRequest = { id: number; input: Float32Array; size: number; modelUrl: string; wasmBase: string };
export type SegReply =
  | { id: number; type: 'status'; text: string }
  | { id: number; type: 'done'; mask: Float32Array; backend: string }
  | { id: number; type: 'error'; message: string };

let session: Promise<{ s: ort.InferenceSession; backend: string }> | null = null;
const post = (m: SegReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

async function load(req: SegRequest) {
  // Only the .wasm comes from our server; the bundled loader script is used as is.
  ort.env.wasm.wasmPaths = { wasm: `${req.wasmBase}ort-wasm-simd-threaded.jsep.wasm` };
  ort.env.wasm.numThreads = (self as { crossOriginIsolated?: boolean }).crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  post({ id: req.id, type: 'status', text: 'Loading the AI model (4.6 MB, only the first time)…' });
  const res = await fetch(req.modelUrl);
  if (!res.ok) throw new Error('The AI model could not be loaded.');
  const model = new Uint8Array(await res.arrayBuffer());
  const hasGpu = 'gpu' in navigator && !!(await (navigator as unknown as { gpu: { requestAdapter: () => Promise<unknown> } }).gpu.requestAdapter().catch(() => null));
  if (hasGpu) {
    try {
      return { s: await ort.InferenceSession.create(model, { executionProviders: ['webgpu'] }), backend: 'webgpu' };
    } catch {
      /* fall back to WebAssembly */
    }
  }
  return { s: await ort.InferenceSession.create(model, { executionProviders: ['wasm'] }), backend: 'wasm' };
}

self.onmessage = async (e: MessageEvent<SegRequest>) => {
  const req = e.data;
  try {
    if (!session) {
      session = load(req);
      session.catch(() => (session = null));
    }
    let { s, backend } = await session;
    post({ id: req.id, type: 'status', text: 'Finding the subject…' });
    const run = (sess: ort.InferenceSession) => sess.run({ [sess.inputNames[0]]: new ort.Tensor('float32', req.input, [1, 3, req.size, req.size]) });
    let out;
    try {
      out = await run(s);
    } catch (err) {
      if (backend !== 'webgpu') throw err;
      // Some graphics cards can't run every layer; WebAssembly always can.
      const model = new Uint8Array(await (await fetch(req.modelUrl)).arrayBuffer());
      session = Promise.resolve({ s: await ort.InferenceSession.create(model, { executionProviders: ['wasm'] }), backend: 'wasm' });
      ({ s, backend } = await session);
      out = await run(s);
    }
    const raw = out[s.outputNames[0]].data as Float32Array;
    let mn = Infinity;
    let mx = -Infinity;
    for (const v of raw) {
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    const mask = new Float32Array(raw.length);
    const span = mx - mn || 1;
    for (let i = 0; i < raw.length; i += 1) mask[i] = (raw[i] - mn) / span;
    post({ id: req.id, type: 'done', mask, backend }, [mask.buffer]);
  } catch (err) {
    post({ id: req.id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
