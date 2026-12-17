import type { ReadyInfo } from '../ready.ts';

export const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff', 'image/x-icon', 'image/svg+xml'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico', 'svg'],
};

const tools: Record<string, ReadyInfo> = {
  'grayscale-image': { impl: 'grayscale-image', description: 'Turn a colour image black and white, with a natural, average or lightness mix.', accepts: images },
  'invert-image': { impl: 'invert-image', description: 'Invert the colours of one or many images, like a photo negative.', accepts: images },
  'image-filters': { impl: 'image-filters', description: 'Try 16 looks on a photo, like Warm, Vintage, Noir and Golden hour, with intensity and quick fixes.', accepts: images, icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18' },
  'image-effects': { impl: 'image-effects', description: 'Turn a picture into a pencil sketch, comic dots, pixel art, neon outlines, RGB glitch and more.', accepts: images, icon: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z' },
  'sepia-filter': { impl: 'sepia-filter', description: 'Give a photo the warm brown tone of old prints, with adjustable strength.', accepts: images },
  'duotone-effect': { impl: 'duotone-effect', description: 'Recolour an image with two colours, for shadows and highlights. Presets or your own colours.', accepts: images },
  'posterize-image': { impl: 'posterize-image', description: 'Cut an image down to a few colour steps for a bold poster look.', accepts: images },
  'threshold-image': { impl: 'threshold-image', description: 'Turn every pixel pure black or white, with optional dithering. Good for scans and line art.', accepts: images },
  'emboss-effect': { impl: 'emboss-effect', description: 'Give an image a raised, stamped look, lit from any direction.', accepts: images },
  'edge-detection': { impl: 'edge-detection', description: 'Find the outlines in an image with Sobel or Laplacian edge detection.', accepts: images },
  'photo-to-pencil-sketch': { impl: 'photo-to-pencil-sketch', description: 'Turn a photo into a graphite or colour pencil drawing.', accepts: images, icon: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3' },
  'halftone-generator': { impl: 'halftone-generator', description: 'Make the dotted print look of newspapers and comics, in one ink or CMYK.', accepts: images },
  'pixelate-image': { impl: 'pixelate-image', description: 'Pixelate a whole image for a retro look, or just one area to hide faces and number plates.', accepts: images },
  'pixelate': { impl: 'pixelate-image', description: 'Pixelate a whole image, or drag over one area to hide it.', accepts: images },
  'colorize-image': { impl: 'colorize-image', description: 'Tint an image with a single colour while keeping its light and shade.', accepts: images },
  'vignette-effect': { impl: 'vignette-effect', description: 'Darken or lighten the edges of a photo to draw the eye to the middle.', accepts: images },
  'film-grain': { impl: 'film-grain', description: 'Add natural-looking film grain, in black and white or colour.', accepts: images },
  'blur-image': { impl: 'blur-image', description: 'Blur a whole image softly, or with a motion streak in any direction.', accepts: images },
  'sharpen-image': { impl: 'sharpen-image', description: 'Make a soft photo crisper with an adjustable unsharp mask.', accepts: images },
  'gamma-correction': { impl: 'gamma-correction', description: 'Brighten or darken the mid-tones of an image, for all colours or each one.', accepts: images },
  'hue-shift': { impl: 'hue-shift', description: 'Shift the colours of an image round the colour wheel, and adjust saturation and lightness.', accepts: images },
  'solarize-image': { impl: 'solarize-image', description: 'The darkroom solarize effect: bright parts flip to their negative.', accepts: images },
  'image-color-blindness': { impl: 'image-color-blindness', description: 'See an image as people with each type of colour blindness do, side by side, and save any view.', accepts: images, icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
};

export default tools;
