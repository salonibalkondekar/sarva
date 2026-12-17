// Drawing text stamps (page numbers, headers, dates, Bates numbers,
// watermarks) on PDF pages. Positions are worked out on the page as the
// reader sees it (after /Rotate and inside the CropBox), then mapped back.
import { degrees, PDFArray, type PDFDocument, type PDFFont, type PDFImage, type PDFPage } from '@cantoo/pdf-lib';
import { embedFont, hexToRgb, visualFrame, type Spot } from '../../lib/pdflib.ts';

export interface TextStamp {
  spot: Spot;
  text: string;
  size: number;
  color: string;
  /** Distance from the page edges, in points. */
  margin: number;
  bold?: boolean;
  opacity?: number;
}

/** Baseline position of a stamp on the visible page (origin bottom-left). */
export function stampOrigin(vw: number, vh: number, spot: Spot, textWidth: number, size: number, margin: number) {
  const [v, h] = spot.split('-');
  const x = h === 'left' ? margin : h === 'right' ? vw - margin - textWidth : (vw - textWidth) / 2;
  const y = v === 'top' ? vh - margin - size * 0.8 : margin;
  return { x, y };
}

export class Fonts {
  private cache = new Map<string, Promise<PDFFont>>();
  constructor(private doc: PDFDocument) {}
  get(bold?: boolean) {
    const k = bold ? 'bold' : 'regular';
    let p = this.cache.get(k);
    if (!p) this.cache.set(k, (p = embedFont(this.doc, k)));
    return p;
  }
}

export async function drawTextStamp(page: PDFPage, fonts: Fonts, s: TextStamp) {
  if (!s.text.trim()) return;
  const font = await fonts.get(s.bold);
  const f = visualFrame(page);
  const w = font.widthOfTextAtSize(s.text, s.size);
  const o = stampOrigin(f.width, f.height, s.spot, w, s.size, s.margin);
  const p = f.map(o.x, o.y);
  page.drawText(s.text, { x: p.x, y: p.y, size: s.size, font, color: hexToRgb(s.color), opacity: s.opacity ?? 1, rotate: degrees(f.angle) });
}

/** A horizontal rule across the visible page, at a height measured from the bottom. */
export function drawRule(page: PDFPage, vy: number, margin: number, color: string) {
  const f = visualFrame(page);
  page.drawLine({ start: f.map(margin, vy), end: f.map(f.width - margin, vy), thickness: 0.6, color: hexToRgb(color), opacity: 0.8 });
}

/** Rotated-box maths shared by the PDF drawing and the on-screen preview. */
export function rotatedBox(w: number, h: number, deg: number) {
  const t = (deg * Math.PI) / 180;
  return { bw: Math.abs(w * Math.cos(t)) + Math.abs(h * Math.sin(t)), bh: Math.abs(w * Math.sin(t)) + Math.abs(h * Math.cos(t)) };
}

export type Place = 'center' | 'tile' | 'top-left' | 'top-center' | 'top-right' | 'middle-left' | 'middle-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

/** Centres (in visible-page points, origin bottom-left) where a w×h item turned by deg goes. */
export function placeCenters(vw: number, vh: number, w: number, h: number, deg: number, place: Place, margin = 36): { x: number; y: number }[] {
  const { bw, bh } = rotatedBox(w, h, deg);
  if (place === 'tile') {
    const sx = Math.max(bw, 80) + Math.max(h * 2.5, 60);
    const sy = Math.max(bh, 50) + Math.max(h * 2.5, 60);
    const out: { x: number; y: number }[] = [];
    let row = 0;
    for (let y = sy / 2; y < vh + sy / 2; y += sy, row += 1) {
      for (let x = (row % 2 ? sx : sx / 2) - sx / 2; x < vw + sx / 2; x += sx) out.push({ x, y });
    }
    return out;
  }
  if (place === 'center') return [{ x: vw / 2, y: vh / 2 }];
  const [v, hz] = place.split('-');
  const x = hz === 'left' ? margin + bw / 2 : hz === 'right' ? vw - margin - bw / 2 : vw / 2;
  const y = v === 'top' ? vh - margin - bh / 2 : v === 'bottom' ? margin + bh / 2 : vh / 2;
  return [{ x, y }];
}

/** Turns a point offset (dx, dy) by deg degrees, anticlockwise. */
function turn(dx: number, dy: number, deg: number) {
  const t = (deg * Math.PI) / 180;
  return { x: dx * Math.cos(t) - dy * Math.sin(t), y: dx * Math.sin(t) + dy * Math.cos(t) };
}

export interface Watermark {
  kind: 'text' | 'image';
  text: string;
  size: number;
  color: string;
  opacity: number;
  rotation: number;
  bold: boolean;
  /** Image width as a percentage of the page width. */
  imageScale: number;
  place: Place;
  layer: 'over' | 'under';
}

export async function drawWatermark(page: PDFPage, fonts: Fonts, wm: Watermark, image?: PDFImage) {
  const f = visualFrame(page);
  let w: number;
  let h: number;
  let font: PDFFont | undefined;
  if (wm.kind === 'image' && image) {
    w = (f.width * wm.imageScale) / 100;
    h = (w * image.height) / image.width;
  } else {
    if (!wm.text.trim()) return;
    font = await fonts.get(wm.bold);
    w = font.widthOfTextAtSize(wm.text, wm.size);
    h = wm.size * 0.7;
  }
  for (const c of placeCenters(f.width, f.height, w, h, wm.rotation, wm.place)) {
    // Origin = the item's bottom-left corner (text: its baseline start).
    const off = turn(-w / 2, -h / 2, wm.rotation);
    const p = f.map(c.x + off.x, c.y + off.y);
    const rotate = degrees(wm.rotation + f.angle);
    if (image && wm.kind === 'image') page.drawImage(image, { x: p.x, y: p.y, width: w, height: h, rotate, opacity: wm.opacity });
    else page.drawText(wm.text, { x: p.x, y: p.y, size: wm.size, font, color: hexToRgb(wm.color), opacity: wm.opacity, rotate });
  }
  if (wm.layer === 'under') sendLastStreamBack(page);
}

/** Moves the content just drawn on a page behind the page's own content. */
function sendLastStreamBack(page: PDFPage) {
  const c = page.node.Contents();
  if (!(c instanceof PDFArray) || c.size() < 2) return;
  const last = c.get(c.size() - 1);
  c.remove(c.size() - 1);
  c.insert(0, last);
}

/** Page number text in a few common styles. */
export type NumFormat = 'n' | 'page-n' | 'page-n-of' | 'n-of' | 'dash';
export function formatNumber(fmt: NumFormat, n: number, total: number) {
  switch (fmt) {
    case 'page-n':
      return `Page ${n}`;
    case 'page-n-of':
      return `Page ${n} of ${total}`;
    case 'n-of':
      return `${n} / ${total}`;
    case 'dash':
      return `- ${n} -`;
    default:
      return String(n);
  }
}
