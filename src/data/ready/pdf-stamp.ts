import type { ReadyInfo } from '../ready.ts';

const pdf = { mime: ['application/pdf'], ext: ['pdf'] };
const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: pdf, icon });

const tools: Record<string, ReadyInfo> = {
  'pdf-watermark': t('pdf-watermark', 'Stamp text or a logo on PDF pages: once or tiled, any angle, see-through, over or behind the content. Nothing is uploaded.', 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M8 16l8-6'),
  'pdf-page-numbers': t('pdf-page-numbers', 'Number the pages of a PDF in the style and corner you choose, with a live preview.', 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M11 17h2'),
  'pdf-header-and-footer': t('pdf-header-and-footer', 'Add a header and footer to every page, with page numbers, date, file name or title.'),
  'add-date-to-pdf': t('add-date-to-pdf', "Stamp today's date, or any date, on PDF pages in the format you like."),
  'pdf-bates-numbering': t('pdf-bates-numbering', 'Add Bates numbers like ABC000001 to one or many PDFs, numbered on from file to file.'),
  'flatten-pdf-form': t('flatten-pdf-form', 'Lock the answers in a filled PDF form so they can no longer be changed, or flatten whole pages.'),
  'fill-pdf-form': t('fill-pdf-form', 'Fill in the fields of a PDF form here in your browser and save a filled copy, optionally flattened.'),
};

export default tools;
