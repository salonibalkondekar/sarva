import type { ReadyInfo } from '../ready.ts';

const pdf = { mime: ['application/pdf'], ext: ['pdf'] };
const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: pdf, icon });
const IMG = 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01';

const tools: Record<string, ReadyInfo> = {
  'pdf-to-images': t('pdf-to-images', 'Turn PDF pages into JPG, PNG or WebP pictures at the resolution you choose. Nothing is uploaded.', IMG),
  'pdf-to-jpg': t('pdf-to-images', 'Save each PDF page as a JPG picture, at screen or print resolution.', IMG),
  'pdf-to-png': t('pdf-to-images', 'Save each PDF page as a sharp PNG picture.', IMG),
  'pdf-to-webp': t('pdf-to-images', 'Save each PDF page as a small WebP picture.', IMG),
  'pdf-screenshot': t('pdf-screenshot', 'Capture a whole PDF page or just the part you mark, as a PNG or straight to the clipboard.', 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M9 9h6v6H9z'),
  'extract-pdf-images': t('extract-pdf-images', 'Take the pictures out of a PDF. JPEG photos come out exactly as stored, with no quality lost.', IMG),
  'pdf-to-text': t('pdf-to-text', 'Get the text out of a PDF to copy or save as a .txt file.', 'M5 5h14M5 9h14M5 13h10M5 17h12'),
  'pdf-to-html': t('pdf-to-html', 'Turn a PDF into one web page: flowing text that fits any screen, or the original layout.', 'M8 8l-4 4 4 4M16 8l4 4-4 4M13 6l-2 12'),
  'pdf-to-word': t('pdf-to-word', 'Turn a PDF into a Word .docx file with editable headings and paragraphs, or an exact-look copy.'),
  'pdf-to-excel': t('pdf-to-excel', 'Turn tables in a PDF into an Excel .xlsx or CSV file, split into rows and columns.', 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14'),
  'pdf-to-powerpoint': t('pdf-to-powerpoint', 'Turn each PDF page into a slide in a PowerPoint .pptx file, with the page text in the speaker notes.', 'M4 5h16v11H4zM12 16v4M8 20h8'),
  'ocr-pdf': t('ocr-pdf', 'Make a scanned PDF searchable: Sarva reads the words on each page and adds selectable text. English for now.', 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 9h8M8 12h8M8 15h5'),
};

export default tools;
