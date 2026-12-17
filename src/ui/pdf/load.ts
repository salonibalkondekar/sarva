import { openPdfJs, PasswordNeeded, type PdfJsDoc } from '../../lib/pdfjs.ts';
import { baseName } from '../../lib/format.ts';

export interface LoadedPdf {
  id: string;
  file: File;
  /** The file's bytes, untouched. */
  bytes: Uint8Array;
  doc: PdfJsDoc;
  pages: number;
  /** The password the user typed, if the file needed one. */
  password?: string;
  /** File name without .pdf */
  name: string;
}

let n = 0;

export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

/** Opens a PDF for showing and reading. Throws PasswordNeeded when a password is required. */
export async function loadPdf(file: File, password?: string, bytes?: Uint8Array): Promise<LoadedPdf> {
  const data = bytes ?? new Uint8Array(await file.arrayBuffer());
  const doc = await openPdfJs(data, password);
  n += 1;
  return { id: `pdf${n}`, file, bytes: data, doc, pages: doc.numPages, password, name: baseName(file.name) || 'document' };
}

export { PasswordNeeded };
