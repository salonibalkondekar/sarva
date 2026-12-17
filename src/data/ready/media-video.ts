import type { ReadyInfo } from '../ready.ts';
import { videoFiles } from './media-audio.ts';

const v = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: videoFiles, icon });
const SQUEEZE = 'M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6';

const tools: Record<string, ReadyInfo> = {
  'video-converter': v('video-converter', 'Convert videos to MP4, WebM, MOV or MKV, many at once. Copies the picture untouched when it can.', 'M4 7h13l-3-3M20 17H7l3 3'),
  'compress-video': v('compress-video', 'Make videos smaller by quality or to an exact file size, with a preview of the result.', SQUEEZE),
  'compress-video-for-whatsapp': v('compress-video', 'Shrink a video to under 16 MB so WhatsApp sends it without squeezing it again.', SQUEEZE),
  'compress-video-for-email': v('compress-video', 'Shrink a video to fit an email attachment limit like Gmail\'s 25 MB.', SQUEEZE),
  'trim-video': v('trim-video', 'Cut a video to the part you want. Instant without re-encoding, or exact to the frame.', 'M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 7l12 10M8 17L20 7'),
  'crop-video': v('crop-video', 'Crop a video to any area or shape, like square for Instagram or 9:16 for Stories.', 'M6 2v16h16M2 6h16v16'),
  'resize-video': v('resize-video', 'Change a video\'s size to 4K, 1080p, 720p, 480p or exact pixels, with bars, crop or stretch.', 'M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7'),
  'rotate-video': v('rotate-video', 'Turn a video 90° or 180°, or mirror it. Instantly without re-encoding when you can.', 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4'),
  'change-video-speed': v('change-video-speed', 'Speed a video up or make it slow motion, from 0.25× to 4×, with natural-sounding voices.', 'M12 12l4-4M4 18a9 9 0 1 1 16 0'),
  'mute-video': v('mute-video', 'Remove the sound from a video instantly, without touching the picture.', 'M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6'),
  'video-to-gif': v('video-to-gif', 'Turn part of a video into an animated GIF. Choose size, smoothness, colours and speed.', 'M4 5h16v14H4zM9 10h-2v4h2v-1.5M12 10v4M15 14v-4h2M15 12h1.5'),
  'video-frame-extractor': v('video-frame-extractor', 'Save one frame, a frame every few seconds, or a set number of frames as full-size pictures.', 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5'),
  'video-thumbnails': v('video-thumbnails', 'Make a sheet of thumbnails from a video, with times and a title line. Saves as one picture.', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
  'video-metadata': v('video-metadata', 'See a video\'s format, size, frame rate, bitrate, every track and the hidden details saved in it.', 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5'),
};

export default tools;
