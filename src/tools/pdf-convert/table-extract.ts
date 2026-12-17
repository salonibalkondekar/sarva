import type { PdfJsDoc } from '../../lib/pdfjs.ts';

interface Item {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

async function items(doc: PdfJsDoc, n: number): Promise<Item[]> {
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const out: Item[] = [];
  for (const raw of content.items) {
    if (!('str' in raw) || !raw.str.trim()) continue;
    const it = raw as { str: string; transform: number[]; width: number; height: number };
    const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
    const h = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
    out.push({ str: it.str, x, y, w: it.width, h });
  }
  return out;
}

export type Cell = string | number;

function asValue(s: string): Cell {
  const t = s.trim();
  if (/^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(t)) {
    const n = Number(t.replace(/,/g, ''));
    if (Number.isFinite(n) && !(t.length > 1 && t.startsWith('0') && !t.startsWith('0.'))) return n;
  }
  return t;
}

/** Text of a page arranged as rows and columns. */
export async function pageTable(doc: PdfJsDoc, n: number): Promise<Cell[][]> {
  const list = await items(doc, n);
  if (!list.length) return [];
  list.sort((a, b) => a.y - b.y || a.x - b.x);
  // Rows: items whose baselines are close together.
  const rows: Item[][] = [];
  for (const it of list) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - it.y) < Math.min(row[0].h, it.h) * 0.5) row.push(it);
    else rows.push([it]);
  }
  // Cells: items in a row that touch become one cell.
  const cellRows = rows.map((r) => {
    r.sort((a, b) => a.x - b.x);
    const cells: { x: number; end: number; text: string }[] = [];
    for (const it of r) {
      const last = cells[cells.length - 1];
      if (last && it.x - last.end < it.h * 0.9) {
        last.text += (it.x - last.end > it.h * 0.15 && !last.text.endsWith(' ') ? ' ' : '') + it.str;
        last.end = Math.max(last.end, it.x + it.w);
      } else cells.push({ x: it.x, end: it.x + it.w, text: it.str });
    }
    return cells;
  });
  // Columns: cluster the cells' left edges across the page.
  const lefts = cellRows.flat().map((c) => c.x).sort((a, b) => a - b);
  const cols: number[] = [];
  const tol = 12;
  for (const x of lefts) {
    if (!cols.length || x - cols[cols.length - 1] > tol) cols.push(x);
  }
  return cellRows.map((cells) => {
    const row: Cell[] = [];
    for (const c of cells) {
      let k = 0;
      for (let i = 0; i < cols.length; i += 1) if (cols[i] <= c.x + tol / 2) k = i;
      while (row.length < k) row.push('');
      const v = asValue(c.text);
      if (row.length > k) row[row.length - 1] = `${row[row.length - 1]} ${c.text}`.trim();
      else row.push(v);
    }
    return row;
  });
}
