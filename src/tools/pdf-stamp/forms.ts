import { PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, PDFSignature, PDFButton, type PDFDocument, type PDFForm } from '@cantoo/pdf-lib';
import { embedFont, newPdf, savePdf } from '../../lib/pdflib.ts';
import { pdfjs, type PdfJsDoc } from '../../lib/pdfjs.ts';

/** Redraws every field's look with a Unicode font, so typed values show after flattening. */
export async function refreshAppearances(doc: PDFDocument, form: PDFForm) {
  try {
    form.updateFieldAppearances();
  } catch {
    form.updateFieldAppearances(await embedFont(doc, 'regular'));
  }
}

/** Turns form fields into ordinary page content. Returns how many were flattened. */
export async function flattenFields(doc: PDFDocument): Promise<number> {
  const form = doc.getForm();
  const fields = form.getFields();
  if (!fields.length) return 0;
  // Fields with no look of their own get one drawn first.
  for (const f of fields) {
    if (f instanceof PDFTextField || f instanceof PDFCheckBox || f instanceof PDFDropdown || f instanceof PDFOptionList || f instanceof PDFRadioGroup) {
      try {
        form.markFieldAsDirty(f.ref);
      } catch {
        /* some fields refuse; flatten still keeps their current look */
      }
    }
  }
  await refreshAppearances(doc, form);
  form.flatten({ updateFieldAppearances: false });
  return fields.length;
}

export type FieldKind = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'list' | 'signature' | 'button' | 'other';
export function kindOf(f: unknown): FieldKind {
  if (f instanceof PDFTextField) return 'text';
  if (f instanceof PDFCheckBox) return 'checkbox';
  if (f instanceof PDFRadioGroup) return 'radio';
  if (f instanceof PDFDropdown) return 'dropdown';
  if (f instanceof PDFOptionList) return 'list';
  if (f instanceof PDFSignature) return 'signature';
  if (f instanceof PDFButton) return 'button';
  return 'other';
}

/** Draws every page, with fields and comments, into a picture and makes a new PDF of them. */
export async function rasterize(doc: PdfJsDoc, dpi: number, progress?: (m: string) => void): Promise<Blob> {
  const out = await newPdf();
  for (let n = 1; n <= doc.numPages; n += 1) {
    progress?.(`Drawing page ${n} of ${doc.numPages}…`);
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(dpi / 72, Math.sqrt(60_000_000 / (base.width * base.height)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d', { alpha: false })!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport, annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
    const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The page could not be drawn.'))), 'image/jpeg', 0.9));
    const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const p = out.addPage([base.width, base.height]);
    p.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
    canvas.width = canvas.height = 0;
  }
  progress?.('Saving…');
  return savePdf(out);
}

export { savePdf };
