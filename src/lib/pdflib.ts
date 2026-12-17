// pdf-lib helpers shared by the PDF tools: loading (including protected
// files), saving, page sizes, units, colours and Unicode fonts.
import { PDFDict, PDFDocument, PDFName, PDFStream, rgb, type PDFFont, type RGB } from '@cantoo/pdf-lib';
import fontkit from '@cantoo/fontkit';

export async function loadPdfLib(bytes: Uint8Array, password?: string): Promise<PDFDocument> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { password, updateMetadata: false });
  } catch (err) {
    // Files with only an owner password open with an empty user password.
    if (password === undefined && /encrypt/i.test(String((err as Error)?.message ?? err))) {
      doc = await PDFDocument.load(bytes, { password: '', updateMetadata: false });
    } else throw err;
  }
  dropStaleObjects(doc);
  return doc;
}

/**
 * The file's old cross-reference streams and encryption dictionary are kept
 * as loose objects after loading. Saved again, they make readers think the
 * (already decrypted) copy is still encrypted, so they are removed.
 */
function dropStaleObjects(doc: PDFDocument) {
  const ctx = doc.context;
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    if (!dict) continue;
    const type = dict.get(PDFName.of('Type'));
    const isXref = type instanceof PDFName && type.asString() === '/XRef';
    const filter = dict.get(PDFName.of('Filter'));
    const isEncrypt = !(obj instanceof PDFStream) && filter instanceof PDFName && filter.asString() === '/Standard' && dict.has(PDFName.of('O'));
    if (isXref || isEncrypt) ctx.delete(ref);
  }
  delete (ctx.trailerInfo as { Encrypt?: unknown }).Encrypt;
}

export async function newPdf(): Promise<PDFDocument> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setProducer('Sarva');
  doc.setCreator('Sarva');
  return doc;
}

export async function savePdf(doc: PDFDocument, opts: { objectStreams?: boolean } = {}): Promise<Blob> {
  const bytes = await doc.save({ useObjectStreams: opts.objectStreams ?? true });
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

export const mm = (v: number) => (v * 72) / 25.4;
export const toMm = (pt: number) => (pt * 25.4) / 72;

/** Portrait sizes in points. */
export const PAGE_SIZES: Record<string, { label: string; size: [number, number] }> = {
  a4: { label: 'A4', size: [595.28, 841.89] },
  letter: { label: 'Letter', size: [612, 792] },
  legal: { label: 'Legal', size: [612, 1008] },
  a3: { label: 'A3', size: [841.89, 1190.55] },
  a5: { label: 'A5', size: [419.53, 595.28] },
  tabloid: { label: 'Tabloid', size: [792, 1224] },
  b5: { label: 'B5', size: [498.9, 708.66] },
  executive: { label: 'Executive', size: [521.86, 756] },
};

/** "A4", "Letter"… for a page size in points, either way round, if it matches one. */
export function sizeName(w: number, h: number): string | undefined {
  const [a, b] = w < h ? [w, h] : [h, w];
  for (const { label, size } of Object.values(PAGE_SIZES)) {
    if (Math.abs(size[0] - a) < 3 && Math.abs(size[1] - b) < 3) return label;
  }
  return undefined;
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// ---- Fonts -----------------------------------------------------------------
// Noto Sans covers Latin, Greek and Cyrillic, so typed text is never refused.
// Only the letters used are embedded (subsetting), which keeps files small.

export type FontFace = 'regular' | 'bold' | 'italic' | 'boldItalic' | 'mono';
const fontFiles: Record<FontFace, string> = {
  regular: 'NotoSans-Regular.ttf',
  bold: 'NotoSans-Bold.ttf',
  italic: 'NotoSans-Italic.ttf',
  boldItalic: 'NotoSans-BoldItalic.ttf',
  mono: 'NotoSansMono-Regular.ttf',
};
const fontCache = new Map<FontFace, Promise<ArrayBuffer>>();

function fontBytes(face: FontFace): Promise<ArrayBuffer> {
  let p = fontCache.get(face);
  if (!p) {
    const url = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}fonts/${fontFiles[face]}`;
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error('A font file could not be loaded. Check your connection and try again.');
      return r.arrayBuffer();
    });
    p.catch(() => fontCache.delete(face));
    fontCache.set(face, p);
  }
  return p;
}

export async function embedFont(doc: PDFDocument, face: FontFace = 'regular'): Promise<PDFFont> {
  doc.registerFontkit(fontkit);
  return doc.embedFont(await fontBytes(face), { subset: true });
}

export async function embedFonts<T extends FontFace>(doc: PDFDocument, faces: T[]): Promise<Record<T, PDFFont>> {
  const out = {} as Record<T, PDFFont>;
  for (const f of faces) out[f] = await embedFont(doc, f);
  return out;
}

// ---- Placing stamps (page numbers, dates, headers) -------------------------

export type Spot = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

/** Where to draw a line of text of the given width, inside a page's visible box. */
export function spotPosition(
  box: { x: number; y: number; width: number; height: number },
  spot: Spot,
  textWidth: number,
  size: number,
  margin: number,
): { x: number; y: number } {
  const [v, h] = spot.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right'];
  const x = h === 'left' ? box.x + margin : h === 'right' ? box.x + box.width - margin - textWidth : box.x + (box.width - textWidth) / 2;
  const y = v === 'top' ? box.y + box.height - margin - size * 0.8 : box.y + margin;
  return { x, y };
}

export const SPOT_OPTIONS: { value: Spot; label: string }[] = [
  { value: 'top-left', label: 'Top left' },
  { value: 'top-center', label: 'Top centre' },
  { value: 'top-right', label: 'Top right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-center', label: 'Bottom centre' },
  { value: 'bottom-right', label: 'Bottom right' },
];

// ---- Rotated pages ---------------------------------------------------------
// A page with /Rotate is shown turned. Stamps must follow what the reader
// sees, so positions are worked out on the visible page and mapped back.

import type { PDFPage } from '@cantoo/pdf-lib';

export interface VisualFrame {
  /** Visible width and height, as the reader sees the page. */
  width: number;
  height: number;
  /** Maps a visible point (origin bottom-left) to page space, and the angle to turn drawn text by. */
  map: (vx: number, vy: number) => { x: number; y: number };
  angle: number;
}

export function visualFrame(page: PDFPage): VisualFrame {
  const box = page.getCropBox();
  const r = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const W = box.width;
  const H = box.height;
  const ox = box.x;
  const oy = box.y;
  if (r === 90) return { width: H, height: W, angle: 90, map: (vx, vy) => ({ x: ox + W - vy, y: oy + vx }) };
  if (r === 180) return { width: W, height: H, angle: 180, map: (vx, vy) => ({ x: ox + W - vx, y: oy + H - vy }) };
  if (r === 270) return { width: H, height: W, angle: 270, map: (vx, vy) => ({ x: ox + vy, y: oy + H - vx }) };
  return { width: W, height: H, angle: 0, map: (vx, vy) => ({ x: ox + vx, y: oy + vy }) };
}
