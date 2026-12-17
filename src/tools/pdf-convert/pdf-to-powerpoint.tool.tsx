import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { canvasToBlob, renderPage } from '../../lib/pdfjs.ts';
import { linesOf } from './text-extract.ts';
import { buildPptx, type Slide } from './pptx.ts';
import { blobBytes } from './ooxml.ts';

interface S {
  quality: 'standard' | 'high';
  notes: boolean;
}

export default function PdfToPowerPoint() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a PDF to turn into slides"
      dropHint="Each page becomes one slide in a .pptx file."
      action="Save .pptx"
      pick="keep"
      pickInitial="all"
      initial={{ quality: 'standard', notes: true }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Picture quality" name="quality" value={s.quality} onChange={(quality) => set({ quality })} options={[{ value: 'standard', label: 'Standard' }, { value: 'high', label: 'High' }]} />
          <Check label="Put each page's text in the speaker notes" checked={s.notes} onChange={(notes) => set({ notes })} />
          <p className="m-0 text-[13px] text-ink2">Slides show each page as a picture, so they look exactly like the PDF. The text on the slides cannot be edited.</p>
        </>
      )}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
      run={async ({ pdf, s, sel }, progress) => {
        const slides: Slide[] = [];
        for (const [k, i] of sel.list.entries()) {
          progress(`Making slide ${k + 1} of ${sel.list.length}…`);
          const vp = (await pdf.doc.getPage(i + 1)).getViewport({ scale: 1 });
          const canvas = await renderPage(pdf.doc, i + 1, { scale: s.quality === 'high' ? 3 : 2 });
          const jpeg = await blobBytes(await canvasToBlob(canvas, 'image/jpeg', s.quality === 'high' ? 0.92 : 0.85));
          canvas.width = canvas.height = 0;
          const notes = s.notes ? (await linesOf(pdf.doc, i + 1)).map((l) => l.text.replace(/\t/g, ' ')).join('\n') : undefined;
          slides.push({ jpeg, w: vp.width, h: vp.height, notes });
        }
        progress('Packing the slides…');
        return { name: `${pdf.name}.pptx`, blob: await buildPptx(slides, pdf.name) };
      }}
    />
  );
}
