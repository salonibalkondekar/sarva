import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const box = 'M5 5h12v12H5zM9 19h10V9';
const text = 'M5 6h12M11 6v12M8 18h6';
const corner = 'M4 20V12a8 8 0 0 1 8-8h8';
const layers = 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5';
const button = 'M3 8h18v8H3zM8 12h8';
const blob = 'M12 3c5 0 8 3 8 7.5S17 21 11.5 21 4 17 4 12s3-9 8-9z';
const grain = 'M5 5h.01M9 7h.01M14 5h.01M18 8h.01M6 11h.01M11 12h.01M16 12h.01M7 16h.01M12 17h.01M17 16h.01M9 20h.01M15 20h.01';
const grid = 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16';
const ruler = 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2';

const tools: Record<string, ReadyInfo> = {
  'css-shadow-generator': t('css-shadow-generator', 'Build box shadows layer by layer, or let smooth light make a soft, realistic one. Copy the CSS or a Tailwind class.', box),
  'text-shadow-generator': t('text-shadow-generator', 'Layered text shadows with ready looks like glow, neon, 3D and outline. Try them on your own words and copy the CSS.', text),
  'border-radius-generator': t('border-radius-generator', 'Round each corner the same or differently, in px or %, with oval corners for blob shapes. Copy the shortest CSS or a Tailwind class.', corner),
  'glassmorphism-generator': t('glassmorphism-generator', 'Frosted-glass cards with blur, tint and a soft edge, shown over colourful backgrounds or your own picture. Copy the CSS or Tailwind.', layers),
  'neumorphism-generator': t('neumorphism-generator', 'Soft UI shapes that look pressed into or raised from the page: pick the colour, light direction and shape, and copy the CSS.', box),
  'neo-brutalism-generator': t('neo-brutalism-generator', 'Thick borders, flat colour and hard shadows that press in or lift on hover. Copy the CSS with the hover and pressed states.', box),
  'css-button-generator': t('css-button-generator', 'Design a button with solid, gradient or outline fill, then copy CSS that includes hover, keyboard focus, pressed and disabled states.', button),
  'css-blob-generator': t('css-blob-generator', 'Random smooth blob shapes as an SVG path or pure CSS, with gradients and an optional slow shape-changing animation.', blob),
  'css-noise-generator': t('css-noise-generator', 'Film-grain and noise backgrounds in pure CSS, mixed over any colour. Copy the CSS or save the tile as SVG or PNG.', grain),
  'css-pattern-generator': t('css-pattern-generator', 'Stripes, grids, dots, checks, zigzags, waves and more, made only with CSS gradients. Pick colours and sizes and copy the CSS.', grid),
  'clamp-generator': t('clamp-generator', 'Write a CSS clamp() that grows text or spacing smoothly between two screen widths, with a live preview and a size table.', ruler),
};

export default tools;
