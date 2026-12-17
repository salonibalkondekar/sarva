import type { ReadyInfo } from '../ready.ts';

const pdf = { mime: ['application/pdf'], ext: ['pdf'] };
const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: pdf, icon });

const tools: Record<string, ReadyInfo> = {
  'pdf-editor': t('pdf-editor', 'Add text, images, shapes and lines to a PDF, or white out what you want gone. The original pages stay sharp and searchable.', 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3'),
  'pdf-studio': t('pdf-studio', 'Edit, mark up and rearrange a PDF in one place: text, pictures, highlights, comments, and page order.', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM15 15l5 5M13 17.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0'),
  'pdf-annotator': t('pdf-annotator', 'Highlight, underline, strike out, draw and leave comments on a PDF. Comments are real PDF notes that other readers can open.', 'M9 11l-5 5v4h4l5-5M9 11l6-6 4 4-6 6M9 11l4 4'),
  'sign-pdf': t('sign-pdf', 'Draw, type or upload your signature and place it on a PDF, with the date and initials if you need them.', 'M3 17c3 0 4-6 6-6s1 6 3 6 3-3 4-3 2 2 5 2M3 21h18'),
  'redact-pdf': t('redact-pdf', 'Black out text and areas for good. Search for words, emails or phone numbers, and the hidden text is removed from the file, not just covered.', 'M4 7h16v10H4zM7 10h10v4H7z'),
};

export default tools;
