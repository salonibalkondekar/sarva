import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon, accepts: { mime: ['image/svg+xml'], ext: ['svg', 'svgz'] } });
const pen = 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3';
const shrink = 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7';
const pic = 'M4 5h16v14H4zM4 16l4-4 4 4 3-3 5 5M15 9h.01';
const lens = 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4';

const tools: Record<string, ReadyInfo> = {
  'svg-viewer': t('svg-viewer', 'Open SVG files or paste code to see the picture, zoom in, change the backdrop and edit the code with a live preview.', pen),
  'svg-optimizer': t('svg-optimizer', 'Make SVG files smaller with SVGO, one or many at once, and check that each one still looks the same. Save them or copy the code.', shrink),
  'svg-to-png': t('svg-to-png', 'Turn SVG files into PNG, WebP or JPG at any size, or a full set of icon sizes, with a see-through or coloured background.', pic),
  'svg-inspector': t('svg-inspector', 'Look inside an SVG: its size and viewBox, colours (and change them), parts, fonts, IDs and anything unsafe like scripts or outside links.', lens),
};

export default tools;
