import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { renderPdfPage } from '../../lib/pdfjs.ts';
import { embedFont, loadPdfLib, newPdf, savePdf } from '../../lib/pdflib.ts';
import { makeOcrWorker, ocrPageTwice, overlayWords } from './ocr.ts';
import { linesOf } from './text-extract.ts';

interface S {
  output: 'pdf' | 'txt' | 'both';
  skipText: boolean;
}

export default function OcrPdf() {
  return (
    <SinglePdfTool<S>
      dropTitle="Drop a scanned PDF to make it searchable"
      dropHint="Sarva reads the words on each page and adds text you can search, select and copy."
      action="Run OCR"
      actionIcon="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 9h8M8 12h8M8 15h5"
      pick="keep"
      pickInitial="all"
      pickLabel="Pages to read"
      initial={{ output: 'pdf', skipText: true }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Save" name="output" value={s.output} onChange={(output) => set({ output })} options={[{ value: 'pdf', label: 'PDF' }, { value: 'txt', label: 'Text' }, { value: 'both', label: 'Both' }]} />
          <Check label="Skip pages that already have text" checked={s.skipText} onChange={(skipText) => set({ skipText })} />
          <p className="m-0 text-[13px] text-ink2">Language: English. More languages are coming. The first run loads the reading engine (about 6 MB) from Sarva; nothing is sent anywhere.</p>
        </>
      )}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
      run={async ({ pdf, s, sel }, progress) => {
        progress('Starting the reading engine…');
        let pageLabel = '';
        const worker = await makeOcrWorker((p) => progress(`${pageLabel} ${Math.round(p * 100)}%`));
        try {
          const src = await loadPdfLib(pdf.bytes, pdf.password);
          const out = await newPdf();
          const copied = await out.copyPages(src, [...Array(pdf.pages).keys()]);
          copied.forEach((p) => out.addPage(p));
          const title = src.getTitle();
          if (title) out.setTitle(title);
          const font = await embedFont(out, 'regular');
          const texts: string[] = [];
          let read = 0;
          let skipped = 0;
          for (const [k, i] of sel.list.entries()) {
            pageLabel = `Reading page ${i + 1} (${k + 1} of ${sel.list.length})…`;
            progress(pageLabel);
            if (s.skipText) {
              const existing = await linesOf(pdf.doc, i + 1);
              if (existing.map((l) => l.text).join('').trim().length > 20) {
                texts.push(`--- Page ${i + 1} ---\n${existing.map((l) => l.text).join('\n')}`);
                skipped += 1;
                continue;
              }
            }
            const page = await pdf.doc.getPage(i + 1);
            const base = page.getViewport({ scale: 1 });
            // About 300 dpi, but no wider than 3000 pixels.
            const scale = Math.min(300 / 72, 3000 / Math.max(base.width, base.height));
            const vp = page.getViewport({ scale });
            const canvas = await renderPdfPage(page, { scale, annotations: false });
            const small = await renderPdfPage(page, { scale: scale / 4, annotations: false });
            const result = await ocrPageTwice(worker, canvas, small, scale * 72);
            canvas.width = canvas.height = small.width = small.height = 0;
            overlayWords(out.getPage(i), font, result.words, (x, y) => vp.convertToPdfPoint(x, y), scale);
            texts.push(`--- Page ${i + 1} ---\n${result.text.trim()}`);
            read += 1;
          }
          const files = [];
          if (s.output !== 'txt') {
            progress('Saving the PDF…');
            files.push({ name: `${pdf.name} (searchable).pdf`, blob: await savePdf(out) });
          }
          if (s.output !== 'pdf') files.push({ name: `${pdf.name} (OCR).txt`, blob: new Blob([texts.join('\n\n') + '\n'], { type: 'text/plain;charset=utf-8' }) });
          void read;
          void skipped;
          return files;
        } finally {
          await worker.terminate();
        }
      }}
      resultNote={() => undefined}
    />
  );
}
