import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { canvasToBlob, renderPage } from '../../lib/pdfjs.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { bodySizeOf, escapeXml, linesOf, paragraphs } from './text-extract.ts';

interface S {
  mode: 'flow' | 'layout';
  background: boolean;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

export async function buildHtml(pdf: LoadedPdf, pages: number[], s: S, progress: (m: string) => void): Promise<string> {
  const title = esc(pdf.name);
  const body: string[] = [];
  if (s.mode === 'flow') {
    const all = [];
    for (const i of pages) all.push(await linesOf(pdf.doc, i + 1));
    const bodySize = bodySizeOf(all.flat());
    all.forEach((lines, k) => {
      body.push(`<section class="page" id="page-${pages[k] + 1}">`);
      for (const p of paragraphs(lines, bodySize)) {
        const t = esc(p.text);
        if (p.level) body.push(`<h${p.level}>${t}</h${p.level}>`);
        else body.push(p.bold ? `<p><strong>${t}</strong></p>` : `<p>${t}</p>`);
      }
      body.push('</section>');
    });
    const css = 'body{font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}h1,h2,h3{line-height:1.25}section.page+section.page{border-top:1px solid #ddd;margin-top:2rem;padding-top:1rem}';
    return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n<style>${css}</style>\n</head>\n<body>\n${body.join('\n')}\n</body>\n</html>\n`;
  }
  for (const [k, i] of pages.entries()) {
    progress(`Laying out page ${i + 1} (${k + 1} of ${pages.length})…`);
    const page = await pdf.doc.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    let bg = '';
    if (s.background) {
      const c = await renderPage(pdf.doc, i + 1, { scale: 1.5, annotations: false });
      bg = ` style="width:${vp.width.toFixed(1)}pt;height:${vp.height.toFixed(1)}pt;background-image:url(${await blobToDataUrl(await canvasToBlob(c, 'image/jpeg', 0.8))})"`;
    } else bg = ` style="width:${vp.width.toFixed(1)}pt;height:${vp.height.toFixed(1)}pt"`;
    const spans = (await linesOf(pdf.doc, i + 1, true)).map(
      (l) => `<span style="left:${l.x.toFixed(1)}pt;top:${(l.y - l.size * 0.86).toFixed(1)}pt;font-size:${l.size.toFixed(1)}pt${l.bold ? ';font-weight:700' : ''}">${esc(l.text.replace(/\t/g, '    '))}</span>`,
    );
    body.push(`<div class="page${s.background ? ' bg' : ''}" id="page-${i + 1}"${bg}>\n${spans.join('\n')}\n</div>`);
  }
  const css = `body{margin:0;padding:24px;background:#e5e5e5;font-family:Helvetica,Arial,sans-serif}.page{position:relative;margin:0 auto 24px;background:#fff no-repeat 0 0/100% 100%;box-shadow:0 1px 4px rgba(0,0,0,.3);overflow:hidden}.page span{position:absolute;white-space:pre;line-height:1;color:#111}.page.bg span{color:transparent}`;
  return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n<style>${css}</style>\n</head>\n<body>\n${body.join('\n')}\n</body>\n</html>\n`;
}
void escapeXml;

export default function PdfToHtml() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to turn into a web page"
      dropHint="Get one .html file that opens in any browser."
      action="Save HTML"
      pick="keep"
      pickInitial="all"
      initial={{ mode: 'flow', background: false }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Layout" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'flow', label: 'Flowing text' }, { value: 'layout', label: 'Keep layout' }]} />
          <p className="m-0 text-[13px] text-ink2">
            {s.mode === 'flow' ? 'Headings and paragraphs that fit any screen. Easy to edit or paste into a site.' : 'Text stays where it was on each page.'}
          </p>
          {s.mode === 'layout' && <Check label="Show the page pictures behind the text" hint="Looks like the PDF; the file is larger." checked={s.background} onChange={(background) => set({ background })} />}
        </>
      )}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
      run={async ({ pdf, s, sel }, progress) => {
        const html = await buildHtml(pdf, sel.list, s, progress);
        return { name: `${pdf.name}.html`, blob: new Blob([html], { type: 'text/html;charset=utf-8' }) };
      }}
    />
  );
}
