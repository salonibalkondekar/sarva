import {
  BlendMode,
  LineCapStyle,
  PDFHexString,
  PDFName,
  concatTransformationMatrix,
  degrees,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { embedFont, hexToRgb, loadPdfLib, newPdf, savePdf, visualFrame, type FontFace } from '../../../lib/pdflib.ts';
import type { LoadedPdf } from '../../../ui/pdf/load.ts';
import { BASELINE, LINE_HEIGHT, NOTE_SIZE, type Obj, type PageEntry } from './types.ts';

/** Wraps a page's existing drawing in q…Q so ours starts from a clean state. */
export function isolatePage(page: PDFPage) {
  const ctx = page.doc.context;
  page.node.normalize();
  const start = ctx.register(ctx.contentStream([pushGraphicsState()]));
  const end = ctx.register(ctx.contentStream([popGraphicsState()]));
  page.node.wrapContentStreams(start, end);
}

/** Sets up drawing in the page's visible frame, origin bottom-left. Returns visible height. */
function enterVisualFrame(page: PDFPage): { w: number; h: number } {
  const f = visualFrame(page);
  const o = f.map(0, 0);
  const ax = f.map(1, 0);
  const ay = f.map(0, 1);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(ax.x - o.x, ax.y - o.y, ay.x - o.x, ay.y - o.y, o.x, o.y));
  return { w: f.width, h: f.height };
}

async function dataUrlBytes(src: string): Promise<{ bytes: Uint8Array; png: boolean }> {
  const res = await fetch(src);
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { bytes, png: bytes[0] === 0x89 && bytes[1] === 0x50 };
}

export async function buildPages(sources: LoadedPdf[], pages: PageEntry[], unchanged: boolean): Promise<{ doc: PDFDocument; list: PDFPage[] }> {
  if (unchanged) {
    const doc = await loadPdfLib(sources[0].bytes, sources[0].password);
    return { doc, list: doc.getPages() };
  }
  const doc = await newPdf();
  const loaded = new Map<number, PDFDocument>();
  const list: PDFPage[] = [];
  for (const p of pages) {
    if (p.src < 0) {
      const page = doc.addPage([p.w, p.h]);
      list.push(page);
      continue;
    }
    let src = loaded.get(p.src);
    if (!src) {
      src = await loadPdfLib(sources[p.src].bytes, sources[p.src].password);
      loaded.set(p.src, src);
    }
    const [page] = await doc.copyPages(src, [p.index]);
    doc.addPage(page);
    if (p.rotate) page.setRotation(degrees((page.getRotation().angle + p.rotate + 360) % 360));
    list.push(page);
  }
  if (loaded.get(0)) {
    const title = loaded.get(0)!.getTitle();
    if (title) doc.setTitle(title);
  }
  return { doc, list };
}

/** Draws the objects into the PDF and returns the new file. */
export async function saveEdits(sources: LoadedPdf[], pages: PageEntry[], objects: Obj[], unchanged: boolean, progress: (m: string) => void): Promise<Blob> {
  progress('Reading the PDF…');
  const { doc, list } = await buildPages(sources, pages, unchanged);
  const fonts = new Map<FontFace, PDFFont>();
  const font = async (bold: boolean, italic: boolean) => {
    const face: FontFace = bold && italic ? 'boldItalic' : bold ? 'bold' : italic ? 'italic' : 'regular';
    if (!fonts.has(face)) fonts.set(face, await embedFont(doc, face));
    return fonts.get(face)!;
  };
  const images = new Map<string, PDFImage>();
  const image = async (src: string) => {
    if (!images.has(src)) {
      const { bytes, png } = await dataUrlBytes(src);
      images.set(src, png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes));
    }
    return images.get(src)!;
  };

  for (const [i, entry] of pages.entries()) {
    const objs = objects.filter((o) => o.page === entry.key);
    if (!objs.length) continue;
    progress(`Adding your changes to page ${i + 1}…`);
    const page = list[i];
    isolatePage(page);
    const { h: H } = enterVisualFrame(page);
    const Y = (y: number) => H - y;
    for (const o of objs) {
      switch (o.type) {
        case 'text': {
          const f = await font(o.bold, o.italic);
          o.text.split('\n').forEach((line, k) => {
            if (!line) return;
            page.drawText(line, { x: o.x, y: Y(o.y + o.size * BASELINE + k * o.size * LINE_HEIGHT), size: o.size, font: f, color: hexToRgb(o.color) });
          });
          break;
        }
        case 'image':
          page.drawImage(await image(o.src), { x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h, opacity: o.opacity });
          break;
        case 'rect':
          page.drawRectangle({
            x: o.x,
            y: Y(o.y + o.h),
            width: o.w,
            height: o.h,
            color: o.fill ? hexToRgb(o.fill) : undefined,
            borderColor: o.width > 0 ? hexToRgb(o.stroke) : undefined,
            borderWidth: o.width,
            opacity: o.opacity,
            borderOpacity: o.opacity,
          });
          break;
        case 'ellipse':
          page.drawEllipse({
            x: o.x + o.w / 2,
            y: Y(o.y + o.h / 2),
            xScale: o.w / 2,
            yScale: o.h / 2,
            color: o.fill ? hexToRgb(o.fill) : undefined,
            borderColor: o.width > 0 ? hexToRgb(o.stroke) : undefined,
            borderWidth: o.width,
            opacity: o.opacity,
            borderOpacity: o.opacity,
          });
          break;
        case 'whiteout':
          page.drawRectangle({ x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h, color: hexToRgb(o.fill ?? '#ffffff') });
          break;
        case 'redact':
          page.drawRectangle({ x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h, color: rgb(0, 0, 0) });
          break;
        case 'highlight':
          page.drawRectangle({ x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h, color: hexToRgb(o.fill ?? '#ffe14d'), opacity: o.opacity, blendMode: BlendMode.Multiply });
          break;
        case 'underline':
        case 'strike': {
          const yy = o.type === 'underline' ? o.y + o.h - o.width / 2 : o.y + o.h / 2;
          page.drawLine({ start: { x: o.x, y: Y(yy) }, end: { x: o.x + o.w, y: Y(yy) }, thickness: o.width, color: hexToRgb(o.stroke), opacity: o.opacity });
          break;
        }
        case 'line':
        case 'arrow': {
          page.drawLine({ start: { x: o.x1, y: Y(o.y1) }, end: { x: o.x2, y: Y(o.y2) }, thickness: o.width, color: hexToRgb(o.stroke), opacity: o.opacity, lineCap: LineCapStyle.Round });
          if (o.type === 'arrow') {
            const [a, b, c] = arrowHead(o.x1, o.y1, o.x2, o.y2, o.width);
            page.drawSvgPath(`M${a[0]} ${a[1]} L${b[0]} ${b[1]} L${c[0]} ${c[1]} Z`, { x: 0, y: H, color: hexToRgb(o.stroke), opacity: o.opacity });
          }
          break;
        }
        case 'pen':
          if (o.points.length > 1) {
            page.drawSvgPath(penPath(o.points), { x: 0, y: H, borderColor: hexToRgb(o.stroke), borderWidth: o.width, borderOpacity: o.opacity, borderLineCap: LineCapStyle.Round });
          }
          break;
        case 'note':
          break;
      }
    }
    page.pushOperators(popGraphicsState());

    // Sticky notes become real PDF comments that any reader can open.
    const notes = objs.filter((o) => o.type === 'note');
    if (notes.length) {
      const f = visualFrame(page);
      for (const note of notes) {
        if (note.type !== 'note') continue;
        const a = f.map(note.x, f.height - note.y);
        const b = f.map(note.x + NOTE_SIZE, f.height - note.y - NOTE_SIZE);
        const c = hexToRgb(note.color);
        const annot = doc.context.obj({
          Type: 'Annot',
          Subtype: 'Text',
          Rect: [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)],
          Contents: PDFHexString.fromText(note.text),
          T: PDFHexString.fromText('Sarva'),
          Name: 'Comment',
          C: [c.red, c.green, c.blue],
          F: 4,
          Open: false,
          M: PDFHexString.fromText(pdfDate(new Date())),
        });
        page.node.addAnnot(doc.context.register(annot));
      }
    }
  }
  progress('Saving…');
  void PDFName;
  return savePdf(doc);
}

function pdfDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

export function arrowHead(x1: number, y1: number, x2: number, y2: number, width: number): [number, number][] {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.max(8, width * 4);
  const spread = 0.45;
  return [
    [x2 + Math.cos(ang) * width * 0.5, y2 + Math.sin(ang) * width * 0.5],
    [x2 - Math.cos(ang - spread) * len, y2 - Math.sin(ang - spread) * len],
    [x2 - Math.cos(ang + spread) * len, y2 - Math.sin(ang + spread) * len],
  ];
}

/** A smooth path through the points (quadratic curves between midpoints). */
export function penPath(points: [number, number][]): string {
  if (points.length < 3) return `M${points[0][0]} ${points[0][1]} ${points.slice(1).map((p) => `L${p[0]} ${p[1]}`).join(' ')}`;
  let d = `M${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    d += ` Q${points[i][0].toFixed(2)} ${points[i][1].toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  return `${d} L${last[0].toFixed(2)} ${last[1].toFixed(2)}`;
}
