import { renderPage, type PdfJsDoc } from '../../lib/pdfjs.ts';

// Page pictures are drawn a few at a time and remembered, so scrolling a
// long document stays smooth.
const cache = new WeakMap<PdfJsDoc, Map<string, Promise<string>>>();
let running = 0;
const queue: (() => void)[] = [];

function slot(): Promise<() => void> {
  return new Promise((resolve) => {
    const go = () => {
      running += 1;
      resolve(() => {
        running -= 1;
        queue.shift()?.();
      });
    };
    if (running < 3) go();
    else queue.push(go);
  });
}

export function thumbUrl(doc: PdfJsDoc, page: number, width: number, rotate = 0): Promise<string> {
  let m = cache.get(doc);
  if (!m) cache.set(doc, (m = new Map()));
  const key = `${page}:${width}:${rotate}`;
  let p = m.get(key);
  if (!p) {
    p = (async () => {
      const done = await slot();
      try {
        const canvas = await renderPage(doc, page, { width, rotate });
        const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('thumb'))), 'image/jpeg', 0.85));
        return URL.createObjectURL(blob);
      } finally {
        done();
      }
    })();
    p.catch(() => m!.delete(key));
    m.set(key, p);
  }
  return p;
}
