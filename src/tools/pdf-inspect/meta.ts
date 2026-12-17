import { PDFName, PDFDict, PDFStream, type PDFDocument } from '@cantoo/pdf-lib';
import { deref, dictOf, get, parsePdfDate, streamData, textStr } from './inspect.ts';

export const INFO_KEYS = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped'] as const;

export interface DocMeta {
  info: Record<string, string>;
  /** Extra, non-standard keys in the document information dictionary. */
  custom: Record<string, string>;
  created?: Date;
  modified?: Date;
  xmp: string | null;
  xmpSize: number;
  hasId: boolean;
}

export function infoDict(doc: PDFDocument): PDFDict | undefined {
  return dictOf(doc.context, doc.context.trailerInfo.Info);
}

export function readMeta(doc: PDFDocument): DocMeta {
  const ctx = doc.context;
  const info: Record<string, string> = {};
  const custom: Record<string, string> = {};
  const d = infoDict(doc);
  if (d) {
    for (const [k, v] of d.entries()) {
      const key = k.decodeText();
      const val = textStr(deref(ctx, v)) ?? String(deref(ctx, v) ?? '');
      if ((INFO_KEYS as readonly string[]).includes(key)) info[key] = val;
      else custom[key] = val;
    }
  }
  const m = get(ctx, doc.catalog, 'Metadata');
  let xmp: string | null = null;
  let xmpSize = 0;
  if (m instanceof PDFStream) {
    const bytes = streamData(m);
    if (bytes) {
      xmpSize = bytes.length;
      xmp = new TextDecoder().decode(bytes);
    }
  }
  return {
    info,
    custom,
    created: parsePdfDate(info.CreationDate),
    modified: parsePdfDate(info.ModDate),
    xmp,
    xmpSize,
    hasId: !!ctx.trailerInfo.ID,
  };
}

/** Reads one value from XMP, e.g. pdfaid:part. */
export function xmpValue(xmp: string | null, tag: string): string | undefined {
  if (!xmp) return undefined;
  const esc = tag.replace(':', '\\:');
  const attr = xmp.match(new RegExp(`${esc}\\s*=\\s*["']([^"']*)["']`));
  if (attr) return attr[1];
  const el = xmp.match(new RegExp(`<${esc}[^>]*>([\\s\\S]*?)</${esc}>`));
  if (!el) return undefined;
  const li = el[1].match(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/);
  return (li ? li[1] : el[1]).replace(/<[^>]+>/g, '').trim() || undefined;
}

export const removeKey = (d: PDFDict | undefined, key: string) => d?.delete(PDFName.of(key));
