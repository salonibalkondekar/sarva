// What is inside a media file: container, tracks, length, tags.
import type * as MB from 'mediabunny';
import { openInput } from './audio.ts';

export interface VideoInfo {
  codec: string;
  width: number;
  height: number;
  rotation: number;
  fps: number;
  bitrate: number;
  canDecode: boolean;
}
export interface AudioInfo {
  codec: string;
  sampleRate: number;
  channels: number;
  bitrate: number;
  canDecode: boolean;
  language: string;
}
export interface Probe {
  container: string;
  mime: string;
  duration: number;
  video: VideoInfo | null;
  audio: AudioInfo | null;
  audioTracks: number;
  videoTracks: number;
  tags: MB.MetadataTags;
}

export async function probe(file: Blob, deep = true): Promise<Probe> {
  const input = await openInput(file);
  try {
    if (!(await input.canRead())) throw new Error('This file type is not supported.');
    const [fmt, mime, vts, ats] = await Promise.all([input.getFormat(), input.getMimeType().catch(() => ''), input.getVideoTracks(), input.getAudioTracks()]);
    const v = vts[0] ?? null;
    const a = ats[0] ?? null;
    const duration = await input.computeDuration();
    const stats = async (t: MB.InputTrack) => (deep ? t.computePacketStats(300).catch(() => null) : null);
    const [vs, as] = await Promise.all([v ? stats(v) : null, a ? stats(a) : null]);
    const video: VideoInfo | null = v
      ? {
          codec: (await v.getCodec()) ?? 'unknown',
          width: await v.getSquarePixelWidth(),
          height: await v.getSquarePixelHeight(),
          rotation: await v.getRotation(),
          fps: vs && Number.isFinite(vs.averagePacketRate) ? vs.averagePacketRate : 0,
          bitrate: vs && Number.isFinite(vs.averageBitrate) ? vs.averageBitrate : 0,
          canDecode: await v.canDecode(),
        }
      : null;
    const audio: AudioInfo | null = a
      ? {
          codec: (await a.getCodec()) ?? 'unknown',
          sampleRate: await a.getSampleRate(),
          channels: await a.getNumberOfChannels(),
          bitrate: as && Number.isFinite(as.averageBitrate) ? as.averageBitrate : 0,
          canDecode: await a.canDecode(),
          language: await a.getLanguageCode().catch(() => 'und'),
        }
      : null;
    const tags = await input.getMetadataTags().catch(() => ({}));
    return { container: fmt.name, mime, duration, video, audio, audioTracks: ats.length, videoTracks: vts.length, tags };
  } finally {
    input.dispose();
  }
}

export const CODEC_NAMES: Record<string, string> = {
  avc: 'H.264', hevc: 'H.265 (HEVC)', vp8: 'VP8', vp9: 'VP9', av1: 'AV1',
  aac: 'AAC', opus: 'Opus', mp3: 'MP3', vorbis: 'Vorbis', flac: 'FLAC', ac3: 'Dolby Digital', eac3: 'Dolby Digital Plus',
};
export const codecName = (c: string) => CODEC_NAMES[c] ?? (c.startsWith('pcm') ? `PCM (${c.replace('pcm-', '')})` : c.toUpperCase());
