import type { Tool } from './types.ts';

export const toolInfo: Record<Tool, { label: string; d: string; key?: string }> = {
  select: { label: 'Select and move', d: 'M5 3l14 8-6 2-2 6z', key: 'v' },
  text: { label: 'Text', d: 'M5 7V4h14v3M12 4v16M9 20h6', key: 't' },
  image: { label: 'Image', d: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', key: 'i' },
  rect: { label: 'Rectangle', d: 'M4 6h16v12H4z', key: 'r' },
  ellipse: { label: 'Ellipse', d: 'M12 5c4.4 0 8 3.1 8 7s-3.6 7-8 7-8-3.1-8-7 3.6-7 8-7z', key: 'o' },
  line: { label: 'Line', d: 'M5 19L19 5', key: 'l' },
  arrow: { label: 'Arrow', d: 'M5 19L19 5M10 5h9v9', key: 'a' },
  pen: { label: 'Draw', d: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', key: 'p' },
  highlight: { label: 'Highlight', d: 'M9 11l-5 5v4h4l5-5M9 11l6-6 4 4-6 6M9 11l4 4', key: 'h' },
  underline: { label: 'Underline', d: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14', key: 'u' },
  strike: { label: 'Strike out', d: 'M4 12h16M16 7c-.8-1.4-2.2-2-4-2-2.4 0-4 1.2-4 3M8 17c.8 1.4 2.3 2 4 2 2.4 0 4-1.2 4-3' , key: 's' },
  whiteout: { label: 'Whiteout', d: 'M8 20h12M4 15l9-9 6 6-7 7H8z', key: 'w' },
  note: { label: 'Sticky note', d: 'M5 4h14v11l-5 5H5zM14 20v-5h5', key: 'n' },
  redact: { label: 'Redact area', d: 'M4 7h16v10H4zM7 10h10v4H7z', key: 'x' },
};
