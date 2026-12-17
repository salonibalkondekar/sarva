import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const wave = 'M3 15c3-3 6-3 9 0s6 3 9 0M3 20h18M3 4h18v16';
const tile = 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z';
const grain = 'M4 4h16v16H4zM8 8h.01M12 9h.01M16 8h.01M9 12h.01M14 13h.01M8 16h.01M12 16h.01M16 16h.01';

const tools: Record<string, ReadyInfo> = {
  'background-generator': t('background-generator', 'Make website and wallpaper backgrounds from waves, peaks, blobs, rings, glow or bands in your colours. Save SVG or PNG at any size.', wave),
  'pattern-generator': t('pattern-generator', 'Seamless SVG pattern tiles: dots, honeycomb, waves, bricks, stars, confetti and more. Copy the CSS, or save the tile or a full picture.', tile),
  'noise-texture-generator': t('noise-texture-generator', 'Paint seamless textures like paper, concrete, marble, wood, clouds and film grain in your colours, and save them as PNG or WebP.', grain),
};

export default tools;
