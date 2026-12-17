// Reading and writing sound with Mediabunny and the browser's own decoders
// and encoders (WebCodecs). Nothing leaves the device.
import type * as MB from 'mediabunny';

let mbPromise: Promise<typeof MB> | null = null;
/** Mediabunny, loaded the first time a media tool needs it. */
export const mb = () => (mbPromise ??= import('mediabunny'));

let encodersPromise: Promise<void> | null = null;
/** Adds MP3, FLAC and AAC encoders where the browser has none of its own. */
export function audioEncoders(): Promise<void> {
  encodersPromise ??= (async () => {
    const m = await mb();
    const [mp3, flac, aac] = await Promise.all([m.canEncodeAudio('mp3'), m.canEncodeAudio('flac'), m.canEncodeAudio('aac')]);
    if (!mp3) (await import('@mediabunny/mp3-encoder')).registerMp3Encoder();
    if (!flac) (await import('@mediabunny/flac-encoder')).registerFlacEncoder();
    if (!aac) (await import('@mediabunny/aac-encoder')).registerAacEncoder();
  })();
  return encodersPromise;
}

export type AudioFormat = 'mp3' | 'm4a' | 'wav' | 'ogg' | 'flac';
export type AudioQuality = 'small' | 'good' | 'best';

export const AUDIO_FORMATS: { value: AudioFormat; label: string }[] = [
  { value: 'mp3', label: 'MP3' },
  { value: 'm4a', label: 'M4A' },
  { value: 'wav', label: 'WAV' },
  { value: 'ogg', label: 'OGG' },
  { value: 'flac', label: 'FLAC' },
];
export const AUDIO_QUALITY: { value: AudioQuality; label: string }[] = [
  { value: 'small', label: 'Smaller' },
  { value: 'good', label: 'Good' },
  { value: 'best', label: 'Best' },
];
export const LOSSLESS = new Set<AudioFormat>(['wav', 'flac']);

export const AUDIO_MIME: Record<AudioFormat, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac' };
const CODEC: Record<AudioFormat, MB.AudioCodec> = { mp3: 'mp3', m4a: 'aac', wav: 'pcm-s16', ogg: 'opus', flac: 'flac' };
const KBPS: Record<'mp3' | 'm4a' | 'ogg', Record<AudioQuality, number>> = {
  mp3: { small: 96, good: 192, best: 320 },
  m4a: { small: 96, good: 160, best: 256 },
  ogg: { small: 64, good: 128, best: 192 },
};

export function bitrateOf(fmt: AudioFormat, q: AudioQuality): number | undefined {
  return fmt === 'mp3' || fmt === 'm4a' || fmt === 'ogg' ? KBPS[fmt][q] * 1000 : undefined;
}

/** File types the audio tools open: sound files, and videos for their sound. */
export const AUDIO_ACCEPT = 'audio/*,video/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.aif,.aiff,.webm,.mp4,.mov,.mkv,.m4v,.3gp,.caf,.amr,.wma';
export const VIDEO_ACCEPT = 'video/*,.mp4,.mov,.webm,.mkv,.m4v,.3gp,.avi,.ogv,.ts,.mts';

export async function openInput(file: Blob): Promise<MB.Input> {
  const m = await mb();
  return new m.Input({ source: new m.BlobSource(file), formats: m.ALL_FORMATS });
}

export class NoSound extends Error {
  constructor(msg = 'This file has no sound to work with.') {
    super(msg);
  }
}

export function makeBuffer(channels: Float32Array[], sampleRate: number): AudioBuffer {
  const length = Math.max(1, channels[0]?.length ?? 1);
  const b = new AudioBuffer({ length, numberOfChannels: Math.max(1, channels.length), sampleRate });
  channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  return b;
}

export const channelsOf = (b: AudioBuffer): Float32Array[] => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));

/**
 * Decodes the sound of an audio or video file at its own sample rate.
 * Mediabunny first (any container, keeps the rate), the browser's decoder as a fallback.
 */
export async function decodeAudio(file: Blob, onProgress?: (p: number) => void): Promise<AudioBuffer> {
  let rate = 0;
  try {
    const input = await openInput(file);
    const track = await input.getPrimaryAudioTrack();
    if (!track) {
      if ((await input.getVideoTracks()).length) throw new NoSound('This video has no sound track.');
    } else {
      rate = await track.getSampleRate();
      if (await track.canDecode()) {
        const m = await mb();
        const duration = await input.computeDuration([track]);
        const channels = await track.getNumberOfChannels();
        const first = await input.getFirstTimestamp([track]);
        const sink = new m.AudioBufferSink(track);
        const parts: { at: number; buf: AudioBuffer }[] = [];
        let end = 0;
        for await (const w of sink.buffers()) {
          const at = Math.max(0, Math.round((w.timestamp - first) * rate));
          parts.push({ at, buf: w.buffer });
          end = Math.max(end, at + w.buffer.length);
          if (duration > 0) onProgress?.(Math.min(1, (w.timestamp - first) / duration));
        }
        if (parts.length) {
          const out = Array.from({ length: channels }, () => new Float32Array(end));
          for (const { at, buf } of parts) {
            for (let c = 0; c < channels; c += 1) out[c].set(buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)).subarray(0, end - at), at);
          }
          input.dispose();
          return makeBuffer(out, rate);
        }
      }
    }
    input.dispose();
  } catch (e) {
    if (e instanceof NoSound) throw e;
  }
  // The browser's own decoder (it resamples, so keep the file's rate if known).
  const bytes = await file.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, rate || 48000);
  try {
    return await ctx.decodeAudioData(bytes);
  } catch {
    throw new Error('This file could not be read as sound. It may be damaged or in a format this browser cannot play.');
  }
}

/** Changes the sample rate (and so the length) with the browser's own high-quality resampler. */
export async function resample(buf: AudioBuffer, rate: number, channels = buf.numberOfChannels): Promise<AudioBuffer> {
  if (buf.sampleRate === rate && channels === buf.numberOfChannels) return buf;
  const ctx = new OfflineAudioContext(channels, Math.max(1, Math.round((buf.length * rate) / buf.sampleRate)), rate);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}

const ENCODER_RATES: Partial<Record<AudioFormat, number[]>> = { mp3: [32000, 44100, 48000], m4a: [44100, 48000], ogg: [48000] };

/** Encodes sound to a file. */
export async function encodeAudio(input: AudioBuffer, fmt: AudioFormat, quality: AudioQuality = 'good', onProgress?: (p: number) => void, tags?: MB.MetadataTags): Promise<Blob> {
  const rates = ENCODER_RATES[fmt];
  let buf = input;
  if (buf.numberOfChannels > 2) buf = await resample(buf, buf.sampleRate, 2);
  if (rates && !rates.includes(buf.sampleRate)) buf = await resample(buf, rates.find((r) => r >= buf.sampleRate) ?? rates[rates.length - 1]);
  const chans = channelsOf(buf);
  let at = 0;
  const pull = (n: number) => {
    const part = chans.map((c) => c.subarray(at, at + n));
    at += n;
    return part;
  };
  return encodeStream(pull, buf.length, buf.sampleRate, fmt, quality, onProgress, tags);
}

/**
 * Encodes sound that is made piece by piece, so long files never sit in memory as raw samples.
 * `pull(n)` returns the next n samples of each channel. The rate must suit the format (48 kHz always does).
 */
export async function encodeStream(pull: (n: number) => Float32Array[], total: number, sampleRate: number, fmt: AudioFormat, quality: AudioQuality = 'good', onProgress?: (p: number) => void, tags?: MB.MetadataTags): Promise<Blob> {
  const m = await mb();
  await audioEncoders();
  const format = fmt === 'mp3' ? new m.Mp3OutputFormat() : fmt === 'm4a' ? new m.Mp4OutputFormat({ fastStart: 'in-memory' }) : fmt === 'wav' ? new m.WavOutputFormat() : fmt === 'ogg' ? new m.OggOutputFormat() : new m.FlacOutputFormat();
  const target = new m.BufferTarget();
  const output = new m.Output({ format, target });
  const bitrate = bitrateOf(fmt, quality);
  const source = new m.AudioBufferSource({ codec: CODEC[fmt], ...(bitrate ? { bitrate } : {}) });
  output.addAudioTrack(source);
  if (tags && fmt !== 'wav') output.setMetadataTags(tags);
  await output.start();
  const step = sampleRate * 2;
  for (let at = 0; at < total; at += step) {
    const len = Math.min(step, total - at);
    const chans = pull(len);
    const part = new AudioBuffer({ length: len, numberOfChannels: chans.length, sampleRate });
    chans.forEach((c, i) => part.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    await source.add(part);
    onProgress?.(Math.min(1, (at + len) / total));
  }
  source.close();
  await output.finalize();
  return new Blob([target.buffer!], { type: AUDIO_MIME[fmt] });
}

/** A quick 16-bit WAV for playing results back, no encoder needed. */
export function wavBlob(buf: AudioBuffer): Blob {
  const ch = Math.min(2, buf.numberOfChannels);
  const n = buf.length;
  const data = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  data.setUint32(4, 36 + n * ch * 2, true);
  w(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, ch, true);
  data.setUint32(24, buf.sampleRate, true);
  data.setUint32(28, buf.sampleRate * ch * 2, true);
  data.setUint16(32, ch * 2, true);
  data.setUint16(34, 16, true);
  w(36, 'data');
  data.setUint32(40, n * ch * 2, true);
  const cs = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < n; i += 1) {
    for (let c = 0; c < ch; c += 1) {
      const v = Math.max(-1, Math.min(1, cs[c][i]));
      data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([data.buffer], { type: 'audio/wav' });
}

export function formatTime(sec: number, ms = false): string {
  if (!Number.isFinite(sec)) return '–';
  const neg = sec < 0;
  const s = Math.abs(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const rs = ms ? r.toFixed(r < 10 ? 2 : 2).padStart(5, '0') : String(Math.floor(r)).padStart(2, '0');
  return `${neg ? '-' : ''}${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${rs}`;
}

/** "1:23.5" or "83.5" or "1:02:03" → seconds. */
export function parseTime(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+(:\d{1,2}){0,2}([.,]\d+)?$/.test(t)) return null;
  const parts = t.replace(',', '.').split(':').map(Number);
  return parts.reduce((a, b) => a * 60 + b, 0);
}

export const dbToGain = (db: number) => 10 ** (db / 20);
export const gainToDb = (g: number) => (g > 0 ? 20 * Math.log10(g) : -Infinity);

/** A copy of part of a sound, from a to b seconds. */
export function sliceBuffer(buf: AudioBuffer, a: number, b: number): AudioBuffer {
  const s = Math.max(0, Math.round(a * buf.sampleRate));
  const e = Math.min(buf.length, Math.round(b * buf.sampleRate));
  return makeBuffer(channelsOf(buf).map((c) => c.slice(s, Math.max(s + 1, e))), buf.sampleRate);
}

/** Joins sounds of the same rate and channel count, blending `cross` seconds or leaving `gap` seconds between them. */
export function joinBuffers(bufs: AudioBuffer[], gap = 0, cross = 0): AudioBuffer {
  const sr = bufs[0].sampleRate;
  const ch = Math.max(...bufs.map((b) => b.numberOfChannels));
  const g = Math.round(gap * sr);
  const x = Math.round(cross * sr);
  const total = bufs.reduce((s, b) => s + b.length, 0) + (bufs.length - 1) * (g - x);
  const out = Array.from({ length: ch }, () => new Float32Array(Math.max(1, total)));
  let at = 0;
  bufs.forEach((b, idx) => {
    const fadeIn = idx > 0 ? Math.min(x, b.length) : 0;
    for (let c = 0; c < ch; c += 1) {
      const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
      const dst = out[c];
      for (let i = 0; i < src.length && at + i < dst.length; i += 1) {
        if (i < fadeIn) {
          const t = i / fadeIn;
          dst[at + i] = dst[at + i] * Math.cos((t * Math.PI) / 2) + src[i] * Math.sin((t * Math.PI) / 2);
        } else dst[at + i] = src[i];
      }
    }
    at += b.length + g - (idx < bufs.length - 1 ? x : 0);
  });
  return makeBuffer(out, sr);
}
