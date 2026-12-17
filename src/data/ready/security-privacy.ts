import type { ReadyInfo } from '../ready.ts';

const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff'],
};

const tools: Record<string, ReadyInfo> = {
  'exif-viewer': { impl: 'image-metadata', accepts: images, description: 'See what a photo gives away before you share it: location, camera serial number, owner name and the hidden preview inside.', icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  'exif-remover': { impl: 'remove-image-metadata', accepts: images, description: 'Remove location, camera, owner and the hidden preview from photos. JPG, PNG and WebP keep every pixel as it was.', icon: 'M4 4h16v16H4zM8 8l8 8M16 8l-8 8' },
  'text-redactor': { impl: 'text-redactor', description: 'Hide emails, phone numbers, card numbers, IBANs, ID numbers, keys and passwords in text, plus any words you list.', icon: 'M4 7h16M4 12h6M14 12h6M4 17h16' },
};

export default tools;
