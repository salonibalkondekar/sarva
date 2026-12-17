// PDF.js: reads and draws PDF pages in the browser. Its helper files are
// served by Sarva itself (see scripts/copy-assets.mjs), never from a CDN.
import * as pdfjs from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
const vendor = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}vendor/pdfjs/`;

export type PdfJsDoc = pdfjs.PDFDocumentProxy;
export type PdfJsPage = pdfjs.PDFPageProxy;
export { pdfjs };

export class PasswordNeeded extends Error {
  constructor(public wrong: boolean) {
    super(wrong ? 'That password is not right. Try again.' : 'This PDF is protected with a password.');
  }
}

export async function openPdfJs(bytes: Uint8Array, password?: string): Promise<PdfJsDoc> {
  const task = pdfjs.getDocument({
    data: bytes.slice(), // PDF.js takes ownership of the buffer it gets
    password,
    cMapUrl: `${vendor}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${vendor}standard_fonts/`,
    wasmUrl: `${vendor}wasm/`,
    iccUrl: `${vendor}iccs/`,
    enableXfa: false,
  });
  try {
    return await task.promise;
  } catch (err) {
    const e = err as { name?: string; code?: number; message?: string };
    if (e?.name === 'PasswordException') throw new PasswordNeeded(e.code === 2);
    if (e?.name === 'InvalidPDFException') throw new Error('This file is not a valid PDF, or it is damaged.');
    throw err;
  }
}

export interface RenderOpts {
  /** Pixels per PDF point. 1 = 72 dpi. Ignored when width is set. */
  scale?: number;
  /** Target width in CSS pixels; the scale is worked out from it. */
  width?: number;
  /** Extra rotation in degrees, added to the page's own. */
  rotate?: number;
  background?: string;
  /** Draw form fields and annotations too (default true). */
  annotations?: boolean;
}

export async function renderPage(doc: PdfJsDoc, pageNumber: number, opts: RenderOpts = {}): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  return renderPdfPage(page, opts);
}

export async function renderPdfPage(page: PdfJsPage, opts: RenderOpts = {}): Promise<HTMLCanvasElement> {
  const rotation = (((page.rotate + (opts.rotate ?? 0)) % 360) + 360) % 360;
  const base = page.getViewport({ scale: 1, rotation });
  let scale = opts.width ? opts.width / base.width : (opts.scale ?? 1);
  // Browsers refuse canvases over ~16k px or ~268M px².
  const maxSide = 14000;
  const maxArea = 120_000_000;
  scale = Math.min(scale, maxSide / base.width, maxSide / base.height, Math.sqrt(maxArea / (base.width * base.height)));
  const viewport = page.getViewport({ scale, rotation });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.fillStyle = opts.background ?? '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
    annotationMode: opts.annotations === false ? pdfjs.AnnotationMode.DISABLE : pdfjs.AnnotationMode.ENABLE_FORMS,
  }).promise;
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser could not make the image.'))), type, quality),
  );
}

export interface TextLine {
  text: string;
  /** Position of the line's left edge and baseline, in PDF points from the top-left. */
  x: number;
  y: number;
  /** Most common font height on the line, in points. */
  size: number;
  bold: boolean;
}

/**
 * The text of one page as lines, in reading order (top to bottom, left to right).
 * Read upright by default, so a turned page still gives its lines in order; pass
 * `asShown` for positions on the page as it is displayed.
 */
export async function pageLines(page: PdfJsPage, asShown = false): Promise<TextLine[]> {
  const vp = asShown ? page.getViewport({ scale: 1 }) : page.getViewport({ scale: 1, rotation: 0 });
  const content = await page.getTextContent();
  const styles = content.styles as Record<string, { fontFamily?: string }>;
  type It = { str: string; x: number; y: number; w: number; h: number; font: string };
  const items: It[] = [];
  for (const raw of content.items) {
    if (!('str' in raw)) continue;
    const it = raw as { str: string; transform: number[]; width: number; height: number; fontName: string };
    if (!it.str) continue;
    const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
    const h = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
    items.push({ str: it.str, x, y, w: it.width, h, font: `${it.fontName} ${styles[it.fontName]?.fontFamily ?? ''}` });
  }
  items.sort((a, b) => (Math.abs(a.y - b.y) < Math.min(a.h, b.h) * 0.5 ? a.x - b.x : a.y - b.y));
  const lines: TextLine[] = [];
  let cur: It[] = [];
  const flush = () => {
    if (!cur.length) return;
    cur.sort((a, b) => a.x - b.x);
    let text = '';
    let end = -Infinity;
    for (const it of cur) {
      const gap = it.x - end;
      if (text && gap > it.h * 0.15 && !text.endsWith(' ') && !it.str.startsWith(' ')) text += gap > it.h * 2.5 ? '\t' : ' ';
      text += it.str;
      end = it.x + it.w;
    }
    const sizes = cur.map((i) => Math.round(i.h * 2) / 2);
    const size = sizes.sort((a, b) => sizes.filter((v) => v === b).length - sizes.filter((v) => v === a).length)[0];
    const bold = cur.filter((i) => /bold|black|heavy|semibold/i.test(i.font)).reduce((n, i) => n + i.str.length, 0) > text.length / 2;
    lines.push({ text: text.replace(/\s+$/, ''), x: cur[0].x, y: cur[0].y, size, bold });
    cur = [];
  };
  for (const it of items) {
    if (cur.length && Math.abs(it.y - cur[0].y) > Math.min(it.h, cur[0].h) * 0.5) flush();
    cur.push(it);
  }
  flush();
  return lines.filter((l) => l.text.trim());
}

/** Plain text of a page, one line per text line. */
export async function pageText(page: PdfJsPage): Promise<string> {
  return (await pageLines(page)).map((l) => l.text).join('\n');
}
