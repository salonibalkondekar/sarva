import type { ReadyInfo } from '../ready.ts';

const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff', 'image/x-icon', 'image/svg+xml'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico', 'svg'],
};

const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: images, icon });

const tools: Record<string, ReadyInfo> = {
  'image-splitter': t('image-splitter', 'Cut an image into a grid of tiles or strips, for carousels, puzzles or printing. Saved as a ZIP.', 'M4 4h16v16H4zM12 4v16M4 12h16'),
  'image-combiner': t('image-combiner', 'Join several images in a row, a column or a grid, with spacing and a background colour.', 'M3 5h8v14H3zM13 5h8v6h-8zM13 13h8v6h-8z'),
  'contact-sheet': t('contact-sheet', 'Put small pictures of many images on printable pages with their file names, as a PDF or picture.', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'),
  'stitch-images-vertical': t('image-combiner', 'Join screenshots top to bottom into one long image, matched to the same width.', 'M6 3h12v8H6zM6 13h12v8H6z'),
  'stitch-images-horizontal': t('image-combiner', 'Put images side by side in one wide image, matched to the same height.', 'M3 6h8v12H3zM13 6h8v12h-8z'),
  'gif-maker': t('gif-maker', 'Make an animated GIF from images, with timing per frame, looping and a live preview. Or change the timing of a GIF.', 'M4 5h16v14H4zM10 9l5 3-5 3z'),
  'sprite-sheet-generator': t('sprite-sheet-generator', 'Pack many images into one sprite sheet PNG, with JSON and CSS positions for each.', 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z'),
};

export default tools;
