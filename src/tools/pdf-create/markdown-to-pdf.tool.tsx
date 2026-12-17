import { Marked } from 'marked';
import MarkupTool from './MarkupTool.tsx';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Raw HTML inside the Markdown is shown as text, never run.
const md = new Marked({ gfm: true, breaks: false });
md.use({ renderer: { html: ({ text }: { text: string }) => esc(text) } });
const toHtml = (src: string) => md.parse(src, { async: false }) as string;

export default function MarkdownToPdf() {
  return (
    <MarkupTool
      kind="markdown"
      toHtml={toHtml}
      accept=".md,.markdown,.mdown,.txt,text/markdown"
      isFile={(f) => /\.(md|markdown|mdown|mkd|txt)$/i.test(f.name) || f.type === 'text/markdown'}
      placeholder={'# Title\n\nWrite or paste **Markdown** here, or drop a .md file.\n\n- Lists, tables and code blocks work\n- [ ] Task lists too'}
    />
  );
}
