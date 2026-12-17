import type { ReadyInfo } from '../ready.ts';

const pdf = { mime: ['application/pdf'], ext: ['pdf'] };
const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: pdf, icon });

const tools: Record<string, ReadyInfo> = {
  'merge-pdf': t('merge-pdf', 'Combine several PDFs into one, in the order you choose, with only the pages you want.', 'M8 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h3M16 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M9 12h6M12 9l3 3-3 3'),
  'split-pdf': t('split-pdf', 'Cut a PDF into smaller files: every page, every few pages, equal parts or your own ranges. Nothing is uploaded.', 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M5 12h14'),
  'extract-pdf-pages': t('extract-pdf-pages', 'Pick pages from a PDF and save them as a new PDF, or one PDF per page.'),
  'delete-pdf-pages': t('delete-pdf-pages', 'Click the pages you do not want and save the rest as a new PDF.'),
  'remove-pdf-page-range': t('remove-pdf-page-range', 'Remove a run of pages, from one page number to another, in one step.'),
  'reorder-pdf-pages': t('reorder-pdf-pages', 'Drag the pages of a PDF into a new order and save it.'),
  'rotate-pdf': t('rotate-pdf', 'Turn all pages or just the sideways ones, left, right or upside down. Saves a new PDF.', 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7'),
  'duplicate-pdf-pages': t('duplicate-pdf-pages', 'Repeat chosen pages as many times as you need, after each page or at the end.'),
  'reverse-pdf-pages': t('reverse-pdf-pages', 'Flip the page order so the last page comes first.'),
  'pdf-odd-even-pages': t('pdf-odd-even-pages', 'Pull out the odd pages, the even pages, or both as two files.'),
  'pdf-organizer': t('pdf-organizer', 'Reorder, turn, delete and duplicate pages, add blank pages and combine files, all in one view.'),
  'pdf-interleave': t('pdf-interleave', 'Combine separately scanned front and back sides into one PDF in the right order.'),
};

export default tools;
