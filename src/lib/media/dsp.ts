// Sound processing on plain sample arrays (one Float32Array per channel).
// No browser APIs here, so all of it runs inside a worker.

export type Chans = Float32Array[];

const len = (c: Chans) => c[0]?.length ?? 0;
const dbToGain = (db: number) => 10 ** (db / 20);

export function peak(c: Chans): number {
  let p = 0;
  for (const ch of c) for (let i = 0; i < ch.length; i += 1) {
    const v = Math.abs(ch[i]);
    if (v > p) p = v;
  }
  return p;
}

/**
 * Keeps every sample under the ceiling without clipping: looks 5 ms ahead,
 * turns down smoothly before a peak and comes back up over 80 ms.
 */
export function limit(c: Chans, sr: number, ceiling = dbToGain(-1)): Chans {
  const n = len(c);
  const g = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    let p = 0;
    for (const ch of c) {
      const v = Math.abs(ch[i]);
      if (v > p) p = v;
    }
    g[i] = p > ceiling ? ceiling / p : 1;
  }
  const ahead = Math.max(1, Math.round(sr * 0.005));
  for (let i = n - 2; i >= 0; i -= 1) g[i] = Math.min(g[i], g[i + 1] + 1 / ahead);
  const rel = 1 / Math.max(1, sr * 0.08);
  for (let i = 1; i < n; i += 1) g[i] = Math.min(g[i], g[i - 1] + rel);
  return c.map((ch) => ch.map((v, i) => v * g[i]));
}

export function gain(c: Chans, sr: number, db: number, avoidClipping: boolean): Chans {
  const k = dbToGain(db);
  const out = c.map((ch) => ch.map((v) => v * k));
  return avoidClipping && peak(out) > 0.999 ? limit(out, sr, dbToGain(-0.3)) : out;
}

export type Curve = 'linear' | 'smooth' | 'fast' | 'slow';

/** 0..1 → 0..1 fade shapes. "smooth" is equal-power, good for music. */
function shape(x: number, curve: Curve): number {
  if (curve === 'linear') return x;
  if (curve === 'smooth') return Math.sin((x * Math.PI) / 2);
  if (curve === 'fast') return 1 - (1 - x) ** 3;
  return x ** 3;
}

export function fade(c: Chans, sr: number, inSec: number, outSec: number, curve: Curve = 'smooth'): Chans {
  const n = len(c);
  const fi = Math.min(n, Math.round(inSec * sr));
  const fo = Math.min(n, Math.round(outSec * sr));
  return c.map((src) => {
    const ch = src.slice();
    for (let i = 0; i < fi; i += 1) ch[i] *= shape(i / fi, curve);
    for (let i = 0; i < fo; i += 1) ch[n - 1 - i] *= shape(i / fo, curve);
    return ch;
  });
}

export const reverse = (c: Chans): Chans => c.map((ch) => ch.slice().reverse());

/**
 * Plays the sound faster or slower (pitch moves with it), by resampling with
 * a windowed-sinc filter. factor 2 = twice as fast, half as long.
 */
export function resampleBy(c: Chans, factor: number): Chans {
  const n = len(c);
  const outLen = Math.max(1, Math.floor(n / factor));
  const cutoff = Math.min(1, 1 / factor);
  const half = Math.ceil(12 / cutoff);
  // Lookup table for the windowed sinc.
  const RES = 64;
  const table = new Float32Array(half * RES + 1);
  for (let i = 0; i <= half * RES; i += 1) {
    const x = i / RES;
    const s = x === 0 ? 1 : Math.sin(Math.PI * x * cutoff) / (Math.PI * x * cutoff);
    const w = 0.42 + 0.5 * Math.cos((Math.PI * x) / half) + 0.08 * Math.cos((2 * Math.PI * x) / half);
    table[i] = s * w * cutoff;
  }
  return c.map((ch) => {
    const out = new Float32Array(outLen);
    for (let j = 0; j < outLen; j += 1) {
      const t = j * factor;
      const i0 = Math.floor(t);
      let acc = 0;
      const lo = Math.max(0, i0 - half + 1);
      const hi = Math.min(n - 1, i0 + half);
      for (let i = lo; i <= hi; i += 1) {
        const d = Math.abs(t - i) * RES;
        const k = d | 0;
        if (k >= table.length - 1) continue;
        const f = d - k;
        acc += ch[i] * (table[k] + (table[k + 1] - table[k]) * f);
      }
      out[j] = acc;
    }
    return out;
  });
}

/**
 * Changes speed without changing pitch (WSOLA: overlapping slices of the
 * sound, each moved a little to line up with the last so it stays smooth).
 * tempo 1.5 = 50% faster.
 */
export function stretch(c: Chans, sr: number, tempo: number): Chans {
  const n = len(c);
  if (Math.abs(tempo - 1) < 1e-4) return c.map((ch) => ch.slice());
  const N = Math.round(sr * 0.05) & ~1; // 50 ms slices
  const Hs = N / 2;
  const Ha = Hs * tempo;
  const S = Math.round(sr * 0.012); // look ±12 ms for the best fit
  const outLen = Math.max(1, Math.round(n / tempo));
  const win = new Float32Array(N);
  for (let i = 0; i < N; i += 1) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const mono = new Float32Array(n);
  for (const ch of c) for (let i = 0; i < n; i += 1) mono[i] += ch[i] / c.length;
  const out = c.map(() => new Float32Array(outLen + N));
  const norm = new Float32Array(outLen + N);
  let prev = 0; // where the last slice was taken from
  const frames = Math.ceil(outLen / Hs) + 1;
  const corr = (a: number, b: number, step: number) => {
    let s = 0;
    let ea = 0;
    let eb = 0;
    for (let i = 0; i < Hs; i += step) {
      const x = a + i < n && a + i >= 0 ? mono[a + i] : 0;
      const y = b + i < n && b + i >= 0 ? mono[b + i] : 0;
      s += x * y;
      ea += x * x;
      eb += y * y;
    }
    return s / Math.sqrt(ea * eb + 1e-12);
  };
  for (let k = 0; k < frames; k += 1) {
    const nominal = Math.round(k * Ha);
    let pos = nominal;
    if (k > 0) {
      const natural = prev + Hs; // what would follow the last slice naturally
      let best = -Infinity;
      let bestD = 0;
      for (let d = -S; d <= S; d += 8) {
        const v = corr(natural, nominal + d, 4);
        if (v > best) {
          best = v;
          bestD = d;
        }
      }
      for (let d = bestD - 7; d <= bestD + 7; d += 1) {
        const v = corr(natural, nominal + d, 1);
        if (v > best) {
          best = v;
          bestD = d;
        }
      }
      pos = Math.max(0, nominal + bestD);
    }
    prev = pos;
    const o = k * Hs;
    if (o >= outLen + N) break;
    for (let ci = 0; ci < c.length; ci += 1) {
      const src = c[ci];
      const dst = out[ci];
      for (let i = 0; i < N && o + i < dst.length; i += 1) {
        const p = pos + i;
        dst[o + i] += (p < n ? src[p] : 0) * win[i];
      }
    }
    for (let i = 0; i < N && o + i < norm.length; i += 1) norm[o + i] += win[i];
  }
  return out.map((ch) => {
    const r = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) r[i] = norm[i] > 1e-3 ? ch[i] / norm[i] : ch[i];
    return r;
  });
}

/** Moves pitch by semitones and keeps the length. */
export function pitchShift(c: Chans, sr: number, semitones: number): Chans {
  if (!semitones) return c.map((ch) => ch.slice());
  const r = 2 ** (semitones / 12);
  const n = len(c);
  const out = resampleBy(stretch(c, sr, 1 / r), r);
  return out.map((ch) => {
    if (ch.length === n) return ch;
    const f = new Float32Array(n);
    f.set(ch.subarray(0, n));
    return f;
  });
}

// ---- Loudness (ITU-R BS.1770 / EBU R128)

function biquad(x: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** The K-weighting filter (a high shelf, then a high pass), designed for any sample rate. */
function kWeight(x: Float32Array, sr: number): Float32Array {
  // Shelf
  let f0 = 1681.974450955533;
  const G = 3.999843853973347;
  let Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / sr);
  const Vh = 10 ** (G / 20);
  const Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const s = biquad(x, (Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
  // High pass
  f0 = 38.13547087602444;
  Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / sr);
  a0 = 1 + K / Q + K * K;
  return biquad(s, 1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
}

/** Integrated loudness in LUFS, and loudness range in LU. */
export function loudness(c: Chans, sr: number): { integrated: number; range: number; shortTermMax: number } {
  const n = len(c);
  const weights = c.length >= 5 ? [1, 1, 1, 1.41, 1.41] : [1, 1, 1, 1, 1];
  const kw = c.slice(0, 5).map((ch) => kWeight(ch, sr));
  const block = (start: number, size: number) => {
    let sum = 0;
    kw.forEach((ch, ci) => {
      let s = 0;
      for (let i = start; i < start + size && i < n; i += 1) s += ch[i] * ch[i];
      sum += weights[ci] * (s / size);
    });
    return sum;
  };
  const lufs = (z: number) => -0.691 + 10 * Math.log10(z || 1e-20);
  const size = Math.round(sr * 0.4);
  const hop = Math.round(sr * 0.1);
  const zs: number[] = [];
  for (let st = 0; st + size <= n; st += hop) zs.push(block(st, size));
  if (!zs.length && n) zs.push(block(0, n));
  const abs = zs.filter((z) => lufs(z) > -70);
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const rel = lufs(mean(abs)) - 10;
  const gated = abs.filter((z) => lufs(z) > rel);
  const integrated = gated.length ? lufs(mean(gated)) : -Infinity;
  // Loudness range: 3 s windows, 10th to 95th percentile.
  const s3 = Math.round(sr * 3);
  const st: number[] = [];
  for (let p = 0; p + s3 <= n; p += Math.round(sr)) st.push(lufs(block(p, s3)));
  const stAbs = st.filter((v) => v > -70);
  const stRel = stAbs.filter((v) => v > (stAbs.length ? lufs(mean(stAbs.map((l) => 10 ** ((l + 0.691) / 10)))) - 20 : -70)).sort((a, b) => a - b);
  const pct = (q: number) => stRel[Math.min(stRel.length - 1, Math.max(0, Math.round(q * (stRel.length - 1))))];
  const range = stRel.length > 1 ? pct(0.95) - pct(0.1) : 0;
  return { integrated, range, shortTermMax: st.length ? Math.max(...st) : integrated };
}

/** Peak estimated between samples (4× oversampling), as dBTP. */
export function truePeak(c: Chans): number {
  const taps = 12;
  const phases = [0.25, 0.5, 0.75].map((f) => {
    const k: number[] = [];
    for (let i = -taps + 1; i <= taps; i += 1) {
      const x = i - f;
      const w = 0.5 + 0.5 * Math.cos((Math.PI * x) / taps);
      k.push(((x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w));
    }
    return k;
  });
  let p = peak(c);
  for (const ch of c) {
    const n = ch.length;
    for (let i = 0; i < n - 1; i += 1) {
      // Only look closely near loud samples.
      if (Math.abs(ch[i]) < p * 0.7 && Math.abs(ch[i + 1]) < p * 0.7) continue;
      for (const k of phases) {
        let acc = 0;
        for (let j = 0; j < k.length; j += 1) {
          const idx = i - taps + 1 + j;
          if (idx >= 0 && idx < n) acc += ch[idx] * k[j];
        }
        if (Math.abs(acc) > p) p = Math.abs(acc);
      }
    }
  }
  return p;
}

export interface Analysis {
  peak: number;
  truePeak: number;
  rms: number;
  lufs: number;
  range: number;
  dc: number;
  clipped: number;
  /** -1..1: 1 means both channels are the same (really mono). */
  correlation: number | null;
  leadingSilence: number;
  trailingSilence: number;
}

export function analyze(c: Chans, sr: number): Analysis {
  const n = len(c);
  let sq = 0;
  let dc = 0;
  let clipped = 0;
  for (const ch of c) for (let i = 0; i < n; i += 1) {
    sq += ch[i] * ch[i];
    dc += ch[i];
    if (Math.abs(ch[i]) >= 0.999) clipped += 1;
  }
  let correlation: number | null = null;
  if (c.length >= 2) {
    let lr = 0;
    let ll = 0;
    let rr = 0;
    for (let i = 0; i < n; i += 1) {
      lr += c[0][i] * c[1][i];
      ll += c[0][i] ** 2;
      rr += c[1][i] ** 2;
    }
    correlation = ll && rr ? lr / Math.sqrt(ll * rr) : 1;
  }
  const quiet = dbToGain(-60);
  const loudAt = (i: number) => c.some((ch) => Math.abs(ch[i]) > quiet);
  let a = 0;
  while (a < n && !loudAt(a)) a += 1;
  let b = n - 1;
  while (b > a && !loudAt(b)) b -= 1;
  const l = loudness(c, sr);
  return {
    peak: peak(c),
    truePeak: truePeak(c),
    rms: Math.sqrt(sq / (n * c.length || 1)),
    lufs: l.integrated,
    range: l.range,
    dc: dc / (n * c.length || 1),
    clipped,
    correlation,
    leadingSilence: a / sr,
    trailingSilence: (n - 1 - b) / sr,
  };
}

export type NormalizeMode = 'peak' | 'loudness';

/** Turns the whole sound up or down to a target; loudness targets keep peaks under -1 dBTP. */
export function normalize(c: Chans, sr: number, mode: NormalizeMode, target: number): { chans: Chans; gainDb: number; limited: boolean } {
  let gainDb: number;
  if (mode === 'peak') {
    const p = peak(c);
    gainDb = p > 0 ? target - 20 * Math.log10(p) : 0;
  } else {
    const l = loudness(c, sr).integrated;
    gainDb = Number.isFinite(l) ? target - l : 0;
  }
  const k = dbToGain(gainDb);
  let chans: Chans = c.map((ch) => ch.map((v) => v * k));
  let limited = false;
  if (mode === 'loudness' && peak(chans) > dbToGain(-1)) {
    chans = limit(chans, sr, dbToGain(-1.2));
    limited = true;
  }
  return { chans, gainDb, limited };
}

// ---- Silence

/** Quiet stretches longer than minSec, as [start, end] in seconds. */
export function findSilence(c: Chans, sr: number, thresholdDb: number, minSec: number): [number, number][] {
  const n = len(c);
  const win = Math.max(1, Math.round(sr * 0.01));
  const thr = dbToGain(thresholdDb);
  const out: [number, number][] = [];
  let start = -1;
  for (let w = 0; w * win < n; w += 1) {
    let s = 0;
    let cnt = 0;
    for (const ch of c) for (let i = w * win; i < Math.min(n, (w + 1) * win); i += 1) {
      s += ch[i] * ch[i];
      cnt += 1;
    }
    const quiet = Math.sqrt(s / (cnt || 1)) < thr;
    if (quiet && start < 0) start = w * win;
    if ((!quiet || (w + 1) * win >= n) && start >= 0) {
      const end = quiet ? n : w * win;
      if ((end - start) / sr >= minSec) out.push([start / sr, end / sr]);
      start = -1;
    }
  }
  return out;
}

/**
 * Cuts the given quiet stretches out, leaving `keep` seconds of each so speech
 * still breathes, and blends each join over 10 ms so there are no clicks.
 */
export function cutRegions(c: Chans, sr: number, regions: [number, number][], keep: number): Chans {
  const n = len(c);
  const cuts = regions
    .map(([a, b]) => {
      const atStart = a <= 0.001;
      const atEnd = b >= n / sr - 0.001;
      const pad = atStart || atEnd ? keep / 2 : keep / 2;
      return [Math.round((atStart ? a : a + pad) * sr), Math.round((atEnd ? b : b - pad) * sr)] as [number, number];
    })
    .filter(([a, b]) => b - a > 0);
  const keepParts: [number, number][] = [];
  let cur = 0;
  for (const [a, b] of cuts) {
    if (a > cur) keepParts.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (cur < n) keepParts.push([cur, n]);
  const xf = Math.round(sr * 0.01);
  return c.map((ch) => {
    const total = keepParts.reduce((s, [a, b]) => s + (b - a), 0) - xf * Math.max(0, keepParts.length - 1);
    const out = new Float32Array(Math.max(1, total));
    let o = 0;
    keepParts.forEach(([a, b], idx) => {
      const seg = ch.subarray(a, b);
      if (idx === 0 || o < xf) {
        out.set(seg.subarray(0, out.length - o), o);
        o += seg.length;
        return;
      }
      const start = o - xf;
      for (let i = 0; i < seg.length && start + i < out.length; i += 1) {
        if (i < xf) {
          const t = i / xf;
          out[start + i] = out[start + i] * (1 - t) + seg[i] * t;
        } else out[start + i] = seg[i];
      }
      o = start + seg.length;
    });
    return out;
  });
}

// ---- Channels

export type ChannelMode = 'mono' | 'stereo' | 'left' | 'right' | 'swap';

export function channels(c: Chans, mode: ChannelMode): Chans {
  const L = c[0];
  const R = c[1] ?? c[0];
  if (mode === 'mono') {
    const m = new Float32Array(L.length);
    for (const ch of c) for (let i = 0; i < m.length; i += 1) m[i] += ch[i] / c.length;
    return [m];
  }
  if (mode === 'stereo') return c.length >= 2 ? [L.slice(), R.slice()] : [L.slice(), L.slice()];
  if (mode === 'left') return [L.slice()];
  if (mode === 'right') return [R.slice()];
  return [R.slice(), L.slice()];
}

// ---- Frequency analysis

/** In-place radix-2 FFT. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const ang = (-2 * Math.PI) / size;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let s = 0; s < n; s += size) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < size / 2; k += 1) {
        const a = s + k;
        const b = a + size / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/**
 * Spectrogram: `columns` time slices of `size/2` frequency bins in dB
 * (column-major: column t, bin f at t * bins + f).
 */
export function spectrogram(c: Chans, size: number, columns: number): { data: Float32Array; bins: number; columns: number } {
  const n = len(c);
  const bins = size / 2;
  const mono = new Float32Array(n);
  for (const ch of c) for (let i = 0; i < n; i += 1) mono[i] += ch[i] / c.length;
  const cols = Math.max(1, Math.min(columns, Math.ceil(n / 64)));
  const data = new Float32Array(cols * bins);
  const win = new Float32Array(size);
  for (let i = 0; i < size; i += 1) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  const scale = 2 / size / 0.5;
  for (let t = 0; t < cols; t += 1) {
    const centre = Math.round(((t + 0.5) / cols) * n);
    const start = centre - size / 2;
    for (let i = 0; i < size; i += 1) {
      const p = start + i;
      re[i] = p >= 0 && p < n ? mono[p] * win[i] : 0;
      im[i] = 0;
    }
    fft(re, im);
    for (let f = 0; f < bins; f += 1) {
      const mag = Math.hypot(re[f], im[f]) * scale;
      data[t * bins + f] = 20 * Math.log10(mag + 1e-10);
    }
  }
  return { data, bins, columns: cols };
}

/** Min and max of each of `width` slices, for drawing waveforms. */
export function peaks(ch: Float32Array, width: number, from = 0, to = ch.length): Float32Array {
  const out = new Float32Array(width * 2);
  const span = (to - from) / width;
  for (let x = 0; x < width; x += 1) {
    const a = Math.floor(from + x * span);
    const b = Math.max(a + 1, Math.floor(from + (x + 1) * span));
    let lo = 0;
    let hi = 0;
    const step = Math.max(1, Math.floor((b - a) / 400));
    for (let i = a; i < b && i < ch.length; i += step) {
      const v = ch[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    out[x * 2] = lo;
    out[x * 2 + 1] = hi;
  }
  return out;
}
