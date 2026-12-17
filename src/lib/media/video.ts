// Video conversion with Mediabunny + WebCodecs: hardware encoders where the
// device has them, packets copied untouched when nothing needs changing.
import type * as MB from 'mediabunny';
import { audioEncoders, channelsOf, decodeAudio, makeBuffer, mb, openInput, resample } from './audio.ts';

export type Container = 'mp4' | 'webm' | 'mov' | 'mkv';
export type VQuality = 'small' | 'good' | 'best';

export const CONTAINERS: { value: Container; label: string }[] = [
  { value: 'mp4', label: 'MP4' },
  { value: 'webm', label: 'WebM' },
  { value: 'mov', label: 'MOV' },
  { value: 'mkv', label: 'MKV' },
];
export const VIDEO_MIME: Record<Container, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska' };

const PREFERRED: Record<Container, MB.VideoCodec[]> = {
  mp4: ['avc', 'hevc', 'vp9', 'av1'],
  mov: ['avc', 'hevc'],
  webm: ['vp9', 'vp8', 'av1'],
  mkv: ['avc', 'vp9', 'hevc', 'av1'],
};
const AUDIO_FOR: Record<Container, MB.AudioCodec> = { mp4: 'aac', mov: 'aac', webm: 'opus', mkv: 'aac' };

/** The first codec this browser can encode at this size, for the container. */
export async function pickVideoCodec(container: Container, width: number, height: number, prefer?: MB.VideoCodec): Promise<MB.VideoCodec> {
  const m = await mb();
  const list = prefer ? [prefer, ...PREFERRED[container].filter((c) => c !== prefer)] : PREFERRED[container];
  for (const c of list) if (await m.canEncodeVideo(c, { width: even(width), height: even(height) })) return c;
  throw new Error('This browser cannot make video files. Try the latest Chrome, Edge or Safari.');
}

export const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export function outputFormat(m: typeof MB, c: Container): MB.OutputFormat {
  if (c === 'mp4') return new m.Mp4OutputFormat({ fastStart: 'in-memory' });
  if (c === 'mov') return new m.MovOutputFormat({ fastStart: 'in-memory' });
  if (c === 'webm') return new m.WebMOutputFormat();
  return new m.MkvOutputFormat();
}

export interface VideoOpts {
  container: Container;
  codec?: MB.VideoCodec;
  /** A level, or bits per second. */
  quality?: VQuality | number;
  width?: number;
  height?: number;
  fit?: 'fill' | 'contain' | 'cover';
  crop?: MB.CropRectangle;
  rotate?: 0 | 90 | 180 | 270;
  flip?: boolean;
  /** Rotate with a flag in the file instead of re-encoding (instant, most players honour it). */
  rotateByFlag?: boolean;
  frameRate?: number;
  trim?: { start?: number; end?: number };
  /** Cut at key frames without re-encoding: instant, but may start a little early. */
  fastTrim?: boolean;
  audio?: 'keep' | 'drop';
  audioBitrate?: number;
  /** Re-encode even when packets could be copied. */
  forceTranscode?: boolean;
  process?: MB.ConversionVideoOptions['process'];
  keepTags?: boolean;
}

function qualityOf(m: typeof MB, q: VQuality | number | undefined): MB.Quality | number {
  if (typeof q === 'number') return q;
  return q === 'small' ? m.QUALITY_LOW : q === 'best' ? m.QUALITY_HIGH : m.QUALITY_MEDIUM;
}

export interface VideoResult {
  blob: Blob;
  /** True when the picture was copied untouched. */
  copied: boolean;
  width: number;
  height: number;
  codec: string;
}

/** One video file in, one out. */
export async function convertVideo(file: Blob, o: VideoOpts, onProgress?: (p: number) => void, extraAudio?: (output: MB.Output) => Promise<() => Promise<void>>): Promise<VideoResult> {
  const m = await mb();
  await audioEncoders();
  const input = await openInput(file);
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) throw new Error('No video picture was found in this file.');
    if (!(await vt.canDecode())) throw new Error('This browser cannot play the video in this file. Try converting it in Chrome or Edge.');
    const srcW = await vt.getSquarePixelWidth();
    const srcH = await vt.getSquarePixelHeight();
    const srcRot = await vt.getRotation();
    // Size of the picture after rotation and crop, before resizing.
    const turned = ((o.rotate ?? 0) + srcRot) % 180 !== 0;
    let w = o.crop ? o.crop.width : turned ? srcH : srcW;
    let h = o.crop ? o.crop.height : turned ? srcW : srcH;
    if (o.width && o.height) {
      w = o.width;
      h = o.height;
    } else if (o.width) {
      h = (h * o.width) / w;
      w = o.width;
    } else if (o.height) {
      w = (w * o.height) / h;
      h = o.height;
    }
    w = even(w);
    h = even(h);
    const srcCodec = await vt.getCodec();
    const codec = await pickVideoCodec(o.container, w, h, o.codec ?? (srcCodec && PREFERRED[o.container].includes(srcCodec) ? srcCodec : undefined));
    const target = new m.BufferTarget();
    const output = new m.Output({ format: outputFormat(m, o.container), target });
    const changes = !!(o.width || o.height || o.crop || o.frameRate || o.process || o.quality !== undefined || o.forceTranscode || (o.rotate && !o.rotateByFlag) || (o.flip && !o.rotateByFlag) || (o.trim && !o.fastTrim));
    const conv = await m.Conversion.init({
      input,
      output,
      tracks: 'primary',
      composable: !!extraAudio,
      video: {
        codec,
        ...(o.quality !== undefined ? { bitrate: qualityOf(m, o.quality) } : {}),
        ...(o.width || o.height ? { width: w, height: h, fit: o.fit ?? 'contain' } : {}),
        ...(o.crop ? { crop: o.crop } : {}),
        ...(o.rotate ? { rotate: o.rotate } : {}),
        ...(o.flip ? { flip: true } : {}),
        allowTransformationMetadata: !!o.rotateByFlag,
        ...(o.frameRate ? { frameRate: o.frameRate } : {}),
        ...(o.process ? { process: o.process } : {}),
        forceTranscode: changes,
      },
      audio: o.audio === 'drop' || extraAudio ? { discard: true } : { codec: AUDIO_FOR[o.container], ...(o.audioBitrate ? { bitrate: o.audioBitrate } : {}) },
      trim: o.trim,
      ...(o.fastTrim ? { copy: { mode: 'preferred', boundaryPolicy: 'expand' } } : {}),
      tags: o.keepTags === false ? {} : undefined,
      showWarnings: false,
    });
    if (!conv.isValid) {
      const why = conv.discardedTracks.map((d) => d.reason).join(', ');
      throw new Error(/decod/i.test(why) ? 'This browser cannot read the video in this file.' : /encod/i.test(why) ? 'This browser cannot make this kind of video. Try MP4 or WebM.' : 'This video could not be converted.');
    }
    conv.onProgress = (p) => onProgress?.(p);
    if (extraAudio) {
      const feed = await extraAudio(output);
      await output.start();
      await Promise.all([conv.execute(), feed()]);
      await output.finalize();
    } else {
      await conv.execute();
    }
    return { blob: new Blob([target.buffer!], { type: VIDEO_MIME[o.container] }), copied: !changes && srcCodec === codec, width: w, height: h, codec };
  } finally {
    input.dispose();
  }
}

/**
 * Plays a video faster or slower. The picture's timestamps are rescaled; the
 * sound is time-stretched so voices keep their pitch (or dropped).
 */
export async function changeSpeed(file: Blob, o: VideoOpts, rate: number, sound: 'keep-pitch' | 'chipmunk' | 'drop', stretch: (b: AudioBuffer, rate: number, keepPitch: boolean) => Promise<AudioBuffer>, onProgress?: (p: number) => void): Promise<VideoResult> {
  const m = await mb();
  let audio: AudioBuffer | null = null;
  if (sound !== 'drop') {
    const input = await openInput(file);
    const has = !!(await input.getPrimaryAudioTrack());
    input.dispose();
    if (has) audio = await stretch(await decodeAudio(file), rate, sound === 'keep-pitch');
  }
  let last = -Infinity;
  const minGap = 1 / 60;
  const process: MB.ConversionVideoOptions['process'] = (sample) => {
    const t = sample.timestamp / rate;
    if (t - last < minGap - 1e-6) return null; // keep at most 60 frames a second
    last = t;
    sample.setTimestamp(t);
    sample.setDuration(Math.max(minGap, sample.duration / rate));
    return sample;
  };
  const feeder = audio
    ? async (output: MB.Output) => {
        const src = new m.AudioBufferSource({ codec: AUDIO_FOR[o.container], bitrate: 128000 });
        output.addAudioTrack(src);
        const okRates = o.container === 'webm' ? [48000] : [44100, 48000];
        const buf = okRates.includes(audio!.sampleRate) ? audio! : await resample(audio!, 48000);
        return async () => {
          const step = buf.sampleRate * 2;
          for (let at = 0; at < buf.length; at += step) {
            const len = Math.min(step, buf.length - at);
            await src.add(makeBuffer(channelsOf(buf).map((c) => c.slice(at, at + len)), buf.sampleRate));
          }
          src.close();
        };
      }
    : undefined;
  return convertVideo(file, { ...o, process, forceTranscode: true, audio: audio ? 'keep' : 'drop' }, onProgress, feeder);
}

/** Frames as canvases at the given times. */
export async function framesAt(file: Blob, times: number[], size?: { width?: number; height?: number }): Promise<{ t: number; canvas: HTMLCanvasElement | OffscreenCanvas }[]> {
  const m = await mb();
  const input = await openInput(file);
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) throw new Error('No video picture was found in this file.');
    const sink = new m.CanvasSink(vt, { ...size, fit: size?.width && size?.height ? 'contain' : undefined, poolSize: 0 });
    const out: { t: number; canvas: HTMLCanvasElement | OffscreenCanvas }[] = [];
    let i = 0;
    for await (const w of sink.canvasesAtTimestamps(times)) {
      if (w) out.push({ t: times[i], canvas: w.canvas });
      i += 1;
    }
    return out;
  } finally {
    input.dispose();
  }
}
