// Finds the pictures inside a PDF. JPEG pictures are taken out byte for byte
// (no quality lost); everything else is decoded by PDF.js and saved as PNG.
import { PDFName, PDFRawStream, PDFNumber, PDFArray } from '@cantoo/pdf-lib';
import { pdfjs, type PdfJsDoc } from '../../lib/pdfjs.ts';
import { loadPdfLib } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

export interface FoundImage {
  id: string;
  page: number;
  width: number;
  height: number;
  /** jpg: original bytes kept; png: decoded */
  kind: 'jpg' | 'png';
  blob: Blob;
  url: string;
}

interface Raw {
  w: number;
  h: number;
  bytes: Uint8Array;
  used: boolean;
}

/** Original JPEG streams in the file, by size. */
async function jpegStreams(pdf: LoadedPdf): Promise<Raw[]> {
  const out: Raw[] = [];
  try {
    const doc = await loadPdfLib(pdf.bytes, pdf.password);
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      const d = obj.dict;
      if (d.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;
      const f = d.get(PDFName.of('Filter'));
      const filter = f instanceof PDFArray ? (f.size() === 1 ? f.get(0) : null) : f;
      if (filter !== PDFName.of('DCTDecode')) continue;
      const cs = d.get(PDFName.of('ColorSpace'));
      if (cs === PDFName.of('DeviceCMYK')) continue; // browsers show raw CMYK JPEGs wrongly; decode instead
      const w = (d.get(PDFName.of('Width')) as PDFNumber | undefined)?.asNumber() ?? 0;
      const h = (d.get(PDFName.of('Height')) as PDFNumber | undefined)?.asNumber() ?? 0;
      // An encrypted file's streams are decrypted by pdf-lib on load.
      out.push({ w, h, bytes: obj.getContents(), used: false });
    }
  } catch {
    /* fall back to decoding everything */
  }
  return out;
}

type ImgObj = { width: number; height: number; bitmap?: ImageBitmap; data?: Uint8ClampedArray | Uint8Array; kind?: number };

function toCanvas(img: ImgObj): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d')!;
  if (img.bitmap) {
    ctx.drawImage(img.bitmap, 0, 0);
    return c;
  }
  const { width: w, height: h, data, kind } = img;
  const out = ctx.createImageData(w, h);
  const px = out.data;
  if (!data) return c;
  if (kind === 3) px.set(data.subarray(0, w * h * 4));
  else if (kind === 2) {
    for (let i = 0, j = 0; i < w * h; i += 1, j += 3) {
      px[i * 4] = data[j];
      px[i * 4 + 1] = data[j + 1];
      px[i * 4 + 2] = data[j + 2];
      px[i * 4 + 3] = 255;
    }
  } else {
    const row = (w + 7) >> 3;
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const bit = (data[y * row + (x >> 3)] >> (7 - (x & 7))) & 1;
        const v = bit ? 255 : 0;
        const i = (y * w + x) * 4;
        px[i] = px[i + 1] = px[i + 2] = v;
        px[i + 3] = 255;
      }
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

function sample(c: HTMLCanvasElement): string {
  const s = document.createElement('canvas');
  s.width = s.height = 8;
  const ctx = s.getContext('2d')!;
  ctx.drawImage(c, 0, 0, 8, 8);
  return Array.from(ctx.getImageData(0, 0, 8, 8).data).join(',');
}

export async function scanImages(pdf: LoadedPdf, progress: (done: number, total: number) => void): Promise<FoundImage[]> {
  const doc: PdfJsDoc = pdf.doc;
  const jpegs = await jpegStreams(pdf);
  const found: FoundImage[] = [];
  const seen = new Set<string>();
  const want = new Set([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintImageXObjectRepeat]);
  for (let p = 1; p <= doc.numPages; p += 1) {
    progress(p, doc.numPages);
    const page = await doc.getPage(p);
    const ops = await page.getOperatorList();
    const ids = new Set<string>();
    ops.fnArray.forEach((fn, i) => {
      if (want.has(fn) && typeof ops.argsArray[i]?.[0] === 'string') ids.add(ops.argsArray[i][0]);
    });
    for (const id of ids) {
      const store = id.startsWith('g_') ? (page as unknown as { commonObjs: unknown }).commonObjs : page.objs;
      const img = await new Promise<ImgObj | null>((res) => {
        try {
          (store as unknown as { get: (id: string, cb: (v: ImgObj) => void) => void }).get(id, (v) => res(v));
        } catch {
          res(null);
        }
        setTimeout(() => res(null), 4000);
      });
      if (!img?.width || !img.height) continue;
      const canvas = toCanvas(img);
      const key = `${img.width}x${img.height}:${sample(canvas)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const jpg = jpegs.find((j) => !j.used && j.w === img.width && j.h === img.height);
      let blob: Blob;
      let kind: 'jpg' | 'png';
      if (jpg) {
        jpg.used = true;
        blob = new Blob([jpg.bytes as BlobPart], { type: 'image/jpeg' });
        kind = 'jpg';
      } else {
        blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/png'));
        kind = 'png';
      }
      found.push({ id: `${p}-${found.length}`, page: p, width: img.width, height: img.height, kind, blob, url: URL.createObjectURL(blob) });
    }
    page.cleanup();
  }
  return found;
}
