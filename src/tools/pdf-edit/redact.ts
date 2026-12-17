import { pdfjs, renderPage } from '../../lib/pdfjs.ts';
import { loadPdfLib, newPdf, savePdf } from '../../lib/pdflib.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { newId, type BoxObj, type Obj, type PageEntry } from './editor/types.ts';

export const PRESETS = {
  email: { label: 'Email addresses', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  phone: { label: 'Phone numbers', re: /(?:\+?\d[\d\s().-]{6,}\d)/g },
  numbers: { label: 'Long numbers (cards, IDs)', re: /\b\d(?:[ -]?\d){7,}\b/g },
} as const;

export type PresetKey = keyof typeof PRESETS;

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Finds text on the pages and returns black boxes over every match. */
export async function findBoxes(pdf: LoadedPdf, pages: PageEntry[], terms: string[], presets: PresetKey[], wholeWord: boolean): Promise<BoxObj[]> {
  const res: RegExp[] = [];
  for (const t of terms.map((x) => x.trim()).filter(Boolean)) res.push(new RegExp(wholeWord ? `\\b${escapeRe(t)}\\b` : escapeRe(t), 'gi'));
  for (const p of presets) res.push(new RegExp(PRESETS[p].re.source, 'g'));
  if (!res.length) return [];
  const out: BoxObj[] = [];
  for (const entry of pages) {
    if (entry.src !== 0) continue;
    const page = await pdf.doc.getPage(entry.index + 1);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    for (const raw of content.items) {
      if (!('str' in raw) || !raw.str) continue;
      const it = raw as { str: string; transform: number[]; width: number };
      const tx = pdfjs.Util.transform(vp.transform, it.transform);
      const h = Math.hypot(tx[2], tx[3]) || 10;
      const len = Math.hypot(tx[0], tx[1]) || 1;
      const dir: [number, number] = [tx[0] / len, tx[1] / len];
      const up: [number, number] = [dir[1], -dir[0]];
      const width = it.width * vp.scale;
      for (const re of res) {
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(it.str))) {
          if (!m[0]) {
            re.lastIndex += 1;
            continue;
          }
          const a = (m.index / it.str.length) * width;
          const b = ((m.index + m[0].length) / it.str.length) * width;
          const xs: number[] = [];
          const ys: number[] = [];
          for (const along of [a, b]) {
            for (const across of [-0.28 * h, 0.98 * h]) {
              xs.push(tx[4] + dir[0] * along + up[0] * across);
              ys.push(tx[5] + dir[1] * along + up[1] * across);
            }
          }
          const x = Math.min(...xs) - 1;
          const y = Math.min(...ys) - 1;
          out.push({ id: newId(), page: entry.key, type: 'redact', x, y, w: Math.max(...xs) + 1 - x, h: Math.max(...ys) + 1 - y, stroke: '#000000', fill: '#000000', width: 0, opacity: 1 });
        }
      }
    }
  }
  return out;
}

/**
 * True redaction. Pages with a box are drawn to a picture with the boxes
 * burned in, so the covered text, images and links no longer exist. Other
 * pages are copied unchanged. A fresh file is written, so nothing from the
 * old pages is left behind inside it.
 */
export async function saveRedacted(pdf: LoadedPdf, pages: PageEntry[], objects: Obj[], dpi: number, keepMeta: boolean, progress: (m: string) => void): Promise<Blob> {
  const src = await loadPdfLib(pdf.bytes, pdf.password);
  const out = await newPdf();
  if (keepMeta) {
    const title = src.getTitle();
    const author = src.getAuthor();
    const subject = src.getSubject();
    if (title) out.setTitle(title);
    if (author) out.setAuthor(author);
    if (subject) out.setSubject(subject);
  }
  const scale = dpi / 72;
  for (const [i, entry] of pages.entries()) {
    const boxes = objects.filter((o) => o.page === entry.key && o.type === 'redact') as BoxObj[];
    if (!boxes.length) {
      progress(`Copying page ${i + 1} of ${pages.length}…`);
      const [copied] = await out.copyPages(src, [entry.index]);
      out.addPage(copied);
      continue;
    }
    progress(`Redacting page ${i + 1} of ${pages.length}…`);
    const canvas = await renderPage(pdf.doc, entry.index + 1, { scale });
    const sx = canvas.width / entry.w;
    const sy = canvas.height / entry.h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#000';
    for (const b of boxes) ctx.fillRect(Math.floor(b.x * sx), Math.floor(b.y * sy), Math.ceil(b.w * sx) + 1, Math.ceil(b.h * sy) + 1);
    const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((x) => (x ? res(x) : rej(new Error('The page picture could not be made.'))), 'image/jpeg', 0.92));
    const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const page = out.addPage([entry.w, entry.h]);
    page.drawImage(img, { x: 0, y: 0, width: entry.w, height: entry.h });
    canvas.width = 0;
  }
  progress('Saving…');
  return savePdf(out);
}
