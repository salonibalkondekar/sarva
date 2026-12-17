// OCR with Tesseract, using only files served by Sarva (no CDN). The text
// found is laid over the original pages as invisible, selectable text.
import {
  PDFOperator, PDFOperatorNames, PDFNumber, TextRenderingMode,
  beginText, endText, popGraphicsState, pushGraphicsState, rotateAndSkewTextRadiansAndTranslate, setFontAndSize, setTextRenderingMode, showText,
  type PDFFont, type PDFPage,
} from '@cantoo/pdf-lib';
import type Tesseract from 'tesseract.js';

export interface OcrWord {
  text: string;
  /** Pixels in the rendered picture */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrPage {
  text: string;
  words: OcrWord[];
}

const abs = (p: string) => new URL(`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}vendor/tesseract/${p}`, location.href).href;

export async function makeOcrWorker(onProgress: (p: number) => void): Promise<Tesseract.Worker> {
  const { createWorker, OEM } = await import('tesseract.js');
  return createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: abs('worker.min.js'),
    corePath: abs('core'),
    langPath: abs('lang'),
    gzip: true,
    workerBlobURL: false,
    cacheMethod: 'none',
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(m.progress);
    },
  });
}

export async function ocrCanvas(worker: Tesseract.Worker, canvas: HTMLCanvasElement, minConfidence = 20, dpi?: number): Promise<OcrPage> {
  if (dpi) await worker.setParameters({ user_defined_dpi: String(Math.max(70, Math.round(dpi))) });
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
  const words: OcrWord[] = [];
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines)
        for (const w of l.words) {
          const t = w.text.trim();
          if (t && w.confidence > minConfidence) words.push({ text: t, ...w.bbox });
        }
  return { text: data.text ?? '', words };
}

/**
 * Writes the words over a page as invisible text. toPdf maps a picture pixel
 * to page space (PDF.js viewport.convertToPdfPoint), so rotated and cropped
 * pages line up.
 */
export function overlayWords(page: PDFPage, font: PDFFont, words: OcrWord[], toPdf: (x: number, y: number) => number[], scale: number) {
  const key = page.node.newFontDictionary(font.name, font.ref);
  const ops: PDFOperator[] = [pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible)];
  for (const w of words) {
    const h = w.y1 - w.y0;
    const base = w.y1 - h * 0.18;
    const [ax, ay] = toPdf(w.x0, base);
    const [bx, by] = toPdf(w.x1, base);
    const width = Math.hypot(bx - ax, by - ay);
    const size = Math.max(1, (h / scale) * 0.85);
    let natural: number;
    try {
      natural = font.widthOfTextAtSize(w.text, size);
    } catch {
      continue;
    }
    if (!natural || !width) continue;
    const angle = Math.atan2(by - ay, bx - ax);
    ops.push(
      setFontAndSize(key, size),
      PDFOperator.of(PDFOperatorNames.SetTextHorizontalScaling, [PDFNumber.of(Math.max(10, Math.min(500, (width / natural) * 100)))]),
      rotateAndSkewTextRadiansAndTranslate(angle, 0, 0, ax, ay),
      showText(font.encodeText(w.text)),
    );
  }
  ops.push(endText(), popGraphicsState());
  page.pushOperators(...ops);
}

/**
 * Reads a page twice: at about 300 dpi for normal text, and small for very
 * large text (titles), which Tesseract misses at high resolution. Words from
 * the small pass are kept only where the first pass found nothing.
 */
export async function ocrPageTwice(worker: Tesseract.Worker, big: HTMLCanvasElement, small: HTMLCanvasElement, dpi: number): Promise<OcrPage> {
  const first = await ocrCanvas(worker, big, 20, dpi);
  const k = big.width / small.width;
  await worker.setParameters({ tessedit_pageseg_mode: '11' as never });
  const second = await ocrCanvas(worker, small, 70, (dpi * small.width) / big.width);
  await worker.setParameters({ tessedit_pageseg_mode: '3' as never });
  const overlaps = (a: OcrWord, b: OcrWord) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const extra = second.words
    .map((w) => ({ text: w.text, x0: w.x0 * k, y0: w.y0 * k, x1: w.x1 * k, y1: w.y1 * k }))
    .filter((w) => w.y1 - w.y0 > 60 && !first.words.some((f) => overlaps(f, w)));
  if (!extra.length) return first;
  return { text: `${extra.map((w) => w.text).join(' ')}\n${first.text}`, words: [...extra, ...first.words] };
}
