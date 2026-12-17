import type { ReadyInfo } from '../ready.ts';

const images = {
  mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff', 'image/x-icon', 'image/svg+xml'],
  ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico', 'svg'],
};

const tools: Record<string, ReadyInfo> = {
  'image-compressor': { impl: 'image-compressor', description: 'Make images smaller with modern codecs: pick a quality or a target file size, keep the format or switch to WebP or AVIF.', accepts: images },
  'image-optimizer': { impl: 'image-optimizer', description: 'Tries JPG, WebP, AVIF and PNG for each image and keeps the smallest file that still looks the same.', accepts: images },
  'image-resizer': { impl: 'image-resizer', description: 'Resize images by pixels, percent or social media presets, with fit, fill or stretch.', accepts: images },
  'image-cropper': { impl: 'image-cropper', description: 'Crop a picture with a drag box, common ratios or exact pixel values.', accepts: images },
  'image-rotator': { impl: 'image-rotator', description: 'Rotate by 90° steps or any angle, and choose whether to show or crop the corners.', accepts: images },
  'image-flipper': { impl: 'image-flipper', description: 'Mirror images left to right, upside down, or both.', accepts: images },
  'circle-crop': { impl: 'circle-crop', description: 'Cut a round picture for profile photos, with an optional border and transparent corners.', accepts: images },
  'rounded-corners': { impl: 'rounded-corners', description: 'Round the corners of an image, all or just some, with transparent or coloured corners.', accepts: images },
  'image-border': { impl: 'image-border', description: 'Add a solid, double, gradient or Polaroid-style border, with padding, rounded corners and a shadow.', accepts: images },
  'resize-image-to-kb': { impl: 'resize-image-to-kb', description: 'Get an image under an exact file size such as 20, 50 or 100 KB, without guessing the quality.', accepts: images },
  'form-photo-resizer': { impl: 'form-photo-resizer', description: 'Resize a photo or signature to the size and KB limits of SSC, UPSC, IBPS, NEET, PAN or passport forms.', accepts: images, icon: 'M5 3h14v18H5zM9 8a3 3 0 1 0 6 0 3 3 0 0 0-6 0M7 18c1-3 9-3 10 0' },
  'upscale-image': { impl: 'upscale-image', description: 'Enlarge a picture 2× or 4× with an AI model that runs on your device, or a fast non-AI method.', accepts: images, icon: 'M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7' },
  'batch-resize-images': { impl: 'image-resizer', description: 'Resize many images at once to the same size, percent or preset, saved as a ZIP.', accepts: images },
  'batch-compress-images': { impl: 'image-compressor', description: 'Compress many images at once by quality or target size, saved as a ZIP.', accepts: images },
  'batch-rotate-images': { impl: 'batch-rotate-images', description: 'Rotate many images at once by 90°, 180°, 270° or any angle.', accepts: images },
  'batch-crop-images': { impl: 'batch-crop-images', description: 'Crop many images to the same ratio, centred or around the main subject.', accepts: images },
  'batch-transform-images': { impl: 'batch-transform-images', description: 'Rotate, flip, crop and resize many images in one go.', accepts: images },
};

export default tools;
