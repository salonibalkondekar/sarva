import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const drop = 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z';
const swatches = 'M4 4h6v16H4zM10 8l5.5-3.2 3 5.2L10 15M10 20h10v-6';
const grad = 'M4 4h16v16H4zM4 20L20 4';
const eye = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z';
const half = 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18';

const tools: Record<string, ReadyInfo> = {
  'color-picker': t('color-picker', 'Pick a colour and get it as HEX, RGB, HSL, HWB, OKLCH, Lab, Display P3 and CMYK. Sliders, shades, a screen eyedropper and picking from a picture.', drop),
  'palette-generator': t('palette-generator', 'Build a palette from one colour, a 50–950 scale, a random roll with locks, or the main colours of a picture. Copy it as CSS, Tailwind, SCSS or JSON.', swatches),
  'gradient-generator': t('gradient-generator', 'Linear, radial and conic gradients with any number of stops, smooth OKLab and OKLCH mixing, repeats, CSS or Tailwind code and a PNG.', grad),
  'mesh-gradient-generator': t('mesh-gradient-generator', 'Soft, blurry mesh gradients from colour points you drag around, with optional film grain. Copy the CSS or save a PNG.', grad),
  'contrast-checker': t('contrast-checker', 'Check text and background colours against WCAG AA and AAA and the newer APCA score, get the closest colour that passes, or test a whole palette at once.', half),
  'color-blindness-simulator': t('color-blindness-simulator', 'See a picture or a set of colours the way people with each kind of colour blindness do, and find colours that become hard to tell apart.', eye),
};

export default tools;
