import type { ReadyInfo } from '../ready.ts';

const pdf = { mime: ['application/pdf'], ext: ['pdf'] };
const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: pdf, icon });

// Tools from the "View and inspect" group. Each one reads the PDF on this device only.
const all: Record<string, ReadyInfo> = {
  'pdf-viewer': t('pdf-viewer', 'Read a PDF in your browser: zoom, jump to a page, search the text and copy from it.', 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'),
  'pdf-presentation-mode': t('pdf-presentation-mode', 'Show a PDF full screen, one page at a time, like slides. Arrow keys, a timer and a black screen key.', 'M3 4h18v12H3zM8 20h8M12 16v4'),
  'compare-pdfs': t('compare-pdfs', 'Put two PDFs side by side and see what changed: highlighted visual differences and a word-by-word text comparison.', 'M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M12 2v20'),
  'pdf-metadata': t('pdf-metadata', 'See and edit a PDF’s title, author, subject, keywords and dates, then save a copy.'),
  'remove-pdf-metadata': t('remove-pdf-metadata', 'Strip the hidden details from a PDF: author, software, dates, XMP data, document ID and thumbnails.'),
  'pdf-size-analyzer': t('pdf-size-analyzer', 'Find out what makes a PDF big: images, fonts, page content or attachments, with the largest parts listed.'),
  'pdf-structure-inspector': t('pdf-structure-inspector', 'Browse the objects inside a PDF: the catalog, pages, dictionaries and streams, with decoded stream previews.'),
  'pdf-page-counter': t('pdf-page-counter', 'Count the pages of many PDFs at once and get a total. Export the list as CSV.'),
  'pdf-page-size-and-orientation': t('pdf-page-size-and-orientation', 'See every page’s size in mm, inches and points, its paper name, orientation and rotation.'),
  'pdf-version-checker': t('pdf-version-checker', 'Check a PDF’s version and features: encryption, tagging, PDF/A claims, object streams and later edits.'),
  'pdf-font-inspector': t('pdf-font-inspector', 'List the fonts in a PDF, page by page, and see which are embedded, subset or missing.'),
  'pdf-attachment-extractor': t('pdf-attachment-extractor', 'Find files attached inside a PDF and save them, one by one or all together as a ZIP.'),
  'pdf-color-space-inspector': t('pdf-color-space-inspector', 'See which colour spaces a PDF uses (RGB, CMYK, grey, spot colours, ICC profiles) before you print.'),
  'pdf-word-counter': t('pdf-word-counter', 'Count words, characters and lines in a PDF, page by page, with reading time and the most used words.'),
};

// Only tools whose code exists are listed as ready.
const built = new Set(Object.keys(import.meta.glob('../../tools/pdf-inspect/*.tool.tsx')).map((p) => p.split('/').pop()!.replace('.tool.tsx', '')));
const tools: Record<string, ReadyInfo> = Object.fromEntries(Object.entries(all).filter(([, v]) => built.has(v.impl)));

export default tools;
