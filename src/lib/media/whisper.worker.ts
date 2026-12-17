/// <reference lib="webworker" />
// Speech to text with Whisper (base, 8-bit) through Transformers.js. The model and the
// runtime are served by Sarva itself; nothing is fetched from anywhere else, and the sound
// never leaves this worker.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

export type WhisperRequest = { type: 'run'; audio: Float32Array; language: string | null; task: 'transcribe' | 'translate'; base: string };
export type Segment = { start: number; end: number; text: string };
export type WhisperReply =
  | { type: 'status'; text: string; load?: number }
  | { type: 'language'; code: string }
  | { type: 'segment'; seg: Segment }
  | { type: 'progress'; done: number }
  | { type: 'done'; device: string }
  | { type: 'error'; message: string };

const SR = 16000;
const post = (m: WhisperReply) => (self as unknown as Worker).postMessage(m);
let asr: Promise<{ p: AutomaticSpeechRecognitionPipeline; device: string }> | null = null;

function load(base: string) {
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = `${base}models/`;
  const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } };
  if (onnx.wasm) {
    onnx.wasm.wasmPaths = { wasm: `${base}vendor/ort-speech/ort-wasm-simd-threaded.asyncify.wasm` };
    onnx.wasm.numThreads = (self as { crossOriginIsolated?: boolean }).crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  }
  const files = new Map<string, [number, number]>();
  const progress_callback = (e: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (e.status === 'progress' && e.file && e.total) {
      files.set(e.file, [e.loaded ?? 0, e.total]);
      let a = 0;
      let b = 0;
      for (const [l, t] of files.values()) {
        a += l;
        b += t;
      }
      post({ type: 'status', text: 'Loading the speech model (78 MB, only the first time)…', load: b ? a / b : 0 });
    }
  };
  return (async () => {
    post({ type: 'status', text: 'Loading the speech model (78 MB, only the first time)…', load: 0 });
    // Only the 8-bit model is served, and it runs on WebAssembly (WebGPU would need the much larger full-size model).
    const p = (await pipeline('automatic-speech-recognition', 'whisper-base', {
      device: 'wasm',
      dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
      progress_callback,
    })) as AutomaticSpeechRecognitionPipeline;
    return { p, device: 'wasm' };
  })();
}

/** Picks the language Whisper thinks it hears in the first 30 seconds. */
async function detect(p: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<string> {
  const proc = p.processor as unknown as (a: Float32Array) => Promise<{ input_features: unknown }>;
  const { input_features } = await proc(audio.subarray(0, SR * 30));
  const model = p.model as unknown as {
    generation_config: { decoder_start_token_id: number; lang_to_id: Record<string, number> };
    generate: (o: object) => Promise<{ tolist: () => bigint[][] } | bigint[][]>;
  };
  const cfg = model.generation_config;
  const out = await model.generate({ inputs: input_features, decoder_input_ids: [[cfg.decoder_start_token_id]], max_new_tokens: 1, return_timestamps: false });
  const rows = Array.isArray(out) ? out : out.tolist();
  const id = Number(rows[0][rows[0].length - 1]);
  const hit = Object.entries(cfg.lang_to_id).find(([, v]) => v === id)?.[0];
  const m = hit?.match(/^<\|(.+)\|>$/);
  return m ? m[1] : 'en';
}

/** Where to cut the next window: the quietest moment between 20 and 29.5 s, so words aren't split. */
function cutPoint(a: Float32Array, from: number): number {
  if (a.length - from <= SR * 30) return a.length;
  const frame = SR / 10;
  let best = from + SR * 29.5;
  let low = Infinity;
  for (let s = from + SR * 20; s + frame < from + SR * 29.5; s += frame / 2) {
    let e = 0;
    for (let i = s; i < s + frame; i += 4) e += a[i] * a[i];
    if (e < low) {
      low = e;
      best = s + frame / 2;
    }
  }
  return Math.round(best);
}

/**
 * Whisper often stretches a line over the silence before or after it. Trim each line to where
 * the sound actually starts and stops (20 ms frames, 150 ms of breathing room kept).
 */
function tighten(a: Float32Array, start: number, end: number): [number, number] {
  const frame = SR / 50;
  const s0 = Math.max(0, Math.floor(start * SR));
  const s1 = Math.min(a.length, Math.ceil(end * SR));
  const level = (i: number) => {
    let e = 0;
    for (let k = i; k < Math.min(i + frame, a.length); k++) e += a[k] * a[k];
    return Math.sqrt(e / frame);
  };
  let loud = 0;
  for (let i = s0; i < s1; i += frame) loud = Math.max(loud, level(i));
  const thr = Math.max(0.003, loud * 0.05);
  let a0 = s0;
  while (a0 < s1 && level(a0) < thr) a0 += frame;
  let a1 = s1;
  while (a1 > a0 && level(a1 - frame) < thr) a1 -= frame;
  if (a1 - a0 < SR * 0.2) return [start, end];
  return [Math.max(start, a0 / SR - 0.15), Math.min(end, a1 / SR + 0.15)];
}

const rms = (a: Float32Array) => {
  let e = 0;
  for (let i = 0; i < a.length; i += 8) e += a[i] * a[i];
  return Math.sqrt(e / Math.max(1, a.length / 8));
};

self.onmessage = async (ev: MessageEvent<WhisperRequest>) => {
  const req = ev.data;
  try {
    asr ??= load(req.base);
    let got: Awaited<typeof asr>;
    try {
      got = await asr;
    } catch (e) {
      asr = null;
      throw e;
    }
    const { p, device } = got;
    let language = req.language;
    if (!language) {
      post({ type: 'status', text: 'Working out the language…' });
      language = await detect(p, req.audio);
    }
    post({ type: 'language', code: language });
    post({ type: 'status', text: 'Listening…' });
    const a = req.audio;
    let last = '';
    for (let from = 0; from < a.length; ) {
      const to = cutPoint(a, from);
      const win = a.subarray(from, to);
      if (win.length > SR * 0.3 && rms(win) > 0.002) {
        const out = (await p(win, { language, task: req.task, return_timestamps: true })) as { text: string; chunks?: { text: string; timestamp: [number, number | null] }[] };
        const chunks = out.chunks?.length ? out.chunks : [{ text: out.text, timestamp: [0, win.length / SR] as [number, number] }];
        for (const c of chunks) {
          const text = c.text.trim();
          // Skip empty lines and the same line repeated (Whisper sometimes loops on music or silence).
          if (!text || text === last) continue;
          last = text;
          const start = from / SR + (c.timestamp[0] ?? 0);
          const end = from / SR + Math.min(c.timestamp[1] ?? win.length / SR, win.length / SR);
          const [t0, t1] = tighten(a, start, Math.max(end, start + 0.3));
          post({ type: 'segment', seg: { start: t0, end: t1, text } });
        }
      }
      from = to;
      post({ type: 'progress', done: from / SR });
    }
    post({ type: 'done', device });
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
