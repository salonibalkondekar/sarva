// Shrinks a PDF while keeping its text: big pictures are re-saved as JPEG at
// a sensible resolution for the size they are shown at, loose streams are
// compressed, and (optionally) metadata and thumbnails are dropped.
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, decodePDFRawStream, type PDFDocument } from '@cantoo/pdf-lib';
import { unzlibSync, zlibSync } from 'fflate';
import { loadPdfLib, newPdf } from '../../lib/pdflib.ts';
import { renderPage, type PdfJsDoc } from '../../lib/pdfjs.ts';
import { IDENTITY, mul, scanContent, type Matrix } from './content-scan.ts';

export type Level = 'light' | 'balanced' | 'strong' | 'max';
export const LEVELS: Record<Level, { dpi: number; quality: number }> = {
  light: { dpi: 220, quality: 0.82 },
  balanced: { dpi: 150, quality: 0.72 },
  strong: { dpi: 100, quality: 0.55 },
  max: { dpi: 110, quality: 0.6 },
};

export interface CompressInfo {
  images: number;
  changed: number;
}

const N = (s: string) => PDFName.of(s);

function nameOf(v: unknown): string | undefined {
  return v instanceof PDFName ? v.decodeText() : undefined;
}

function streamBytes(doc: PDFDocument, v: unknown): Uint8Array | null {
  const s = v instanceof PDFRef ? doc.context.lookup(v) : v;
  if (!(s instanceof PDFRawStream)) return null;
  try {
    return decodePDFRawStream(s).decode();
  } catch {
    return null;
  }
}

/** The largest size (in points) each image is drawn at, found by reading the page content. */
function placements(doc: PDFDocument): Map<string, { w: number; h: number }> {
  const out = new Map<string, { w: number; h: number }>();
  const visit = (content: Uint8Array, resources: PDFDict | undefined, start: Matrix, depth: number) => {
    const xobjects = resources?.lookupMaybe(N('XObject'), PDFDict);
    let ctm = start;
    const stack: Matrix[] = [];
    scanContent(content, (op, args) => {
      if (op === 'q') stack.push(ctm);
      else if (op === 'Q') ctm = stack.pop() ?? start;
      else if (op === 'cm' && args.length >= 6 && args.slice(-6).every((a) => typeof a === 'number')) ctm = mul(args.slice(-6) as Matrix, ctm);
      else if (op === 'Do' && xobjects) {
        const nm = args[args.length - 1];
        if (!nm || typeof nm !== 'object') return;
        const ref = xobjects.get(N(nm.name));
        const obj = ref instanceof PDFRef ? doc.context.lookup(ref) : ref;
        if (!(obj instanceof PDFStream)) return;
        const sub = nameOf(obj.dict.get(N('Subtype')));
        if (sub === 'Image' && ref instanceof PDFRef) {
          const w = Math.hypot(ctm[0], ctm[1]);
          const h = Math.hypot(ctm[2], ctm[3]);
          const key = ref.toString();
          const prev = out.get(key);
          out.set(key, { w: Math.max(w, prev?.w ?? 0), h: Math.max(h, prev?.h ?? 0) });
        } else if (sub === 'Form' && depth < 6) {
          const m = obj.dict.lookupMaybe(N('Matrix'), PDFArray);
          const fm = m ? (m.asArray().map((x) => (x instanceof PDFNumber ? x.asNumber() : 0)) as Matrix) : IDENTITY;
          const bytes = streamBytes(doc, obj);
          if (bytes) visit(bytes, obj.dict.lookupMaybe(N('Resources'), PDFDict) ?? resources, mul(fm, ctm), depth + 1);
        }
      }
    });
  };
  for (const page of doc.getPages()) {
    const contents = page.node.lookup(N('Contents'));
    const parts = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    const chunks = parts.map((p) => streamBytes(doc, p)).filter((b): b is Uint8Array => !!b);
    const total = chunks.reduce((s, c) => s + c.length + 1, 0);
    const all = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.length;
      all[at] = 10;
      at += 1;
    }
    try {
      visit(all, page.node.Resources(), IDENTITY, 0);
    } catch {
      /* unreadable content: fall back to page size for its images */
    }
  }
  return out;
}

function unpredict(data: Uint8Array, width: number, comps: number, predictor: number): Uint8Array | null {
  if (predictor < 10) return predictor <= 1 ? data : null; // TIFF predictor not handled
  const rowLen = width * comps;
  const rows = Math.floor(data.length / (rowLen + 1));
  const out = new Uint8Array(rows * rowLen);
  for (let y = 0; y < rows; y += 1) {
    const f = data[y * (rowLen + 1)];
    const src = y * (rowLen + 1) + 1;
    const dst = y * rowLen;
    for (let x = 0; x < rowLen; x += 1) {
      const raw = data[src + x];
      const left = x >= comps ? out[dst + x - comps] : 0;
      const up = y ? out[dst - rowLen + x] : 0;
      const ul = y && x >= comps ? out[dst - rowLen + x - comps] : 0;
      let v: number;
      if (f === 0) v = raw;
      else if (f === 1) v = raw + left;
      else if (f === 2) v = raw + up;
      else if (f === 3) v = raw + ((left + up) >> 1);
      else if (f === 4) {
        const p = left + up - ul;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - ul);
        v = raw + (pa <= pb && pa <= pc ? left : pb <= pc ? up : ul);
      } else return null;
      out[dst + x] = v & 255;
    }
  }
  return out;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const toJpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Uint8Array>((res, rej) => c.toBlob(async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error('jpeg'))), 'image/jpeg', q));

/** Colour components of an image's colour space, or 0 if we leave it alone. */
function components(doc: PDFDocument, cs: unknown): number {
  const v = cs instanceof PDFRef ? doc.context.lookup(cs) : cs;
  const n = nameOf(v);
  if (n === 'DeviceRGB' || n === 'CalRGB') return 3;
  if (n === 'DeviceGray' || n === 'CalGray') return 1;
  if (v instanceof PDFArray) {
    const kind = nameOf(v.get(0));
    if (kind === 'CalRGB') return 3;
    if (kind === 'CalGray') return 1;
    if (kind === 'ICCBased') {
      const icc = doc.context.lookup(v.get(1));
      const k = icc instanceof PDFStream ? icc.dict.lookupMaybe(N('N'), PDFNumber)?.asNumber() : undefined;
      return k === 3 || k === 1 ? k : 0;
    }
  }
  return 0;
}

export async function compressPdf(
  bytes: Uint8Array,
  password: string | undefined,
  level: Exclude<Level, 'max'>,
  stripMeta: boolean,
  progress: (m: string) => void,
): Promise<{ bytes: Uint8Array; info: CompressInfo }> {
  const { dpi, quality } = LEVELS[level];
  const doc = await loadPdfLib(bytes, password);
  const ctx = doc.context;
  progress('Finding pictures…');
  const placed = placements(doc);
  const maxPage = doc.getPages().reduce((m, p) => ({ w: Math.max(m.w, p.getWidth()), h: Math.max(m.h, p.getHeight()) }), { w: 0, h: 0 });

  // Soft masks are themselves images; they stay exact.
  const masks = new Set<string>();
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof PDFStream) {
      const sm = obj.dict.get(N('SMask'));
      if (sm instanceof PDFRef) masks.add(sm.toString());
    }
  }

  const images = ctx.enumerateIndirectObjects().filter(([ref, obj]) => obj instanceof PDFRawStream && nameOf(obj.dict.get(N('Subtype'))) === 'Image' && !masks.has(ref.toString()));
  const info: CompressInfo = { images: images.length, changed: 0 };
  for (const [k, [ref, obj]] of images.entries()) {
    progress(`Shrinking picture ${k + 1} of ${images.length}…`);
    const s = obj as PDFRawStream;
    const d = s.dict;
    try {
      if (s.contents.length < 12_000) continue;
      if (d.get(N('ImageMask')) || d.get(N('Mask')) || d.get(N('Decode'))) continue;
      if (d.lookupMaybe(N('BitsPerComponent'), PDFNumber)?.asNumber() !== 8) continue;
      const w = d.lookupMaybe(N('Width'), PDFNumber)?.asNumber() ?? 0;
      const h = d.lookupMaybe(N('Height'), PDFNumber)?.asNumber() ?? 0;
      if (!w || !h) continue;
      const filter = d.get(N('Filter'));
      const filters = filter instanceof PDFArray ? filter.asArray().map(nameOf) : [nameOf(filter)];
      const cs = d.get(N('ColorSpace'));
      const comps = components(doc, cs);

      let source: CanvasImageSource | null = null;
      if (filters.length === 1 && filters[0] === 'DCTDecode') {
        if (!comps) continue; // CMYK and friends keep their original
        source = await createImageBitmap(new Blob([s.contents as BlobPart], { type: 'image/jpeg' }));
      } else if (filters.length === 1 && filters[0] === 'FlateDecode' && comps) {
        const parms = d.lookupMaybe(N('DecodeParms'), PDFDict);
        const pred = parms?.lookupMaybe(N('Predictor'), PDFNumber)?.asNumber() ?? 1;
        const raw = unpredict(unzlibSync(s.contents), w, comps, pred);
        if (!raw || raw.length < w * h * comps) continue;
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let p = 0, q = 0; p < w * h; p += 1, q += comps) {
          rgba[p * 4] = raw[q];
          rgba[p * 4 + 1] = raw[q + (comps === 3 ? 1 : 0)];
          rgba[p * 4 + 2] = raw[q + (comps === 3 ? 2 : 0)];
          rgba[p * 4 + 3] = 255;
        }
        const c = makeCanvas(w, h);
        c.getContext('2d')!.putImageData(new ImageData(rgba, w, h), 0, 0);
        source = c;
      } else continue;

      const shown = placed.get(ref.toString()) ?? maxPage;
      const scale = Math.min(1, (shown.w / 72) * dpi / w, (shown.h / 72) * dpi / h);
      const nw = Math.max(1, Math.round(w * scale));
      const nh = Math.max(1, Math.round(h * scale));
      const canvas = makeCanvas(nw, nh);
      const g = canvas.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.fillStyle = '#fff';
      g.fillRect(0, 0, nw, nh);
      g.drawImage(source, 0, 0, nw, nh);
      if (source instanceof ImageBitmap) source.close();
      const jpg = await toJpeg(canvas, quality);
      if (jpg.length > s.contents.length * 0.9) continue;
      const dict = ctx.obj({ Type: 'XObject', Subtype: 'Image', Width: nw, Height: nh, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' }) as PDFDict;
      for (const key of ['SMask', 'Interpolate', 'Intent', 'OC', 'Metadata']) {
        const v = d.get(N(key));
        if (v) dict.set(N(key), v);
      }
      ctx.assign(ref, PDFRawStream.of(dict, jpg));
      info.changed += 1;
    } catch {
      /* leave this picture as it was */
    }
  }

  progress('Compressing the rest…');
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.get(N('Filter')) || obj.contents.length < 200) continue;
    const type = nameOf(obj.dict.get(N('Type')));
    if (type === 'Metadata' || type === 'XRef' || type === 'ObjStm') continue;
    const packed = zlibSync(obj.contents, { level: 9 });
    if (packed.length >= obj.contents.length) continue;
    const dict = obj.dict.clone(ctx);
    dict.set(N('Filter'), N('FlateDecode'));
    dict.delete(N('DecodeParms'));
    ctx.assign(ref, PDFRawStream.of(dict, packed));
  }

  if (stripMeta) {
    doc.catalog.delete(N('Metadata'));
    doc.catalog.delete(N('PieceInfo'));
    for (const page of doc.getPages()) {
      page.node.delete(N('Thumb'));
      page.node.delete(N('PieceInfo'));
    }
    const infoRef = ctx.trailerInfo.Info;
    if (infoRef) {
      const infoDict = ctx.lookup(infoRef);
      if (infoDict instanceof PDFDict) for (const key of infoDict.keys()) infoDict.delete(key);
    }
  }
  progress('Saving…');
  const out = await doc.save({ useObjectStreams: true });
  return { bytes: out, info };
}

/** The strongest setting: every page becomes a picture. Text can no longer be selected. */
export async function rasterizePdf(pdf: PdfJsDoc, progress: (m: string) => void): Promise<Uint8Array> {
  const { dpi, quality } = LEVELS.max;
  const out = await newPdf();
  for (let i = 1; i <= pdf.numPages; i += 1) {
    progress(`Turning page ${i} of ${pdf.numPages} into a picture…`);
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const canvas = await renderPage(pdf, i, { scale: dpi / 72 });
    const img = await out.embedJpg(await toJpeg(canvas, quality));
    const p = out.addPage([vp.width, vp.height]);
    p.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    canvas.width = 0;
  }
  return out.save({ useObjectStreams: true });
}
