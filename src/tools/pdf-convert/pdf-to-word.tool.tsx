import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { canvasToBlob, renderPage } from '../../lib/pdfjs.ts';
import { bodySizeOf, linesOf, paragraphs } from './text-extract.ts';
import { buildDocx, type DocBlock } from './docx.ts';
import { blobBytes } from './ooxml.ts';

interface S {
  mode: 'text' | 'exact';
}

export default function PdfToWord() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to turn into Word"
      dropHint="Get a .docx file you can open in Word, Pages, Google Docs or LibreOffice."
      action="Save .docx"
      pick="keep"
      pickInitial="all"
      initial={{ mode: 'text' }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Convert to" name="mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'text', label: 'Editable text' }, { value: 'exact', label: 'Exact look' }]} />
          <p className="m-0 text-[13px] text-ink2">
            {s.mode === 'text'
              ? 'Headings, paragraphs and bold text you can edit. Pictures and exact positions are not kept.'
              : 'Each page is placed as a picture, so it looks the same but the text cannot be edited.'}
          </p>
        </>
      )}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
      run={async ({ pdf, s, sel }, progress) => {
        const blocks: DocBlock[] = [];
        const first = (await pdf.doc.getPage(sel.list[0] + 1)).getViewport({ scale: 1 });
        if (s.mode === 'text') {
          const all = [];
          for (const [k, i] of sel.list.entries()) {
            progress(`Reading page ${i + 1} (${k + 1} of ${sel.list.length})…`);
            all.push(await linesOf(pdf.doc, i + 1));
          }
          const body = bodySizeOf(all.flat());
          all.forEach((lines, k) => {
            if (k > 0) blocks.push({ t: 'break' });
            for (const p of paragraphs(lines, body)) blocks.push({ t: 'p', text: p.text, level: p.level, bold: p.bold });
          });
        } else {
          for (const [k, i] of sel.list.entries()) {
            progress(`Drawing page ${i + 1} (${k + 1} of ${sel.list.length})…`);
            const page = await pdf.doc.getPage(i + 1);
            const vp = page.getViewport({ scale: 1 });
            const canvas = await renderPage(pdf.doc, i + 1, { scale: 2 });
            const data = await blobBytes(await canvasToBlob(canvas, 'image/jpeg', 0.88));
            canvas.width = canvas.height = 0;
            blocks.push({ t: 'image', data, ext: 'jpeg', widthPt: vp.width, heightPt: vp.height - 1, page: { w: vp.width, h: vp.height } });
          }
        }
        progress('Packing the Word file…');
        const blob = await buildDocx(blocks, { title: pdf.name, page: { w: first.width, h: first.height } });
        return { name: `${pdf.name}.docx`, blob };
      }}
    />
  );
}
