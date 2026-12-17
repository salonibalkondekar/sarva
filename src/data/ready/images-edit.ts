import type { ReadyInfo } from '../ready.ts';

const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff', 'image/x-icon', 'image/svg+xml'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico', 'svg'],
};
const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: images, icon });

const tools: Record<string, ReadyInfo> = {
  'photo-editor': t('photo-editor', 'Edit photos in your browser: light, colour, sharpness, vignette, crop, rotate, straighten and filters, with undo and before/after.'),
  'image-redact': t('image-redact', 'Hide faces, names or numbers in a picture with blur, pixelation or a solid box. The hidden pixels are really replaced, not just covered.'),
  'image-watermark': t('image-watermark', 'Add a text or logo watermark to one picture or many at once: corner, centre, tiled or anywhere, with opacity and rotation.'),
  'add-caption-to-image': t('add-caption-to-image', 'Add a caption bar above or below a picture, or on top of it, with wrapping text, your font and colours.'),
  'add-text-to-image': t('add-text-to-image', 'Put text anywhere on a picture: drag it into place, pick font, size, colour, outline, shadow, background and rotation.'),
  'meme-generator': t('meme-generator', 'Make a meme from your own picture: bold outlined top and bottom text that fits itself, plus extra text you can drag anywhere.'),
  'remove-background': t('remove-background', 'Cut out people, pets or products from any photo with an AI model that runs on your device. Touch up edges, add a new background.', 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 21a7 7 0 0 1 14 0M3 3l18 18'),
  'remove-white-background': t('remove-white-background', 'Make the white background of a logo, scan or product photo see-through.'),
  'signature-extractor': t('signature-extractor', 'Turn a photo of your signature on paper into a clean, see-through PNG, in its own ink or a colour you pick.', 'M3 17c3-6 5-6 6-2s3 4 5-2 4-3 7 1M3 21h18'),
  'green-screen-remover': t('green-screen-remover', 'Remove a green, blue or other solid backdrop from a photo, with spill clean-up and an optional new background.'),
};

export default tools;
