import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const space = 'M4 4v16M20 4v16M8 12h8M8 12l2-2M8 12l2 2M16 12l-2-2M16 12l-2 2';
const units = 'M4 7h9M10 4l3 3-3 3M20 17h-9M14 14l-3 3 3 3';
const screen = 'M3 5h18v12H3zM8 21h8M12 17v4';
const grid = 'M4 4h16v16H4zM9 4v16M15 4v16M4 9h16M4 15h16';
const spiral = 'M4 6h16v12H4zM14 6v12M14 12h6M17 12v6';

const tools: Record<string, ReadyInfo> = {
  'spacing-calculator': t('spacing-calculator', 'Build a spacing scale by adding, by a ratio or by Fibonacci, fixed or growing with the screen. Copy it as CSS, Tailwind, SCSS or JSON.', space),
  'px-to-rem': t('px-to-rem', 'Convert between px, rem, em, %, pt and vw with your own root size, or change every px in a whole stylesheet to rem at once.', units),
  'viewport-unit-calculator': t('viewport-unit-calculator', 'Turn vw, vh, vmin, vmax and the newer svh, lvh and dvh into pixels on phones, tablets and desktops, and back again.', screen),
  '8px-grid-calculator': t('8px-grid-calculator', 'Round sizes to an 8px (or 4px) grid, and work out column widths for a page so everything lands on the grid.', grid),
  'golden-ratio-calculator': t('golden-ratio-calculator', 'Split or grow any length by the golden ratio, and work out a golden line height and line width for your text.', spiral),
};

export default tools;
