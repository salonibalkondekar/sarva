// Low-level helpers for reading a PDF's insides with pdf-lib.
import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  decodePDFRawStream,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from '@cantoo/pdf-lib';
import { loadPdfLib } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

export { PDFArray, PDFBool, PDFDict, PDFHexString, PDFName, PDFNull, PDFNumber, PDFRawStream, PDFRef, PDFStream, PDFString };

const libCache = new WeakMap<LoadedPdf, Promise<PDFDocument>>();
/** pdf-lib view of a loaded PDF, opened once and shared by the tool. */
export function libDoc(pdf: LoadedPdf): Promise<PDFDocument> {
  let p = libCache.get(pdf);
  if (!p) {
    p = loadPdfLib(pdf.bytes, pdf.password);
    libCache.set(pdf, p);
  }
  return p;
}

export function deref(ctx: PDFContext, o: PDFObject | undefined): PDFObject | undefined {
  let cur = o;
  for (let i = 0; i < 10 && cur instanceof PDFRef; i += 1) cur = ctx.lookup(cur);
  return cur;
}

export function dictOf(ctx: PDFContext, o: PDFObject | undefined): PDFDict | undefined {
  const v = deref(ctx, o);
  if (v instanceof PDFDict) return v;
  if (v instanceof PDFStream) return v.dict;
  return undefined;
}

export function arrOf(ctx: PDFContext, o: PDFObject | undefined): PDFArray | undefined {
  const v = deref(ctx, o);
  return v instanceof PDFArray ? v : undefined;
}

export function get(ctx: PDFContext, d: PDFDict | undefined, key: string): PDFObject | undefined {
  if (!d) return undefined;
  return deref(ctx, d.get(PDFName.of(key)));
}

export function nameStr(o: PDFObject | undefined): string | undefined {
  return o instanceof PDFName ? o.decodeText() : undefined;
}

export function textStr(o: PDFObject | undefined): string | undefined {
  if (o instanceof PDFString || o instanceof PDFHexString) {
    try {
      return o.decodeText();
    } catch {
      return o.asString();
    }
  }
  if (o instanceof PDFName) return o.decodeText();
  return undefined;
}

export function numVal(o: PDFObject | undefined): number | undefined {
  return o instanceof PDFNumber ? o.asNumber() : undefined;
}

/** Decoded bytes of a stream, or null when its filter is not supported (e.g. images). */
export function streamData(s: PDFObject | undefined): Uint8Array | null {
  if (s instanceof PDFRawStream) {
    try {
      return decodePDFRawStream(s).decode();
    } catch {
      return null;
    }
  }
  if (s instanceof PDFStream) {
    try {
      return s.getContents();
    } catch {
      return null;
    }
  }
  return null;
}

export function filtersOf(ctx: PDFContext, d: PDFDict): string[] {
  const f = get(ctx, d, 'Filter');
  if (f instanceof PDFName) return [f.decodeText()];
  if (f instanceof PDFArray) return f.asArray().map((x) => nameStr(deref(ctx, x)) ?? '?');
  return [];
}

/** Size an object takes in the file, roughly (stream data as stored, plus its dictionary). */
export function objectSize(o: PDFObject): number {
  try {
    if (o instanceof PDFRawStream) return o.contents.length + o.dict.sizeInBytes() + 20;
    if (o instanceof PDFStream) return o.getContentsSize() + o.dict.sizeInBytes() + 20;
    return o.sizeInBytes() + 16;
  } catch {
    return 0;
  }
}

/** Parses a PDF date like D:20240131120000+01'00' */
export function parsePdfDate(s: string | undefined): Date | undefined {
  if (!s) return undefined;
  const m = s.match(/^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Zz+\-])?(\d{2})?'?(\d{2})?/);
  if (!m) return undefined;
  const [, y, mo = '01', d = '01', h = '00', mi = '00', se = '00', tz, th = '00', tm = '00'] = m;
  let iso = `${y}-${mo}-${d}T${h}:${mi}:${se}`;
  if (tz === '+' || tz === '-') iso += `${tz}${th}:${tm}`;
  else iso += 'Z';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function fmtDate(d: Date | undefined): string {
  if (!d) return '';
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** All page dictionaries in order, from the page tree. */
export function pageDicts(doc: PDFDocument): PDFDict[] {
  return doc.getPages().map((p) => p.node as unknown as PDFDict);
}

/** Resources of a page, including those inherited from parent nodes. */
export function pageResources(ctx: PDFContext, page: PDFDict): PDFDict | undefined {
  let node: PDFDict | undefined = page;
  for (let i = 0; node && i < 30; i += 1) {
    const r = dictOf(ctx, node.get(PDFName.of('Resources')));
    if (r) return r;
    node = dictOf(ctx, node.get(PDFName.of('Parent')));
  }
  return undefined;
}

/** Entries of a resource sub-dictionary, e.g. Font or XObject: [name, object, ref?]. */
export function resourceEntries(ctx: PDFContext, res: PDFDict | undefined, kind: string): { name: string; obj: PDFObject | undefined; ref?: PDFRef }[] {
  const d = dictOf(ctx, res?.get(PDFName.of(kind)));
  if (!d) return [];
  return d.entries().map(([k, v]) => ({ name: k.decodeText(), obj: deref(ctx, v), ref: v instanceof PDFRef ? v : undefined }));
}

/** Walks a name tree (e.g. EmbeddedFiles) and returns its [key, value] pairs. */
export function nameTree(ctx: PDFContext, root: PDFDict | undefined): { key: string; value: PDFObject | undefined }[] {
  const out: { key: string; value: PDFObject | undefined }[] = [];
  const seen = new Set<PDFDict>();
  const walk = (node: PDFDict | undefined, depth: number) => {
    if (!node || seen.has(node) || depth > 30) return;
    seen.add(node);
    const names = arrOf(ctx, node.get(PDFName.of('Names')));
    if (names) {
      const a = names.asArray();
      for (let i = 0; i + 1 < a.length; i += 2) out.push({ key: textStr(deref(ctx, a[i])) ?? '', value: deref(ctx, a[i + 1]) });
    }
    const kids = arrOf(ctx, node.get(PDFName.of('Kids')));
    kids?.asArray().forEach((k) => walk(dictOf(ctx, k), depth + 1));
  };
  walk(root, 0);
  return out;
}

/** Turns bytes into text if they look like text, else null. */
export function asText(bytes: Uint8Array, max = 20000): string | null {
  const slice = bytes.subarray(0, max);
  let bad = 0;
  for (const b of slice) if (b < 9 || (b > 13 && b < 32)) bad += 1;
  if (bad > slice.length * 0.05) return null;
  return new TextDecoder('latin1').decode(slice);
}

export function hexDump(bytes: Uint8Array, max = 512): string {
  const lines: string[] = [];
  for (let i = 0; i < Math.min(bytes.length, max); i += 16) {
    const row = bytes.subarray(i, Math.min(i + 16, bytes.length));
    const hex = Array.from(row, (b) => b.toString(16).padStart(2, '0')).join(' ');
    const asc = Array.from(row, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
    lines.push(`${i.toString(16).padStart(6, '0')}  ${hex.padEnd(47)}  ${asc}`);
  }
  return lines.join('\n');
}
