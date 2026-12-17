import type { ReadyInfo } from '../ready.ts';

const images = { mime: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic'], ext: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic'] };

const tools: Record<string, ReadyInfo> = {
  'file-size-analyzer': { impl: 'file-size-analyzer', description: 'See what takes up space: totals by kind, extension or folder, the biggest files, and how sizes spread out.', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  'folder-overview': { impl: 'folder-overview', description: 'Drop a folder to see every sub-folder with its size and file count, biggest first. Save it as a text tree, list or JSON.', icon: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 12h8M8 15h5' },
  'batch-rename': { impl: 'batch-rename', description: 'Rename many files at once with numbers, dates, find and replace and capitals. Every new name is shown before you save.', icon: 'M4 7h10M4 12h7M4 17h10M17 5l3 3-7 7h-3v-3z' },
  'duplicate-file-finder': { impl: 'duplicate-file-finder', description: 'Find exact copies even when their names differ, and photos that look alike. Choose which to keep and save the rest as a ZIP.', icon: 'M8 8h11v11H8zM5 16V5h11' },
  'batch-image-processor': { impl: 'batch-image-processor', description: 'Resize, watermark, rename and convert many images in one go, saved as a ZIP.', accepts: images, icon: 'M4 5h12v12H4zM8 21h12V9M4 13l3-3 4 4' },
};

export default tools;
