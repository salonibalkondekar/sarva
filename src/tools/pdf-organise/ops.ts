import { degrees, PDFDict, PDFName, PDFNumber, PDFString, PDFHexString, type PDFDocument, type PDFRef } from '@cantoo/pdf-lib';
import { loadPdfLib, newPdf, savePdf } from '../../lib/pdflib.ts';

export interface Source {
  bytes: Uint8Array;
  password?: string;
}

export interface PagePick {
  /** Index into sources; -1 adds a blank page. */
  src: number;
  /** 0-based page index in that source. */
  index: number;
  /** Extra clockwise turn in degrees. */
  rotate?: number;
}

/** Builds a new PDF from pages of one or more PDFs, in the given order. */
export async function buildFromPages(
  sources: Source[],
  picks: PagePick[],
  opts: { title?: string; bookmarks?: { title: string; at: number }[]; progress?: (m: string) => void } = {},
): Promise<Blob> {
  const out = await newPdf();
  const loaded = new Map<number, PDFDocument>();
  for (const src of new Set(picks.map((p) => p.src).filter((s) => s >= 0))) {
    opts.progress?.(`Reading file ${src + 1}…`);
    loaded.set(src, await loadPdfLib(sources[src].bytes, sources[src].password));
  }
  // Copy each source's pages in one go (shared fonts and images are copied once).
  const copied = new Map<string, ReturnType<PDFDocument['getPage']>>();
  for (const [src, doc] of loaded) {
    const wanted = [...new Set(picks.filter((p) => p.src === src).map((p) => p.index))];
    opts.progress?.(`Copying pages from file ${src + 1}…`);
    const pages = await out.copyPages(doc, wanted);
    wanted.forEach((idx, k) => copied.set(`${src}:${idx}`, pages[k]));
  }
  const usedOnce = new Set<string>();
  let lastSize: [number, number] = [595.28, 841.89];
  for (const p of picks) {
    if (p.src < 0) {
      const blank = out.addPage(lastSize);
      if (p.rotate) blank.setRotation(degrees(p.rotate % 360));
      continue;
    }
    const key = `${p.src}:${p.index}`;
    let page = copied.get(key)!;
    if (usedOnce.has(key)) {
      // The same page used twice needs its own copy.
      [page] = await out.copyPages(loaded.get(p.src)!, [p.index]);
    }
    usedOnce.add(key);
    out.addPage(page);
    const { width, height } = page.getSize();
    lastSize = [width, height];
    if (p.rotate) page.setRotation(degrees((page.getRotation().angle + p.rotate + 360) % 360));
  }
  if (opts.title) out.setTitle(opts.title);
  if (opts.bookmarks?.length) addBookmarks(out, opts.bookmarks);
  opts.progress?.('Saving…');
  return savePdf(out);
}

/** Adds a flat list of bookmarks (the outline shown in a PDF reader's sidebar). */
export function addBookmarks(doc: PDFDocument, marks: { title: string; at: number }[]) {
  const ctx = doc.context;
  const pages = doc.getPages();
  const outlineRef = ctx.nextRef();
  const refs: PDFRef[] = marks.map(() => ctx.nextRef());
  marks.forEach((m, i) => {
    const page = pages[Math.min(m.at, pages.length - 1)];
    const dict = ctx.obj({
      Title: PDFHexString.fromText(m.title),
      Parent: outlineRef,
      Dest: ctx.obj([page.ref, PDFName.of('Fit')]),
    }) as PDFDict;
    if (i > 0) dict.set(PDFName.of('Prev'), refs[i - 1]);
    if (i < marks.length - 1) dict.set(PDFName.of('Next'), refs[i + 1]);
    ctx.assign(refs[i], dict);
  });
  const outline = ctx.obj({ Type: 'Outlines', Count: PDFNumber.of(marks.length) }) as PDFDict;
  if (refs.length) {
    outline.set(PDFName.of('First'), refs[0]);
    outline.set(PDFName.of('Last'), refs[refs.length - 1]);
  }
  ctx.assign(outlineRef, outline);
  doc.catalog.set(PDFName.of('Outlines'), outlineRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  void PDFString;
}
