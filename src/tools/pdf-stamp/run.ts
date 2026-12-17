import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { loadPdfLib, savePdf } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { Fonts } from './stamp.ts';

/** Opens the PDF with pdf-lib, lets draw() stamp each chosen page, and saves. */
export async function stampEach(
  pdf: { bytes: Uint8Array; password?: string },
  pages: Set<number>,
  draw: (page: PDFPage, index: number, fonts: Fonts, doc: PDFDocument) => Promise<void> | void,
  progress?: (m: string) => void,
  before?: (doc: PDFDocument) => Promise<void> | void,
): Promise<Blob> {
  progress?.('Reading the PDF…');
  const doc = await loadPdfLib(pdf.bytes, pdf.password);
  const fonts = new Fonts(doc);
  await before?.(doc);
  const all = doc.getPages();
  let done = 0;
  for (const [i, page] of all.entries()) {
    if (!pages.has(i)) continue;
    done += 1;
    if (done % 10 === 0) progress?.(`Stamping page ${done} of ${pages.size}…`);
    await draw(page, i, fonts, doc);
  }
  progress?.('Saving…');
  return savePdf(doc);
}

export const stampedName = (pdf: LoadedPdf, what: string) => `${pdf.name} (${what}).pdf`;
