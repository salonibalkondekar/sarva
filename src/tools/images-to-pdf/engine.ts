// Builds a PDF from prepared images. No browser APIs here, so the same code
// runs in the Web Worker and in the Node test.
import { PDFDocument, clip, endPath, popGraphicsState, pushGraphicsState, rectangle } from '@cantoo/pdf-lib';

export type PageSize = 'fit' | 'a4' | 'letter' | 'legal' | 'a3' | 'a5';
export type Orientation = 'auto' | 'portrait' | 'landscape';
/** fit: whole image visible. fill: image covers the page area, edges cropped. */
export type Placement = 'fit' | 'fill';

export interface PdfOptions {
  pageSize: PageSize;
  orientation: Orientation;
  placement?: Placement;
  /** Margin on every side, in millimetres. */
  marginMm: number;
  title?: string;
}

export interface PreparedImage {
  bytes: Uint8Array;
  kind: 'jpg' | 'png';
}

/** Page sizes in PDF points (1/72 inch), portrait. */
export const PAGE_SIZES: Record<Exclude<PageSize, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
  a3: [841.89, 1190.55],
  a5: [419.53, 595.28],
};

const MM = 72 / 25.4;
/** Screen pixels to points, used when the page takes the image's own size. */
const PX = 72 / 96;

export async function buildPdf(
  images: PreparedImage[],
  opts: PdfOptions,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setProducer('Sarva (salonib.com/sarva)');
  pdf.setCreator('Sarva');
  if (opts.title) pdf.setTitle(opts.title);
  const margin = Math.max(0, opts.marginMm) * MM;

  for (let i = 0; i < images.length; i += 1) {
    const { bytes, kind } = images[i];
    const img = kind === 'png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);

    let pageW: number;
    let pageH: number;
    if (opts.pageSize === 'fit') {
      pageW = img.width * PX + margin * 2;
      pageH = img.height * PX + margin * 2;
    } else {
      const [short, long] = PAGE_SIZES[opts.pageSize];
      const landscape = opts.orientation === 'landscape' || (opts.orientation === 'auto' && img.width > img.height);
      pageW = landscape ? long : short;
      pageH = landscape ? short : long;
    }

    const boxW = Math.max(1, pageW - margin * 2);
    const boxH = Math.max(1, pageH - margin * 2);
    const fill = opts.placement === 'fill' && opts.pageSize !== 'fit';
    const scale = fill ? Math.max(boxW / img.width, boxH / img.height) : Math.min(boxW / img.width, boxH / img.height);
    const w = img.width * scale;
    const h = img.height * scale;

    const page = pdf.addPage([pageW, pageH]);
    // When filling, cut off whatever spills past the margin box.
    if (fill) page.pushOperators(pushGraphicsState(), rectangle(margin, margin, boxW, boxH), clip(), endPath());
    page.drawImage(img, { x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h });
    if (fill) page.pushOperators(popGraphicsState());
    onProgress?.(i + 1, images.length);
  }
  return pdf.save();
}
