// Drawing whole pages onto new sheets, the way a reader sees them (turned
// pages stay upright). Shared by resize, margins, n-up and booklet.
import { degrees, popGraphicsState, pushGraphicsState, rectangle, clip, endPath, type PDFDocument, type PDFEmbeddedPage, type PDFPage } from '@cantoo/pdf-lib';

export interface Src {
  embedded: PDFEmbeddedPage;
  /** The page's /Rotate, 0/90/180/270. */
  rotation: number;
  /** Visible size as the reader sees it. */
  width: number;
  height: number;
}

/** Embeds every page of a document (its visible crop box) once. */
export async function embedAll(out: PDFDocument, src: PDFDocument, indexes?: number[]): Promise<Src[]> {
  const pages = src.getPages();
  const list = indexes ?? pages.map((_, i) => i);
  const chosen = list.map((i) => pages[i]);
  const boxes = chosen.map((p) => {
    const b = p.getCropBox();
    return { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height };
  });
  const embedded = await out.embedPages(chosen, boxes);
  return chosen.map((p, k) => {
    const rotation = (((p.getRotation().angle % 360) + 360) % 360);
    const e = embedded[k];
    const turned = rotation === 90 || rotation === 270;
    return { embedded: e, rotation, width: turned ? e.height : e.width, height: turned ? e.width : e.height };
  });
}

export type Fit = 'fit' | 'fill' | 'stretch';

/** Draws a page into a box on a sheet, centred. 'fill' crops what spills over. */
export function drawInBox(sheet: PDFPage, s: Src, box: { x: number; y: number; w: number; h: number }, fit: Fit = 'fit', shiftX = 0) {
  let sx: number;
  let sy: number;
  if (fit === 'stretch') {
    sx = box.w / s.width;
    sy = box.h / s.height;
  } else {
    const k = fit === 'fill' ? Math.max(box.w / s.width, box.h / s.height) : Math.min(box.w / s.width, box.h / s.height);
    sx = k;
    sy = k;
  }
  const vw = s.width * sx; // visible size after scaling
  const vh = s.height * sy;
  const X = box.x + (box.w - vw) / 2 + shiftX;
  const Y = box.y + (box.h - vh) / 2;
  // Unrotated drawing size: for turned pages the axes swap.
  const turned = s.rotation === 90 || s.rotation === 270;
  const width = turned ? vh : vw;
  const height = turned ? vw : vh;
  let x = X;
  let y = Y;
  if (s.rotation === 90) y = Y + vh;
  else if (s.rotation === 180) {
    x = X + vw;
    y = Y + vh;
  } else if (s.rotation === 270) x = X + vw;
  const spill = fit === 'fill' && (vw > box.w + 0.5 || vh > box.h + 0.5);
  if (spill) sheet.pushOperators(pushGraphicsState(), rectangle(box.x, box.y, box.w, box.h), clip(), endPath());
  sheet.drawPage(s.embedded, { x, y, width, height, rotate: degrees(-s.rotation) });
  if (spill) sheet.pushOperators(popGraphicsState());
}
