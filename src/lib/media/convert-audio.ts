// File-to-file sound conversion with Mediabunny: reads any container,
// copies the sound untouched when the codec already matches.
import { audioEncoders, bitrateOf, mb, openInput, AUDIO_MIME, type AudioFormat, type AudioQuality } from './audio.ts';
import type * as MB from 'mediabunny';

export interface AudioConvertOpts {
  fmt: AudioFormat;
  quality: AudioQuality;
  /** 0 keeps the file's rate. */
  sampleRate: number;
  /** 0 keeps the channels. */
  channels: number;
  keepTags: boolean;
  trim?: { start?: number; end?: number };
}

const CODEC: Record<AudioFormat, MB.AudioCodec> = { mp3: 'mp3', m4a: 'aac', wav: 'pcm-s16', ogg: 'opus', flac: 'flac' };

export async function convertAudioFile(file: Blob, o: AudioConvertOpts, onProgress?: (p: number) => void): Promise<{ blob: Blob; copied: boolean }> {
  const m = await mb();
  await audioEncoders();
  const input = await openInput(file);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error((await input.getVideoTracks()).length ? 'This video has no sound track.' : 'No sound was found in this file.');
    const srcRate = await track.getSampleRate();
    const srcCodec = await track.getCodec();
    let rate = o.sampleRate || srcRate;
    if (o.fmt === 'ogg') rate = 48000;
    else if (o.fmt === 'm4a' && ![44100, 48000].includes(rate)) rate = rate > 44100 ? 48000 : 44100;
    else if (o.fmt === 'mp3' && ![32000, 44100, 48000, 16000, 22050, 24000].includes(rate)) rate = 44100;
    const channels = o.channels || Math.min(2, await track.getNumberOfChannels());
    const copied = srcCodec === CODEC[o.fmt] && rate === srcRate && !o.channels && !o.trim;
    const format = o.fmt === 'mp3' ? new m.Mp3OutputFormat() : o.fmt === 'm4a' ? new m.Mp4OutputFormat({ fastStart: 'in-memory' }) : o.fmt === 'wav' ? new m.WavOutputFormat() : o.fmt === 'ogg' ? new m.OggOutputFormat() : new m.FlacOutputFormat();
    const target = new m.BufferTarget();
    const output = new m.Output({ format, target });
    const bitrate = bitrateOf(o.fmt, o.quality);
    const conv = await m.Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: { discard: true },
      audio: { codec: CODEC[o.fmt], ...(bitrate ? { bitrate } : {}), ...(rate !== srcRate ? { sampleRate: rate } : {}), numberOfChannels: channels },
      trim: o.trim,
      tags: o.keepTags && o.fmt !== 'wav' ? undefined : {},
      showWarnings: false,
    });
    if (!conv.isValid) {
      const why = conv.discardedTracks.map((d) => d.reason).join(', ');
      throw new Error(/codec|decod/i.test(why) ? 'This browser cannot decode the sound in this file.' : 'This file could not be converted.');
    }
    conv.onProgress = (p) => onProgress?.(p);
    await conv.execute();
    return { blob: new Blob([target.buffer!], { type: AUDIO_MIME[o.fmt] }), copied };
  } finally {
    input.dispose();
  }
}
