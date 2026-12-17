import { pageLines, type PdfJsDoc, type TextLine } from '../../lib/pdfjs.ts';

const cache = new WeakMap<PdfJsDoc, Map<string, Promise<TextLine[]>>>();

/** Lines of a page, remembered so switching options is instant. */
export function linesOf(doc: PdfJsDoc, page: number, asShown = false): Promise<TextLine[]> {
  let m = cache.get(doc);
  if (!m) cache.set(doc, (m = new Map()));
  const key = `${page}${asShown ? 's' : ''}`;
  let p = m.get(key);
  if (!p) {
    p = doc.getPage(page).then((pg) => pageLines(pg, asShown));
    m.set(key, p);
  }
  return p;
}

export interface Para {
  text: string;
  /** 0 = body text, 1-3 = heading level */
  level: number;
  bold: boolean;
}

/** Joins lines into paragraphs and guesses headings from the font size. */
export function paragraphs(lines: TextLine[], bodySize: number): Para[] {
  const out: Para[] = [];
  let cur: { lines: TextLine[] } | null = null;
  const levelOf = (l: TextLine) => {
    const r = l.size / bodySize;
    if (l.text.length > 120) return 0;
    if (r >= 1.9) return 1;
    if (r >= 1.45) return 2;
    if (r >= 1.18 || (l.bold && l.text.length < 80 && r >= 1)) return 3;
    return 0;
  };
  const flush = () => {
    if (!cur) return;
    const first = cur.lines[0];
    let text = '';
    for (const l of cur.lines) {
      const t = l.text.replace(/\t/g, ' ').trim();
      if (text.endsWith('-') && /^[a-z]/.test(t)) text = text.slice(0, -1) + t;
      else text += (text ? ' ' : '') + t;
    }
    out.push({ text, level: levelOf(first), bold: cur.lines.every((l) => l.bold) });
    cur = null;
  };
  let prev: TextLine | null = null;
  for (const l of lines) {
    const lvl = levelOf(l);
    const gap = prev ? l.y - prev.y : 0;
    const newPara =
      !cur ||
      !prev ||
      lvl !== levelOf(prev) ||
      lvl > 0 ||
      gap > Math.max(l.size, prev.size) * 1.7 ||
      gap < 0 ||
      Math.abs(l.x - prev.x) > l.size * 3 ||
      /^([•\-–*]|\d+[.)])\s/.test(l.text.trim());
    if (newPara) {
      flush();
      cur = { lines: [] };
    }
    cur!.lines.push(l);
    prev = l;
  }
  flush();
  return out;
}

/** Most common font size, weighted by characters. */
export function bodySizeOf(all: TextLine[]): number {
  const count = new Map<number, number>();
  for (const l of all) count.set(l.size, (count.get(l.size) ?? 0) + l.text.length);
  let best = 11;
  let n = -1;
  for (const [s, c] of count) if (c > n) [best, n] = [s, c];
  return best || 11;
}

export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '');
}
