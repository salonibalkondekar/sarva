// Sends sound to the processing worker and waits for the answer.
import type * as dsp from './dsp.ts';
import { channelsOf, makeBuffer } from './audio.ts';

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>();

function get(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./dsp.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.error) w.fail(new Error(e.data.error));
      else w.ok(e.data.result);
    };
  }
  return worker;
}

type Ops = {
  gain: [db: number, avoidClipping: boolean];
  fade: [inSec: number, outSec: number, curve: dsp.Curve];
  reverse: [];
  speed: [factor: number];
  stretch: [tempo: number];
  pitch: [semitones: number];
  normalize: [mode: dsp.NormalizeMode, target: number];
  silence: [thresholdDb: number, minSec: number];
  cut: [regions: [number, number][], keep: number];
  channels: [mode: dsp.ChannelMode];
  analyze: [];
  spectrogram: [size: number, columns: number];
};
type Results = {
  normalize: { chans: dsp.Chans; gainDb: number; limited: boolean };
  silence: [number, number][];
  analyze: dsp.Analysis;
  spectrogram: { data: Float32Array; bins: number; columns: number };
};

/** Runs one processing step in the worker. The input is copied, never changed. */
export function runDsp<K extends keyof Ops>(op: K, buf: AudioBuffer, ...args: Ops[K]): Promise<K extends keyof Results ? Results[K] : dsp.Chans> {
  const chans = channelsOf(buf).map((c) => c.slice());
  const id = (seq += 1);
  return new Promise((ok, fail) => {
    waiting.set(id, { ok: ok as (v: unknown) => void, fail });
    get().postMessage({ id, op, chans, sr: buf.sampleRate, args }, chans.map((c) => c.buffer));
  });
}

/** Same, giving back an AudioBuffer. */
export async function processBuffer<K extends Exclude<keyof Ops, keyof Results>>(op: K, buf: AudioBuffer, ...args: Ops[K]): Promise<AudioBuffer> {
  const out = (await runDsp(op, buf, ...args)) as dsp.Chans;
  return makeBuffer(out, buf.sampleRate);
}
