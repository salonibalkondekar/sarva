import type { ReadyInfo } from '../ready.ts';

const md = { mime: ['text/markdown', 'text/plain'], ext: ['md', 'markdown', 'txt'] };
const html = { mime: ['text/html'], ext: ['html', 'htm'] };
const t = (impl: string, description: string, icon: string, accepts: ReadyInfo['accepts'] = md): ReadyInfo => ({ impl, description, accepts, icon });
const MD_ICON = 'M3 6h18v12H3zM6 15V9l2.5 3L11 9v6M15 9v6M13 13l2 2 2-2';

const tools: Record<string, ReadyInfo> = {
  'markdown-editor': t('markdown-editor', 'Write Markdown with a formatting toolbar and a live preview side by side. Save as .md or a styled web page, or print.', MD_ICON),
  'markdown-preview': t('markdown-editor', 'See a Markdown file formatted the way GitHub shows it: tables, task lists and code. Print it or copy the HTML.', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'),
  'latex-editor': t('latex-editor', 'Write LaTeX and see it typeset as you type: maths, sections, lists, tables and references. No 130 MB download, nothing uploaded.', 'M4 7V5h9v2M8.5 5v14M6 19h5M14 12l6 7M20 12l-6 7', { mime: ['application/x-tex', 'text/plain'], ext: ['tex', 'txt'] }),
  'markdown-to-html': t('markdown-to-html', 'Turn Markdown into clean HTML to paste into a site or email, or a whole styled web page, with a live preview.', 'M16 18l6-6-6-6M8 6l-6 6 6 6'),
  'html-to-markdown': t('html-to-markdown', 'Turn HTML or a saved web page into tidy Markdown, with tables, code blocks and links kept.', 'M8 6l-6 6 6 6M16 18l6-6-6-6M12 4v16', html),
  'markdown-toc-generator': t('markdown-toc-generator', 'Make a linked table of contents from the headings of a Markdown file, or put one straight into the document.', 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'),
  'markdown-link-extractor': t('markdown-link-extractor', 'List every link and picture in a Markdown file with its line number, as a list, Markdown or CSV.', 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'),
  'markdown-formatter': t('markdown-formatter', 'Tidy Markdown: line up tables, fix list numbers and spacing, and wrap or unwrap long lines.', 'M4 6h16M4 12h10M4 18h16M18 9l3 3-3 3'),
  'markdown-diff': t('markdown-diff', 'Compare two versions of a Markdown document, line by line with changed words marked, and see both formatted.', 'M12 3v18M5 8h4M7 6v4M15 16h4'),
};

export default tools;
