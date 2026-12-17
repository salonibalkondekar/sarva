import type { ReadyInfo } from '../ready.ts';

const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif'],
};

const tools: Record<string, ReadyInfo> = {
  'images-to-gif': { impl: 'gif-maker', description: 'Make an animated GIF from pictures, with timing per frame, looping and a live preview.', accepts: images, icon: 'M4 5h16v14H4zM10 9l5 3-5 3z' },
  'gif-frame-extractor': { impl: 'gif-frame-extractor', description: 'Take an animated GIF, WebP or PNG apart: save chosen frames as pictures, or all of them as one sprite sheet.', accepts: { mime: ['image/gif', 'image/webp', 'image/png'], ext: ['gif', 'webp', 'png', 'apng'] }, icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
};

export default tools;
