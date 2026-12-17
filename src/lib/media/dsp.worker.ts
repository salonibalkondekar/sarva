// Runs sound processing off the page so it never freezes.
import * as dsp from './dsp.ts';

type Msg = { id: number; op: keyof typeof ops; chans: Float32Array[]; sr: number; args: unknown[] };

const ops = {
  gain: (c: dsp.Chans, sr: number, db: number, avoid: boolean) => dsp.gain(c, sr, db, avoid),
  fade: (c: dsp.Chans, sr: number, a: number, b: number, curve: dsp.Curve) => dsp.fade(c, sr, a, b, curve),
  reverse: (c: dsp.Chans) => dsp.reverse(c),
  speed: (c: dsp.Chans, _sr: number, f: number) => dsp.resampleBy(c, f),
  stretch: (c: dsp.Chans, sr: number, t: number) => dsp.stretch(c, sr, t),
  pitch: (c: dsp.Chans, sr: number, s: number) => dsp.pitchShift(c, sr, s),
  normalize: (c: dsp.Chans, sr: number, mode: dsp.NormalizeMode, target: number) => dsp.normalize(c, sr, mode, target),
  silence: (c: dsp.Chans, sr: number, thr: number, min: number) => dsp.findSilence(c, sr, thr, min),
  cut: (c: dsp.Chans, sr: number, regions: [number, number][], keep: number) => dsp.cutRegions(c, sr, regions, keep),
  channels: (c: dsp.Chans, _sr: number, mode: dsp.ChannelMode) => dsp.channels(c, mode),
  analyze: (c: dsp.Chans, sr: number) => dsp.analyze(c, sr),
  spectrogram: (c: dsp.Chans, _sr: number, size: number, cols: number) => dsp.spectrogram(c, size, cols),
};

self.onmessage = (e: MessageEvent<Msg>) => {
  const { id, op, chans, sr, args } = e.data;
  try {
    const result = (ops[op] as (...a: unknown[]) => unknown)(chans, sr, ...args);
    const transfer: Transferable[] = [];
    const collect = (v: unknown) => {
      if (v instanceof Float32Array) transfer.push(v.buffer);
      else if (Array.isArray(v)) v.forEach(collect);
      else if (v && typeof v === 'object') Object.values(v).forEach(collect);
    };
    collect(result);
    (self as unknown as Worker).postMessage({ id, result }, transfer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
