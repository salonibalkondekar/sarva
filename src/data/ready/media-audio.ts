import type { ReadyInfo } from '../ready.ts';

export const audioFiles = {
  mime: ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/opus', 'audio/flac', 'audio/x-flac', 'audio/aiff', 'audio/webm', 'video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska'],
  ext: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'aif', 'aiff', 'webm', 'mp4', 'mov', 'mkv', 'm4v'],
};
export const videoFiles = {
  mime: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/3gpp', 'video/ogg'],
  ext: ['mp4', 'mov', 'webm', 'mkv', 'm4v', '3gp', 'ogv'],
};

const a = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: audioFiles, icon });
const WAVE = 'M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0';

const tools: Record<string, ReadyInfo> = {
  'audio-converter': a('audio-converter', 'Convert sound files to MP3, M4A, WAV, OGG or FLAC, many at once. Keeps song details and cover art.', 'M4 7h13l-3-3M20 17H7l3 3'),
  'extract-audio-from-video': { ...a('audio-converter', 'Take the sound out of MP4, MOV, WebM and MKV videos as MP3, M4A, WAV, OGG or FLAC.', 'M4 5h11v14H4zM15 10l5-3v10l-5-3'), accepts: videoFiles },
  'mp4-to-mp3': { ...a('audio-converter', 'Turn MP4 videos into MP3s on your device. Many at once, nothing uploaded.', 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'), accepts: videoFiles },
  'speech-to-text': { ...a('speech-to-text', 'Turn speech into text on your device with Whisper: 40+ languages, translation to English, times, editable lines.', 'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5 10a7 7 0 0014 0M8 21h8M12 17v4'), accepts: { mime: [...audioFiles.mime, ...videoFiles.mime], ext: [...audioFiles.ext, ...videoFiles.ext] } },
  'subtitle-generator': { ...a('subtitle-generator', 'Make SRT or VTT subtitles from a video or recording, on your device. Edit lines, set line length.', 'M3 5h18v14H3zM7 13h4M13 13h4M7 16h10'), accepts: { mime: [...audioFiles.mime, ...videoFiles.mime], ext: [...audioFiles.ext, ...videoFiles.ext] } },
  'audio-trimmer': a('audio-trimmer', 'Cut a sound to the part you want, or cut a part out. Drag on the waveform or type exact times.', 'M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 7l12 10M8 17L20 7'),
  'audio-joiner': a('audio-joiner', 'Join sounds into one file, in any order, with silence or a smooth blend between them.', 'M4 12h6M14 12h6M10 8v8M14 8v8'),
  'change-audio-volume': a('change-audio-volume', 'Make a sound louder or quieter, without the loudest moments clipping.', 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6'),
  'audio-fade': a('audio-fade', 'Fade a sound in at the start and out at the end, with smooth or straight curves.', 'M3 20L12 6l9 14'),
  'change-audio-speed': a('change-audio-speed', 'Speed a sound up or slow it down, from 0.25× to 4×. Pitch moves with it.', 'M12 12l4-4M4 18a9 9 0 1 1 16 0'),
  'audio-tempo': a('audio-tempo', 'Change how fast a sound plays without changing its pitch. Good for lessons, podcasts and practice.', 'M12 3l-5 18h10zM12 14l5-6'),
  'pitch-shifter': a('pitch-shifter', 'Move a sound up or down by semitones and keep its length the same.', 'M9 18V5l11-2v13M6 18h6M17 16h6'),
  'reverse-audio': a('reverse-audio', 'Play a sound backwards and save it in any format.', 'M11 6L5 12l6 6M19 6l-6 6 6 6'),
  'normalize-audio': a('normalize-audio', 'Even out volume to a loudness target like streaming services (-14 LUFS) or to a peak level.', 'M3 12h18M7 6v12M12 4v16M17 8v8'),
  'remove-silence': a('remove-silence', 'Cut quiet pauses out of recordings, or only from the start and end. See what will be cut first.', WAVE),
  'stereo-mono': a('stereo-mono', 'Mix stereo down to mono, make mono stereo, keep one side or swap left and right.', 'M8 12a4 4 0 1 0 0-.01M16 12a4 4 0 1 0 0-.01'),
  'audio-inspector': a('audio-inspector', 'See a sound file\'s format, bitrate and song details, and measure loudness, peaks and clipping.', 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5'),
  'waveform-viewer': a('waveform-viewer', 'Zoom into a sound\'s waveform, play from any point, and save the waveform as a PNG or SVG picture.', WAVE),
  'audio-spectrogram': a('audio-spectrogram', 'See the frequencies in a sound over time, with musical or even scales. Save it as a picture.', 'M4 20V10M8 20V4M12 20v-8M16 20V7M20 20v-5'),
};

export default tools;
