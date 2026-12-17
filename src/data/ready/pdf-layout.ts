import type { ReadyInfo } from '../ready.ts';

const pdf = { mime: ['application/pdf'], ext: ['pdf'] };
const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: pdf, icon });

const tools: Record<string, ReadyInfo> = {
  'crop-pdf': t('crop-pdf', 'Trim the edges of PDF pages: drag a frame, type exact margins, or cut white space automatically.', 'M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2'),
  'resize-pdf-pages': t('resize-pdf-pages', 'Change every page to A4, Letter or any size, with the content scaled to fit.'),
  'add-margins-to-pdf': t('add-margins-to-pdf', 'Add space round every page for binding, notes or printing, by growing the page or shrinking the content.'),
  'n-up-pdf': t('n-up-pdf', 'Put 2, 4, 6, 8, 9 or 16 pages on each sheet to save paper.', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
  'pdf-booklet-maker': t('pdf-booklet-maker', 'Arrange pages so the printed sheets fold into a booklet, with blank pages added where needed.', 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14'),
  'compress-pdf': t('compress-pdf', 'Make a PDF smaller by shrinking its pictures. Text stays sharp and selectable. Nothing is uploaded.', 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7'),
};

export default tools;
