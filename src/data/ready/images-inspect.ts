import type { ReadyInfo } from '../ready.ts';

const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff', 'image/x-icon', 'image/svg+xml'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico', 'svg'],
};

const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: images, icon });

const tools: Record<string, ReadyInfo> = {
  'image-viewer': t('image-viewer', 'Open JPG, PNG, HEIC, TIFF, SVG and more. Zoom to the pixel, rotate, step through many images.', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'),
  'image-metadata': t('image-metadata', 'See the hidden details in a photo: camera, lens, settings, date taken and location.', 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5'),
  'remove-image-metadata': t('remove-image-metadata', 'Strip location, camera and other hidden details from photos without touching the pixels.', 'M4 4h16v16H4zM8 8l8 8M16 8l-8 8'),
  'image-dimensions': t('image-dimensions', 'Width, height, aspect ratio, megapixels and DPI of many images at once. Export as CSV.', 'M4 20h16M4 20V4M8 16l8-8M12 8h4v4'),
  'image-compare': t('image-compare', 'Compare two images with a slider, side by side, or as a map of the pixels that differ.', 'M12 3v18M4 5h6v14H4zM14 5h6v14h-6z'),
  'color-extractor': t('color-extractor', 'Click anywhere on an image to get its colour as HEX, RGB or HSL, with a magnifier.', 'M14 4l6 6-9 9H5v-6zM12 6l6 6'),
  'palette-from-image': t('palette-from-image', 'Find the main colours of an image, with how much each covers. Copy as CSS, SCSS, JSON or Tailwind.', 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 2-1.5H17a4 4 0 0 0 4-4c0-4.4-4-8.5-9-8.5zM7.5 12h.01M10 8h.01M15 8h.01'),
};

export default tools;
