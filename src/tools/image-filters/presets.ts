// Named looks for Image Filters (gentle colour grades) and Image Effects (stronger styles).
import * as fx from './fx.ts';

type Src = CanvasImageSource & { width: number; height: number };

export interface Preset {
  id: string;
  label: string;
  /** Draws the look at full strength; `scale` is preview ÷ full size. */
  run: (src: Src, scale: number) => OffscreenCanvas;
}

const px = (fn: (img: fx.Img, scale: number) => fx.Img | void): Preset['run'] => (src, scale) => fx.apply(src, (img) => fn(img, scale));

export const FILTERS: Preset[] = [
  { id: 'warm', label: 'Warm', run: px((i) => fx.adjust(i, { warmth: 45, saturation: 10 })) },
  { id: 'cool', label: 'Cool', run: px((i) => fx.adjust(i, { warmth: -45, tint: -5 })) },
  { id: 'vivid', label: 'Vivid', run: px((i) => fx.adjust(i, { saturation: 45, contrast: 15 })) },
  { id: 'vintage', label: 'Vintage', run: px((i) => { fx.sepia(i, 0.45); fx.adjust(i, { fade: 25, contrast: -10, warmth: 15 }); }) },
  { id: 'fade', label: 'Fade', run: px((i) => fx.adjust(i, { fade: 40, saturation: -25, contrast: -15 })) },
  { id: 'matte', label: 'Matte', run: px((i) => fx.adjust(i, { fade: 30, contrast: 10, saturation: -10 })) },
  { id: 'noir', label: 'Noir', run: px((i) => { fx.grayscale(i); fx.adjust(i, { contrast: 45, brightness: -5 }); }) },
  { id: 'mono', label: 'Mono', run: px((i) => fx.grayscale(i)) },
  { id: 'sepia', label: 'Sepia', run: px((i) => fx.sepia(i)) },
  { id: 'chrome', label: 'Chrome', run: px((i) => fx.adjust(i, { contrast: 25, saturation: 20, exposure: 8 })) },
  { id: 'golden', label: 'Golden hour', run: px((i) => fx.adjust(i, { warmth: 60, tint: 10, fade: 10, exposure: 5 })) },
  { id: 'lush', label: 'Lush', run: px((i) => fx.adjust(i, { saturation: 30, tint: -20, contrast: 10 })) },
  { id: 'dramatic', label: 'Dramatic', run: px((i) => { fx.adjust(i, { contrast: 40, saturation: -20 }); fx.vignette(i, 55, 40, 60); }) },
  { id: 'soft', label: 'Soft', run: px((i, s) => { const o = fx.copy(i); fx.gaussianBlur(i, 6 * s); fx.mix(o, i, 0.4); fx.adjust(i, { brightness: 6, contrast: -10 }); }) },
  { id: 'cinema', label: 'Cinema', run: px((i) => { fx.adjust(i, { contrast: 20, saturation: -10 }); fx.duotoneBlend(i, '#0d3b4a', '#ffb070', 0.35); }) },
  { id: 'lomo', label: 'Lomo', run: px((i) => { fx.adjust(i, { saturation: 35, contrast: 30 }); fx.vignette(i, 80, 30, 55); }) },
];

export const EFFECTS: Preset[] = [
  { id: 'sketch', label: 'Pencil sketch', run: px((i, s) => fx.pencil(i, 12 * s, 20, false)) },
  { id: 'colour-sketch', label: 'Colour pencil', run: px((i, s) => fx.pencil(i, 12 * s, 10, true)) },
  { id: 'halftone', label: 'Halftone', run: (src, s) => fx.halftone(src, Math.max(3, 10 * s), 0, 'circle', 'mono') },
  { id: 'cmyk', label: 'Comic dots', run: (src, s) => fx.halftone(src, Math.max(3, 9 * s), 0, 'circle', 'cmyk') },
  { id: 'pixel', label: 'Pixel', run: px((i, s) => fx.pixelate(i, Math.max(2, 16 * s))) },
  { id: 'emboss', label: 'Emboss', run: px((i) => fx.emboss(i, 60, 135, true)) },
  { id: 'edges', label: 'Outlines', run: px((i) => fx.edges(i, 'sobel', 1.2, true)) },
  { id: 'neon', label: 'Neon edges', run: px((i) => fx.edges(i, 'sobel', 2, false, true)) },
  { id: 'glitch', label: 'RGB split', run: px((i, s) => fx.rgbSplit(i, Math.max(1, 8 * s), 0)) },
  { id: 'poster', label: 'Posterize', run: px((i) => fx.posterize(i, 4)) },
  { id: 'duotone', label: 'Duotone', run: px((i) => fx.duotone(i, '#1e1b4b', '#f472b6')) },
  { id: 'solarize', label: 'Solarize', run: px((i) => fx.solarize(i, 128)) },
  { id: 'threshold', label: 'Ink', run: px((i) => fx.threshold(i, 128, 'floyd')) },
  { id: 'invert', label: 'Negative', run: px((i) => fx.invert(i)) },
  { id: 'thermal', label: 'Thermal', run: px((i) => fx.gradientMap(i, ['#000033', '#5a00a0', '#e0005a', '#ff9a00', '#ffff66'])) },
  { id: 'dream', label: 'Dream glow', run: px((i, s) => { const o = fx.copy(i); fx.gaussianBlur(i, 14 * s); fx.screen(i, o); }) },
];

/** Runs a preset and blends it with the original by intensity (0–100). */
export function runPreset(p: Preset, src: Src, scale: number, intensity: number): OffscreenCanvas {
  const out = p.run(src, scale);
  if (intensity >= 100) return out;
  const orig = fx.readPixels(src);
  const res = fx.readPixels(out);
  return fx.toCanvasFrom(fx.mix(orig, res, intensity / 100));
}
