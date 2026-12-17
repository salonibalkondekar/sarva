import type { ReadyInfo } from '../ready.ts';

const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff', 'image/x-icon', 'image/vnd.microsoft.icon', 'image/svg+xml'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico', 'svg'],
};

const conv = (description: string): ReadyInfo => ({ impl: 'image-converter', description, accepts: images, icon: 'M4 7h11M11 3l4 4-4 4M20 17H9M13 13l-4 4 4 4' });

const tools: Record<string, ReadyInfo> = {
  'jpg-to-png': conv('Turn JPG photos into PNG images, one or many at once. Nothing is uploaded.'),
  'png-to-jpg': conv('Turn PNG images into smaller JPG files, with a background colour for see-through parts.'),
  'jpg-to-webp': conv('Turn JPG photos into WebP, which is usually much smaller for the same look.'),
  'png-to-webp': conv('Turn PNG images into WebP and keep their transparency.'),
  'webp-to-jpg': conv('Turn WebP images into JPG so any app can open them.'),
  'webp-to-png': conv('Turn WebP images into PNG, keeping transparency.'),
  'avif-to-jpg': conv('Turn AVIF images into JPG so any app can open them.'),
  'avif-to-png': conv('Turn AVIF images into PNG, keeping transparency.'),
  'bmp-to-png': conv('Turn bulky BMP images into PNG, with no loss in quality.'),
  'gif-to-png': conv('Turn GIF images into PNG. Animated GIFs give their first frame.'),
  'image-to-ico': conv('Make a Windows or website .ico icon from any image, with all the sizes you need inside.'),
  'heic-to-jpg': conv('Turn iPhone HEIC photos into JPG, in any browser. Nothing is uploaded.'),
  'heic-to-png': conv('Turn iPhone HEIC photos into PNG, in any browser.'),
  'tiff-to-jpg': conv('Turn TIFF scans and images into JPG.'),
  'image-to-base64': { impl: 'image-to-base64', description: 'Get the Base64 code of an image as a data URI, HTML, CSS, Markdown or JSON. Or paste Base64 to see the picture.', accepts: images, icon: 'M8 6l-5 6 5 6M16 6l5 6-5 6M13 4l-2 16' },
  'image-to-ascii-art': { impl: 'image-to-ascii-art', description: 'Turn a picture into art made of letters and symbols. Copy it, or save it as text, a web page or a picture.', accepts: images, icon: 'M4 6h16M4 10h10M4 14h16M4 18h8' },
  'batch-convert-images': conv('Convert many images at once to JPG, PNG, WebP, AVIF, GIF, BMP, ICO or TIFF, saved in one ZIP.'),
  'image-converter': {
    impl: 'image-converter',
    icon: 'M4 7h11M11 3l4 4-4 4M20 17H9M13 13l-4 4 4 4',
    description: 'Convert images between JPG, PNG, WebP, AVIF, GIF, BMP, ICO and TIFF. Reads iPhone HEIC photos too, and keeps GIF animations.',
    accepts: images,
  },
};

export default tools;
