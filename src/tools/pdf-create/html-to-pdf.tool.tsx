import MarkupTool from './MarkupTool.tsx';

const toHtml = (src: string) => src;

export default function HtmlToPdf() {
  return (
    <MarkupTool
      kind="html"
      toHtml={toHtml}
      accept=".html,.htm,.xhtml,text/html"
      isFile={(f) => /\.(html?|xhtml)$/i.test(f.name) || f.type === 'text/html'}
      placeholder={'<h1>Title</h1>\n<p>Paste HTML here, or drop an .html file. Headings, lists, tables, links and pictures inside the file become a PDF with real text.</p>'}
    />
  );
}
