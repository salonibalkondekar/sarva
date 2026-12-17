import type { ReadyInfo } from '../ready.ts';

const tools: Record<string, ReadyInfo> = {
  'images-to-pdf': {
    impl: 'images-to-pdf',
    icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M8.5 17l2.5-3 2 2 1.5-1.5L16 17zM10 11.5h.01',
    description:
      'Turn photos, scans and screenshots into one PDF. Put them in order, pick a page size, and download. Nothing is uploaded.',
    accepts: {
      mime: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif'],
      ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'],
    },
    steps: [
      'Add your images: drop them on the box, choose files, or paste from the clipboard.',
      'Drag the pictures into the order you want. Rotate or remove any of them.',
      'Pick the page size, margin and quality in Page setup.',
      'Press Create PDF. The file downloads straight away.',
    ],
    notes: [
      'JPG and PNG files go into the PDF untouched at Original quality, so nothing is lost.',
      'Animated GIFs use the first frame only.',
      'HEIC photos from iPhones work in Safari. Support in other browsers is coming with the image converter.',
    ],
    faq: [
      {
        q: 'Are my images uploaded anywhere?',
        a: 'No. The PDF is built by your browser on this device. You can turn off your internet after the page loads and it still works.',
      },
      {
        q: 'Is there a limit on the number of images?',
        a: 'There is no fixed limit. Very large batches depend on how much memory your device has; a few hundred phone photos is fine on most laptops.',
      },
      {
        q: 'How do I make the PDF smaller?',
        a: 'Choose Balanced or Small file under Quality. Sarva then shrinks and recompresses each picture before adding it.',
      },
    ],
  },
  'text-to-pdf': {
    impl: 'text-to-pdf',
    icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 12h6M9 15h6M9 18h4',
    description: 'Type, paste or drop text files and save them as a clean PDF with real, selectable text.',
    accepts: { mime: ['text/plain'], ext: ['txt', 'text', 'log'] },
  },
  'markdown-to-pdf': {
    impl: 'markdown-to-pdf',
    icon: 'M3 6h18v12H3zM6 15V9l2.5 3L11 9v6M16 9v6M14 13l2 2 2-2',
    description: 'Write or drop Markdown, see it as you type, and save a tidy PDF with headings, tables and code.',
    accepts: { mime: ['text/markdown'], ext: ['md', 'markdown'] },
  },
  'html-to-pdf': {
    impl: 'html-to-pdf',
    icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M10 12l-2 2 2 2M14 12l2 2-2 2',
    description: 'Turn an HTML page or snippet into a PDF with real text, links and tables. Nothing is fetched from the web.',
    accepts: { mime: ['text/html'], ext: ['html', 'htm'] },
  },
  'word-to-pdf': {
    impl: 'word-to-pdf',
    icon: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M8 11l1.5 6 2.5-5 2.5 5 1.5-6',
    description: 'Make a real PDF file from a Word document (.docx, or the text of an old .doc), with a preview of every page.',
    accepts: { mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'], ext: ['docx', 'doc'] },
  },
  'powerpoint-to-pdf': {
    impl: 'powerpoint-to-pdf',
    icon: 'M3 4h18v12H3zM12 16v4M8 20h8M7 12V8h3a2 2 0 0 1 0 4z',
    description: 'Turn PowerPoint slides (.pptx) into a PDF, one page per slide, with text you can select and search.',
    accepts: { mime: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'], ext: ['pptx', 'ppsx'] },
  },
  'excel-to-pdf': {
    impl: 'excel-to-pdf',
    icon: 'M4 4h16v16H4zM4 9h16M4 14h16M9 4v16M15 4v16',
    description: 'Print spreadsheets (.xlsx, .xls, .ods, .csv) to a neat PDF: pick sheets, fit to the page, repeat the header row.',
    accepts: { mime: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv'], ext: ['xlsx', 'xls', 'ods', 'csv'] },
  },
};

export default tools;
