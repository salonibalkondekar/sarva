import { PDFArray, PDFDict, PDFName, PDFStream, type PDFDocument } from '@cantoo/pdf-lib';
import { dictOf, get, nameStr, pageDicts, pageResources, resourceEntries } from './inspect.ts';

/**
 * Visits every resource dictionary a page uses: its own, those of form
 * XObjects it draws (nested), and those of its annotations' appearances.
 */
export function eachPageResources(doc: PDFDocument, fn: (pageIndex: number, res: PDFDict, where: 'page' | 'form' | 'annotation') => void) {
  const ctx = doc.context;
  const R = PDFName.of('Resources');
  pageDicts(doc).forEach((page, i) => {
    const seen = new Set<PDFDict>();
    const visit = (res: PDFDict | undefined, where: 'page' | 'form' | 'annotation', depth: number) => {
      if (!res || seen.has(res) || depth > 12) return;
      seen.add(res);
      fn(i, res, where);
      for (const x of resourceEntries(ctx, res, 'XObject')) {
        if (x.obj instanceof PDFStream && nameStr(get(ctx, x.obj.dict, 'Subtype')) === 'Form') visit(dictOf(ctx, x.obj.dict.get(R)), 'form', depth + 1);
      }
    };
    visit(pageResources(ctx, page), 'page', 0);
    const annots = get(ctx, page, 'Annots');
    if (!(annots instanceof PDFArray)) return;
    for (const a of annots.asArray()) {
      const ap = dictOf(ctx, get(ctx, dictOf(ctx, a), 'AP'));
      if (!ap) continue;
      for (const key of ['N', 'R', 'D']) {
        const v = get(ctx, ap, key);
        const streams: PDFStream[] = [];
        if (v instanceof PDFStream) streams.push(v);
        else if (v instanceof PDFDict) for (const [, s] of v.entries()) { const st = ctx.lookup(s); if (st instanceof PDFStream) streams.push(st); }
        for (const st of streams) visit(dictOf(ctx, st.dict.get(R)), 'annotation', 1);
      }
    }
  });
}
