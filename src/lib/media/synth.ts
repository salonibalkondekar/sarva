// Sound recipes for the generator tools. Each one makes a "fill" function that writes the next
// samples into two channels and remembers where it was, so the same code plays live (in short
// chunks) and saves files of any length (in longer chunks), with no clicks between chunks.
// Settings are read through get() on every chunk, so live changes are heard straight away.

export type Fill = (out: [Float32Array, Float32Array], n: number) => void;
export const RATE = 48000;

export type Wave = 'sine' | 'square' | 'triangle' | 'saw';

/** Smooths the corners of square and saw waves so high notes don't sound harsh (PolyBLEP). */
function blep(t: number, dt: number): number {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

/** One sample of a wave at phase p (0–1) moving dt per sample. Roughly even loudness across shapes. */
export function waveAt(w: Wave, p: number, dt: number): number {
  switch (w) {
    case 'sine':
      return Math.sin(2 * Math.PI * p);
    case 'square':
      return 0.6 * ((p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt));
    case 'triangle':
      return 4 * Math.abs(p - 0.5) - 1;
    case 'saw':
      return 0.7 * (2 * p - 1 - blep(p, dt));
  }
}

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** "A4" or "A4 +12 cents" for a frequency. */
export function noteName(f: number): string {
  if (!(f >= 27 && f <= 4200)) return '';
  const n = 12 * Math.log2(f / 440) + 69;
  const r = Math.round(n);
  const cents = Math.round((n - r) * 100);
  return `${NOTES[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}${cents ? ` ${cents > 0 ? '+' : '−'}${Math.abs(cents)} cents` : ''}`;
}

// ---- Tone

export interface ToneS {
  freq: number;
  wave: Wave;
  ears: 'both' | 'left' | 'right';
}
export function tone(get: () => ToneS): Fill {
  let p = 0;
  return ([l, r], n) => {
    const s = get();
    const dt = s.freq / RATE;
    for (let i = 0; i < n; i++) {
      const v = waveAt(s.wave, p, dt);
      l[i] = s.ears === 'right' ? 0 : v;
      r[i] = s.ears === 'left' ? 0 : v;
      p = (p + dt) % 1;
    }
  };
}

// ---- Noise

export type NoiseColor = 'white' | 'pink' | 'brown' | 'blue' | 'violet';
export interface NoiseS {
  color: NoiseColor;
  wide: boolean;
}

/** One channel of coloured noise, scaled to about the same loudness for every colour. */
function noiseChannel() {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, brown = 0, lastPink = 0, lastWhite = 0;
  return (color: NoiseColor) => {
    const w = Math.random() * 2 - 1;
    // Paul Kellet's pink filter.
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
    brown = (brown + 0.02 * w) / 1.02;
    let v: number;
    if (color === 'white') v = w * 0.35;
    else if (color === 'pink') v = pink * 1.03;
    else if (color === 'brown') v = brown * 3.45;
    else if (color === 'blue') v = (pink - lastPink) * 1.63;
    else v = (w - lastWhite) * 0.25;
    lastPink = pink;
    lastWhite = w;
    return Math.max(-1, Math.min(1, v));
  };
}
export function noise(get: () => NoiseS): Fill {
  const a = noiseChannel();
  const b = noiseChannel();
  return ([l, r], n) => {
    const s = get();
    for (let i = 0; i < n; i++) {
      l[i] = a(s.color);
      r[i] = s.wide ? b(s.color) : l[i];
    }
  };
}

// ---- Sweep

export interface SweepS {
  from: number;
  to: number;
  secs: number;
  scale: 'log' | 'linear';
  wave: Wave;
  back: boolean;
}
export const sweepLength = (s: SweepS) => s.secs * (s.back ? 2 : 1);
/** Frequency at time t of a sweep. */
export function sweepFreq(s: SweepS, t: number): number {
  let x = Math.min(1, Math.max(0, t / s.secs));
  if (s.back && t > s.secs) x = Math.max(0, 2 - t / s.secs);
  return s.scale === 'log' ? s.from * (s.to / s.from) ** x : s.from + (s.to - s.from) * x;
}
export function sweep(get: () => SweepS): Fill {
  let p = 0;
  let k = 0;
  return ([l, r], n) => {
    const s = get();
    const total = sweepLength(s) * RATE;
    const edge = RATE * 0.005;
    for (let i = 0; i < n; i++, k++) {
      if (k >= total) {
        l[i] = r[i] = 0;
        continue;
      }
      const f = sweepFreq(s, k / RATE);
      const env = Math.min(1, k / edge, (total - k) / edge);
      l[i] = r[i] = waveAt(s.wave, p, f / RATE) * env;
      p = (p + f / RATE) % 1;
    }
  };
}

// ---- Binaural beats

export interface BinauralS {
  base: number;
  beat: number;
  bed: number; // soft pink noise underneath, 0–1
}
export function binaural(get: () => BinauralS): Fill {
  let pl = 0;
  let pr = 0;
  const bedL = noiseChannel();
  const bedR = noiseChannel();
  return ([l, r], n) => {
    const s = get();
    const dl = (s.base - s.beat / 2) / RATE;
    const dr = (s.base + s.beat / 2) / RATE;
    const bed = s.bed * 0.5;
    for (let i = 0; i < n; i++) {
      l[i] = Math.sin(2 * Math.PI * pl) * 0.8 + (bed ? bedL('pink') * bed : 0);
      r[i] = Math.sin(2 * Math.PI * pr) * 0.8 + (bed ? bedR('pink') * bed : 0);
      pl = (pl + dl) % 1;
      pr = (pr + dr) % 1;
    }
  };
}

// ---- Phone keypad tones

export const DTMF: Record<string, [number, number]> = {};
const ROWS = [697, 770, 852, 941];
const COLS = [1209, 1336, 1477, 1633];
export const KEYPAD = ['123A', '456B', '789C', '*0#D'];
KEYPAD.forEach((row, i) => [...row].forEach((k, j) => (DTMF[k] = [ROWS[i], COLS[j]])));

export interface DtmfS {
  digits: string;
  toneMs: number;
  gapMs: number;
}
/** Keys that make a sound, plus "," for a half-second pause. */
export const cleanDigits = (t: string) => t.toUpperCase().replace(/[^0-9A-D*#,]/g, '');
export function dtmfPlan(s: DtmfS): { key: string; at: number; len: number }[] {
  const plan: { key: string; at: number; len: number }[] = [];
  let at = 0;
  for (const k of cleanDigits(s.digits)) {
    if (k === ',') at += 0.5;
    else {
      plan.push({ key: k, at, len: s.toneMs / 1000 });
      at += (s.toneMs + s.gapMs) / 1000;
    }
  }
  return plan;
}
export const dtmfLength = (s: DtmfS) => {
  const p = dtmfPlan(s);
  const last = p[p.length - 1];
  const pauses = (cleanDigits(s.digits).match(/,+$/)?.[0].length ?? 0) * 0.5;
  return last ? last.at + last.len + pauses : 0;
};
export function dtmf(get: () => DtmfS): Fill {
  const plan = dtmfPlan(get()); // fixed when play starts
  let k = 0;
  const edge = RATE * 0.004;
  return ([l, r], n) => {
    for (let i = 0; i < n; i++, k++) {
      const t = k / RATE;
      const cur = plan.find((x) => t >= x.at && t < x.at + x.len);
      let v = 0;
      if (cur) {
        const [a, b] = DTMF[cur.key];
        const j = k - cur.at * RATE;
        const env = Math.min(1, j / edge, (cur.len * RATE - j) / edge);
        v = (Math.sin(2 * Math.PI * a * t) + Math.sin(2 * Math.PI * b * t)) * 0.45 * env;
      }
      l[i] = r[i] = v;
    }
  };
}

// ---- Metronome

export type ClickSound = 'click' | 'wood' | 'beep';
export interface MetroS {
  bpm: number;
  beats: number;
  sub: number;
  accent: boolean;
  sound: ClickSound;
  bars: number;
}
export const metroLength = (s: MetroS) => (s.bars * s.beats * 60) / s.bpm;

/** Samples of one tick: kind 0 = first beat of the bar, 1 = beat, 2 = between beats. */
function tickSample(sound: ClickSound, kind: number, j: number): number {
  const t = j / RATE;
  const loud = kind === 2 ? 0.35 : 1;
  if (sound === 'click') {
    const f = kind === 0 ? 2000 : kind === 1 ? 1300 : 1000;
    return Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 90) * loud;
  }
  if (sound === 'wood') {
    const f = kind === 0 ? 1100 : kind === 1 ? 800 : 650;
    return (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.7 * t) * Math.exp(-t * 200)) * Math.exp(-t * 60) * 0.8 * loud;
  }
  const f = kind === 0 ? 1760 : kind === 1 ? 880 : 660;
  const env = Math.min(1, t / 0.002, Math.max(0, (0.06 - t) / 0.01));
  return Math.sin(2 * Math.PI * f * t) * env * 0.6 * loud;
}
const TICK_LEN = Math.round(RATE * 0.12);

/** Ticks heard so far, so the screen can show the beat in step with the sound. */
export interface Beat {
  at: number; // sample position
  beat: number; // 0-based beat in the bar
}
export function metronome(get: () => MetroS, onBeat?: (b: Beat) => void): Fill {
  let k = 0;
  let next = 0; // sample of the next tick
  let tick = 0; // count of ticks since the start
  let lastTick = -1e9;
  let lastKind = 1;
  return ([l, r], n) => {
    const s = get();
    for (let i = 0; i < n; i++, k++) {
      if (k >= next) {
        const sub = tick % s.sub;
        const beat = Math.floor(tick / s.sub) % s.beats;
        lastKind = sub ? 2 : beat === 0 && s.accent && s.beats > 1 ? 0 : 1;
        lastTick = k;
        if (!sub) onBeat?.({ at: k, beat });
        tick += 1;
        next += (RATE * 60) / s.bpm / s.sub;
      }
      const j = k - lastTick;
      l[i] = r[i] = j < TICK_LEN ? tickSample(s.sound, lastKind, j) : 0;
    }
  };
}
