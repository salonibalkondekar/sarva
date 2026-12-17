// Draws a business document as a real PDF: selectable text, the right currency symbol, pages that break cleanly.
import { degrees, rgb, type PDFDocument, type PDFFont, type PDFImage, type PDFPage, type RGB } from '@cantoo/pdf-lib';
import { embedFonts, newPdf, PAGE_SIZES } from '../pdflib.ts';
import { qrMatrix } from '../qrdraw.ts';
import { MONEY, amountWords, intWords, parseExact } from '../calc/words.ts';
import { KINDS, fmtDate, fmtMoney, fmtQty, fmtRate, hoursText, stateName, totals, type Col, type Doc, type Look, type Totals } from './model.ts';

const INK = rgb(0.1, 0.12, 0.14);
const MUTED = rgb(0.4, 0.44, 0.48);
const LINE = rgb(0.85, 0.87, 0.89);
const WHITE = rgb(1, 1, 1);

function hex(h: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  const n = m ? parseInt(m[1], 16) : 0x0f766e;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const mix = (c: [number, number, number], t: number) => rgb(c[0] + (1 - c[0]) * t, c[1] + (1 - c[1]) * t, c[2] + (1 - c[2]) * t);
const lum = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

/** The amount in words, for any currency. */
export function totalInWords(x: number, currency: string): string {
  const p = parseExact(Math.abs(x).toFixed(2));
  if (!p) return '';
  const m = MONEY.find((c) => c.code === currency);
  let s: string;
  if (m) s = amountWords(p, m, 'words', true);
  else {
    let name = currency;
    try {
      name = new Intl.DisplayNames(['en'], { type: 'currency' }).of(currency) ?? currency;
    } catch {
      /* code it is */
    }
    const cents = Math.round((Math.abs(x) % 1) * 100);
    s = `${intWords(p.int)} ${name}${cents ? ` and ${cents}/100` : ''} only`;
  }
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return x < 0 ? `Minus ${s.charAt(0).toLowerCase()}${s.slice(1)}` : s;
}

/** Splits text into lines that fit a width. Honours line breaks; breaks very long words. */
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r/g, '').split('\n')) {
    const words = para.split(/(\s+)/).filter((w) => w.length);
    let line = '';
    for (const w of words) {
      const tryLine = line + w;
      if (font.widthOfTextAtSize(tryLine.trimEnd(), size) <= width || !line.trim()) {
        if (font.widthOfTextAtSize(tryLine.trim(), size) > width && !line.trim()) {
          // One word longer than the line: cut it.
          let chunk = '';
          for (const ch of w) {
            if (font.widthOfTextAtSize(chunk + ch, size) > width && chunk) {
              out.push(chunk);
              chunk = '';
            }
            chunk += ch;
          }
          line = chunk;
        } else line = tryLine;
      } else {
        out.push(line.trimEnd());
        line = /^\s+$/.test(w) ? '' : w;
      }
    }
    out.push(line.trimEnd());
  }
  while (out.length > 1 && out[out.length - 1] === '') out.pop();
  return out;
}

interface Ctx {
  doc: PDFDocument;
  f: Fonts;
  d: Doc;
  look: Look;
  t: Totals;
  W: number;
  H: number;
  M: number;
  acc: [number, number, number];
  accent: RGB;
  money: (x: number) => string;
  date: (iso: string) => string;
  page: PDFPage;
  y: number;
  pages: PDFPage[];
  logo?: PDFImage;
  sign?: PDFImage;
  copy?: string;
  /** Where the parties start on page 1: the stamp sits beside them. */
  stampAt?: number;
}

function text(c: Ctx, s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: RGB; align?: 'left' | 'right' | 'center'; page?: PDFPage } = {}) {
  const size = o.size ?? 9;
  const font = o.bold ? c.f.bold : c.f.regular;
  const w = font.widthOfTextAtSize(s, size);
  const dx = o.align === 'right' ? -w : o.align === 'center' ? -w / 2 : 0;
  (o.page ?? c.page).drawText(s, { x: x + dx, y: c.H - y, size, font, color: o.color ?? INK });
  return w;
}
const rule = (c: Ctx, x1: number, x2: number, y: number, color: RGB = LINE, thickness = 0.75) => c.page.drawLine({ start: { x: x1, y: c.H - y }, end: { x: x2, y: c.H - y }, thickness, color });
const box = (c: Ctx, x: number, y: number, w: number, h: number, color: RGB) => c.page.drawRectangle({ x, y: c.H - y - h, width: w, height: h, color });

function newPage(c: Ctx) {
  c.page = c.doc.addPage([c.W, c.H]);
  c.pages.push(c.page);
  c.y = c.M;
}
/** Room for h more points on this page, or start a new one. */
function room(c: Ctx, h: number) {
  if (c.y + h > c.H - c.M - 18) newPage(c);
}

function partyLines(c: Ctx, p: Doc['from'], withState: boolean): string[] {
  const l: string[] = [];
  if (p.address.trim()) l.push(...p.address.trim().split('\n'));
  if (withState && p.state) l.push(`State: ${stateName(p.state)} (${p.state})`);
  if (p.phone.trim()) l.push(p.phone.trim());
  if (p.email.trim()) l.push(p.email.trim());
  if (p.taxId.trim()) l.push(`${c.d.taxLabel.trim() || 'Tax ID'}: ${p.taxId.trim().toUpperCase()}`);
  return l;
}

/** A block of name + lines, wrapped to a width. Returns its height. */
function partyBlock(c: Ctx, label: string, p: Doc['from'], x: number, y: number, w: number, withState: boolean, draw = true): number {
  let yy = y;
  if (label) {
    if (draw) text(c, label.toUpperCase(), x, yy + 8, { size: 7.5, bold: true, color: MUTED });
    yy += 14;
  }
  if (p.name.trim()) {
    for (const ln of wrap(p.name.trim(), c.f.bold, 10.5, w)) {
      if (draw) text(c, ln, x, yy + 10, { size: 10.5, bold: true });
      yy += 14;
    }
  }
  for (const raw of partyLines(c, p, withState)) {
    for (const ln of wrap(raw, c.f.regular, 9, w)) {
      if (draw) text(c, ln, x, yy + 9, { size: 9, color: rgb(0.25, 0.28, 0.32) });
      yy += 12.5;
    }
  }
  return yy - y;
}

function metaRows(c: Ctx): [string, string][] {
  const { d } = c;
  const k = KINDS[d.kind];
  const rows: [string, string][] = [];
  const noLabel = d.kind === 'quote' ? 'Quote no.' : d.kind === 'po' ? 'PO no.' : d.kind === 'packing' ? 'Order no.' : d.kind === 'expense' ? 'Report no.' : d.kind === 'receipt' ? 'Receipt no.' : d.kind === 'credit' ? 'Credit note no.' : d.kind === 'bill' ? 'Bill no.' : 'Invoice no.';
  if (d.number.trim()) rows.push([noLabel, d.number.trim()]);
  if (d.date) rows.push([d.kind === 'receipt' ? 'Date paid' : 'Date', c.date(d.date)]);
  if (k.date2 && d.date2) rows.push([k.date2, c.date(d.date2)]);
  if (k.ref && d.ref.trim()) rows.push(['Against invoice', d.ref.trim() + (d.refDate ? ` (${c.date(d.refDate)})` : '')]);
  if (k.method && d.method) rows.push(['Paid by', d.method]);
  if (k.gst) {
    if (d.pos) rows.push(['Place of supply', `${stateName(d.pos)} (${d.pos})`]);
    rows.push(['Reverse charge', d.reverse ? 'Yes' : 'No']);
  }
  for (const f of d.fields) if (f.label.trim() || f.value.trim()) rows.push([f.label.trim(), f.value.trim()]);
  return rows;
}

function drawHeader(c: Ctx) {
  const { d, look, W, M } = c;
  const k = KINDS[d.kind];
  const title = (d.kind === 'gst' ? 'Tax Invoice' : k.title).toUpperCase();
  const meta = metaRows(c);
  const band = look.template === 'band';
  const minimal = look.template === 'minimal';
  const onAccent = lum(c.acc) > 0.6 ? INK : WHITE;
  let top = M;

  if (band) {
    const bh = 64;
    c.page.drawRectangle({ x: 0, y: c.H - bh - 0, width: W, height: bh, color: c.accent });
    text(c, title, M, 40, { size: 20, bold: true, color: onAccent });
    if (c.copy) text(c, c.copy, W - M, 40, { size: 8.5, bold: true, color: onAccent, align: 'right' });
    top = bh + 22;
  }

  // Left: logo and business.
  const leftW = W * 0.5 - M;
  let ly = top;
  if (c.logo) {
    const s = Math.min(150 / c.logo.width, 54 / c.logo.height);
    c.page.drawImage(c.logo, { x: M, y: c.H - ly - c.logo.height * s, width: c.logo.width * s, height: c.logo.height * s });
    ly += c.logo.height * s + 10;
  }
  ly += partyBlock(c, d.kind === 'expense' ? 'Employee' : '', d.from, M, ly, leftW, !!k.gst);

  // Right: title, then the details.
  let ry = top;
  const rx = W - M;
  if (!band) {
    text(c, title, rx, ry + 18, { size: minimal ? 15 : 20, bold: true, color: minimal ? INK : c.accent, align: 'right' });
    ry += minimal ? 26 : 30;
    if (c.copy) {
      text(c, c.copy, rx, ry + 4, { size: 8, bold: true, color: MUTED, align: 'right' });
      ry += 14;
    }
  }
  const labW = Math.max(0, ...meta.map(([l]) => c.f.regular.widthOfTextAtSize(l, 8.5)));
  for (const [l, v] of meta) {
    const vw = Math.max(60, W * 0.42 - labW - 12);
    const lines = wrap(v, c.f.bold, 9, vw);
    text(c, l, rx - vw - 10, ry + 9, { size: 8.5, color: MUTED, align: 'right' });
    lines.forEach((ln, i) => text(c, ln, rx, ry + 9 + i * 12, { size: 9, bold: true, align: 'right' }));
    ry += 6 + lines.length * 12;
  }

  c.y = Math.max(ly, ry) + 14;
  if (look.template === 'classic') rule(c, M, W - M, c.y, c.accent, 1.5);
  else rule(c, M, W - M, c.y);
  c.y += 16;

  // Parties.
  c.stampAt = c.y;
  const cols: [string, Doc['to']][] = [];
  if (d.to.name.trim() || d.to.address.trim()) cols.push([k.toLabel, d.to]);
  if (k.shipLabel && d.useShipTo && (d.shipTo.name.trim() || d.shipTo.address.trim())) cols.push([k.shipLabel, d.shipTo]);
  if (cols.length) {
    const gap = 24;
    const w = (W - 2 * M - gap * 2) / 3;
    let h = 0;
    cols.forEach(([label, p], i) => (h = Math.max(h, partyBlock(c, label, p, M + i * (w + gap), c.y, i === 0 && cols.length === 1 ? w * 1.6 : w, !!k.gst))));
    c.y += h + 14;
  }
  if (d.kind === 'credit' && d.reason.trim()) {
    text(c, 'REASON', M, c.y + 8, { size: 7.5, bold: true, color: MUTED });
    c.y += 14;
    for (const ln of wrap(d.reason.trim(), c.f.regular, 9, W - 2 * M)) {
      text(c, ln, M, c.y + 9, { size: 9 });
      c.y += 12.5;
    }
    c.y += 10;
  }
}

interface ColSpec {
  key: Col;
  label: string;
  w: number;
  align: 'left' | 'right';
}

function columns(c: Ctx): ColSpec[] {
  const { d, t } = c;
  const k = KINDS[d.kind];
  const width: Partial<Record<Col, number>> = { hsn: 52, sku: 62, qty: 46, price: 72, disc: 40, tax: 40, amount: 82, date: 62, category: 72, hours: 44, rate: 66, ordered: 52, shipped: 52 };
  const label: Record<Col, string> = { desc: d.kind === 'timesheet' ? 'Work' : 'Description', hsn: 'HSN/SAC', sku: 'SKU', qty: 'Qty', price: 'Price', disc: 'Disc.', tax: k.gst ? 'GST' : 'Tax', amount: 'Amount', date: 'Date', category: 'Category', hours: 'Hours', rate: 'Rate', ordered: 'Ordered', shipped: 'Shipped' };
  const keep = k.cols.filter((col) => {
    if (col === 'disc') return t.lines.some((l) => l.discount);
    if (col === 'tax') return !!k.gst || (k.tax && d.taxMode === 'line');
    if (col === 'hsn') return t.lines.some((l) => l.item.hsn.trim());
    if (col === 'sku') return t.lines.some((l) => l.item.sku.trim());
    if (col === 'date') return t.lines.some((l) => l.item.date);
    return true;
  });
  const fixed = keep.filter((x) => x !== 'desc').reduce((a, x) => a + (width[x] ?? 0), 0);
  const avail = c.W - 2 * c.M;
  return keep.map((key) => ({ key, label: label[key], w: key === 'desc' ? Math.max(120, avail - fixed) : width[key]!, align: key === 'desc' || key === 'hsn' || key === 'sku' || key === 'date' || key === 'category' ? 'left' : 'right' }));
}

function cell(c: Ctx, l: Totals['lines'][number], key: Col): string {
  const it = l.item;
  switch (key) {
    case 'qty':
      return `${fmtQty(l.qty)}${it.unit.trim() ? ` ${it.unit.trim()}` : ''}`;
    case 'price':
    case 'rate':
      return Number.isFinite(it.price) ? c.money(it.price) : '';
    case 'disc':
      return l.discount ? fmtRate(it.disc) : '';
    case 'tax':
      return fmtRate(l.rate);
    case 'amount':
      return c.money(l.amount);
    case 'hsn':
      return it.hsn.trim();
    case 'sku':
      return it.sku.trim();
    case 'date':
      return it.date ? c.date(it.date) : '';
    case 'category':
      return it.category;
    case 'hours':
      return hoursText(l.qty);
    case 'ordered':
      return fmtQty(l.qty);
    case 'shipped':
      return Number.isFinite(it.shipped) ? fmtQty(it.shipped) : '';
    default:
      return it.desc;
  }
}

function tableHead(c: Ctx, cols: ColSpec[]) {
  const { M, W } = c;
  const band = c.look.template === 'band';
  const minimal = c.look.template === 'minimal';
  const h = 20;
  if (!minimal) box(c, M, c.y, W - 2 * M, h, band ? c.accent : mix(c.acc, 0.88));
  const color = band ? (lum(c.acc) > 0.6 ? INK : WHITE) : minimal ? MUTED : INK;
  let x = M;
  for (const col of cols) {
    const pad = 6;
    text(c, col.label, col.align === 'right' ? x + col.w - pad : x + pad, c.y + 13.5, { size: 8, bold: true, color, align: col.align });
    x += col.w;
  }
  if (minimal) rule(c, M, W - M, c.y + h, INK, 0.75);
  c.y += h;
}

function drawTable(c: Ctx) {
  const cols = columns(c);
  const pad = 6;
  room(c, 60);
  tableHead(c, cols);
  const rows = c.t.lines;
  if (!rows.length) {
    text(c, 'No items yet', c.M + pad, c.y + 16, { size: 9, color: MUTED });
    c.y += 26;
  }
  rows.forEach((l, i) => {
    const lines: Record<string, string[]> = {};
    let hgt = 0;
    for (const col of cols) {
      const v = cell(c, l, col.key);
      lines[col.key] = col.key === 'desc' || col.key === 'category' ? wrap(v, c.f.regular, 9, col.w - pad * 2) : [v];
      if (col.key === 'desc' && l.item.detail.trim()) lines.detail = wrap(l.item.detail.trim(), c.f.regular, 8, col.w - pad * 2);
      hgt = Math.max(hgt, lines[col.key].length * 12 + (col.key === 'desc' && lines.detail ? lines.detail.length * 10.5 + 1 : 0));
    }
    const rowH = hgt + 12;
    if (c.y + rowH > c.H - c.M - 18) {
      newPage(c);
      tableHead(c, cols);
    }
    if (i % 2 === 1 && c.look.template !== 'minimal') box(c, c.M, c.y, c.W - 2 * c.M, rowH, rgb(0.975, 0.98, 0.983));
    let x = c.M;
    for (const col of cols) {
      const tx = col.align === 'right' ? x + col.w - pad : x + pad;
      lines[col.key].forEach((ln, j) => text(c, ln, tx, c.y + 15 + j * 12, { size: 9, align: col.align }));
      if (col.key === 'desc' && lines.detail) lines.detail.forEach((ln, j) => text(c, ln, tx, c.y + 15 + lines.desc.length * 12 + j * 10.5, { size: 8, color: MUTED }));
      x += col.w;
    }
    c.y += rowH;
    rule(c, c.M, c.W - c.M, c.y);
  });
  c.y += 10;
}

function totalRows(c: Ctx): { label: string; value: string; strong?: boolean; big?: boolean }[] {
  const { d, t } = c;
  const k = KINDS[d.kind];
  const m = c.money;
  const r: { label: string; value: string; strong?: boolean; big?: boolean }[] = [];
  if (d.kind === 'packing') {
    r.push({ label: 'Items ordered', value: fmtQty(t.units.ordered) }, { label: 'Items shipped', value: fmtQty(t.units.shipped), strong: true });
    if (t.units.ordered > t.units.shipped) r.push({ label: 'To follow', value: fmtQty(t.units.ordered - t.units.shipped) });
    return r;
  }
  if (d.kind === 'timesheet') r.push({ label: 'Total hours', value: hoursText(t.hours) });
  const extra = t.discount || t.taxLines.length || t.shipping || t.roundOff;
  if (extra) r.push({ label: 'Subtotal', value: m(t.subtotal) });
  if (t.discount) r.push({ label: d.discKind === 'pct' ? `Discount (${fmtRate(d.discount)})` : 'Discount', value: `−${m(t.discount)}` });
  if ((t.discount || d.inclusive) && t.taxLines.length) r.push({ label: 'Taxable amount', value: m(t.taxable) });
  for (const tl of t.taxLines) r.push({ label: `${tl.name} ${fmtRate(tl.rate)}`, value: m(tl.amount) });
  if (t.shipping) r.push({ label: 'Shipping', value: m(t.shipping) });
  if (t.roundOff) r.push({ label: 'Round off', value: `${t.roundOff > 0 ? '+' : '−'}${m(Math.abs(t.roundOff))}` });
  const totalLabel = d.kind === 'expense' ? 'Total expenses' : d.kind === 'credit' ? 'Total credit' : d.kind === 'receipt' ? 'Amount received' : 'Total';
  r.push({ label: totalLabel, value: m(t.total), strong: true, big: true });
  if (d.kind === 'expense') {
    if (t.paid) {
      r.push({ label: 'Less advance', value: `−${m(t.paid)}` });
      r.push({ label: t.balance >= 0 ? 'To reimburse' : 'To return', value: m(Math.abs(t.balance)), strong: true });
    }
  } else if (k.paid && t.paid) {
    r.push({ label: 'Paid', value: `−${m(t.paid)}` }, { label: 'Balance due', value: m(t.balance), strong: true });
  }
  return r;
}

function drawQr(c: Ctx, data: string, x: number, y: number, size: number) {
  const { m } = qrMatrix(data, 'M');
  if (!m) return;
  const q = size / (m.size + 2);
  box(c, x, y, size, size, WHITE);
  for (let r = 0; r < m.size; r++) for (let col = 0; col < m.size; col++) if (m.data[r][col]) box(c, x + (col + 1) * q, y + (r + 1) * q, q + 0.05, q + 0.05, INK);
}

function drawFooterBlocks(c: Ctx) {
  const { d, t, W, M } = c;
  const k = KINDS[d.kind];
  const rows = totalRows(c);
  const tw = 230;
  const tx = W - M - tw;
  const totalsH = rows.reduce((a, r) => a + (r.big ? 26 : 18), 0) + 4;

  // Left column: words, payment, notes, terms.
  const lw = tx - M - 24;
  const left: { label?: string; body: string; qr?: string }[] = [];
  if (c.look.words && k.money && t.total) left.push({ label: 'Amount in words', body: totalInWords(d.kind === 'expense' ? t.total : t.balance && k.paid && t.paid ? t.total : t.total, c.look.currency) });
  if (k.pay && (d.upi.trim() || d.bank.trim() || d.payLink.trim())) {
    const bits: string[] = [];
    if (d.upi.trim()) bits.push(`UPI: ${d.upi.trim()}`);
    if (d.bank.trim()) bits.push(d.bank.trim());
    if (d.payLink.trim()) bits.push(d.payLink.trim());
    const due = k.paid ? t.balance : t.total;
    const qr = d.upi.trim() && c.look.currency === 'INR' ? `upi://pay?pa=${encodeURIComponent(d.upi.trim()).replace(/%40/g, '@')}${d.from.name.trim() ? `&pn=${encodeURIComponent(d.from.name.trim())}` : ''}${due > 0 ? `&am=${due.toFixed(2)}` : ''}&cu=INR${d.number.trim() ? `&tn=${encodeURIComponent(d.number.trim())}` : ''}` : d.payLink.trim() ? d.payLink.trim() : undefined;
    left.push({ label: 'How to pay', body: bits.join('\n'), qr });
  }
  if (d.notes.trim()) left.push({ label: 'Notes', body: d.notes.trim() });
  if (d.terms.trim() && d.kind !== 'packing' && d.kind !== 'expense') left.push({ label: d.kind === 'quote' ? 'Terms' : 'Terms and conditions', body: d.terms.trim() });

  // Totals go first, beside whatever fits.
  room(c, Math.min(totalsH + (k.sign ? 80 : 0), 360));
  const startY = c.y;
  let ty = c.y;
  if (k.money || d.kind === 'packing') {
    for (const r of rows) {
      const h = r.big ? 26 : 18;
      if (r.big) {
        box(c, tx, ty + 2, tw, h - 2, c.look.template === 'minimal' ? rgb(0.95, 0.955, 0.96) : mix(c.acc, 0.88));
        text(c, r.label, tx + 8, ty + 18, { size: 10.5, bold: true });
        text(c, r.value, W - M - 8, ty + 18, { size: 11.5, bold: true, align: 'right', color: c.look.template === 'minimal' ? INK : c.accent });
      } else {
        text(c, r.label, tx + 8, ty + 12.5, { size: 9, color: r.strong ? INK : rgb(0.25, 0.28, 0.32), bold: r.strong });
        text(c, r.value, W - M - 8, ty + 12.5, { size: 9, bold: r.strong, align: 'right' });
      }
      ty += h;
    }
    if (d.inclusive && t.taxLines.length) {
      text(c, 'Prices include tax', W - M - 8, ty + 10, { size: 7.5, color: MUTED, align: 'right' });
      ty += 12;
    }
  }
  ty += 14;
  ty += drawSign(c, tx, ty, tw);

  // Left blocks, flowing onto new pages if needed.
  let ly = startY;
  for (const b of left) {
    const qrSize = b.qr ? 78 : 0;
    const bodyW = lw - (qrSize ? qrSize + 12 : 0);
    const lines = wrap(b.body, c.f.regular, 8.5, Math.max(80, bodyW));
    const h = 14 + Math.max(lines.length * 11.5, qrSize) + 12;
    if (ly + h > c.H - M - 18) {
      newPage(c);
      ly = c.y;
      ty = c.y;
    }
    if (b.label) text(c, b.label.toUpperCase(), M, ly + 8, { size: 7.5, bold: true, color: MUTED });
    lines.forEach((ln, i) => text(c, ln, M, ly + 22 + i * 11.5, { size: 8.5, color: rgb(0.22, 0.25, 0.29) }));
    if (b.qr) {
      drawQr(c, b.qr, M + lw - qrSize, ly + 12, qrSize);
    }
    ly += h;
  }
  c.y = Math.max(ty, ly) + 8;

  // Expense categories.
  if (d.kind === 'expense' && t.categories.length > 1) {
    room(c, 20 + t.categories.length * 15);
    text(c, 'BY CATEGORY', M, c.y + 8, { size: 7.5, bold: true, color: MUTED });
    c.y += 14;
    for (const cat of t.categories) {
      text(c, cat.name, M, c.y + 10, { size: 9 });
      text(c, c.money(cat.amount), M + 200, c.y + 10, { size: 9, align: 'right' });
      c.y += 14;
    }
    c.y += 10;
  }

  // A line for the other side to sign.
  if (k.accept || d.kind === 'expense') {
    room(c, 50);
    const sy = c.y + 30;
    rule(c, M, M + 200, sy, rgb(0.55, 0.58, 0.62));
    text(c, d.kind === 'expense' ? 'Approved by' : 'Accepted by (name, signature, date)', M, sy + 12, { size: 8, color: MUTED });
    c.y = sy + 20;
  }
}

/** Your signature, in the right-hand column. Returns its height. */
function drawSign(c: Ctx, sx: number, sy: number, sw: number): number {
  const { d } = c;
  const k = KINDS[d.kind];
  if (!k.sign) return 0;
  const h = 62;
  if (c.sign) {
    const s = Math.min(sw / c.sign.width, 40 / c.sign.height);
    c.page.drawImage(c.sign, { x: sx + (sw - c.sign.width * s) / 2, y: c.H - (sy + 42), width: c.sign.width * s, height: c.sign.height * s });
  } else if (d.signName.trim()) {
    text(c, d.signName.trim(), sx + sw / 2, sy + 36, { size: 13, color: rgb(0.2, 0.24, 0.3), align: 'center' });
  }
  rule(c, sx, sx + sw, sy + 44, rgb(0.55, 0.58, 0.62));
  const who = d.signName.trim() && c.sign ? `${d.signName.trim()} · ${k.sign}` : k.sign;
  const full = d.kind === 'gst' || d.kind === 'invoice' || d.kind === 'proforma' || d.kind === 'timesheet' ? `${who}${d.from.name.trim() ? `, for ${d.from.name.trim()}` : ''}` : who;
  wrap(full, c.f.regular, 8, sw).forEach((ln, i) => text(c, ln, sx + sw, sy + 56 + i * 10, { size: 8, color: MUTED, align: 'right' }));
  return h + 10;
}

function drawHsn(c: Ctx) {
  const { d, t, W, M } = c;
  const k = KINDS[d.kind];
  if (k.gst && t.hsn.length) {
    const head = t.interState ? ['HSN/SAC', 'Taxable value', 'IGST rate', 'IGST', 'Total tax'] : ['HSN/SAC', 'Taxable value', 'CGST', 'SGST', 'Total tax'];
    const ws = [0.2, 0.22, 0.2, 0.2, 0.18].map((f) => f * (W - 2 * M));
    room(c, 40 + t.hsn.length * 16);
    text(c, 'TAX SUMMARY', M, c.y + 8, { size: 7.5, bold: true, color: MUTED });
    c.y += 14;
    box(c, M, c.y, W - 2 * M, 18, rgb(0.95, 0.955, 0.96));
    let x = M;
    head.forEach((h, i) => {
      text(c, h, i ? x + ws[i] - 6 : x + 6, c.y + 12.5, { size: 7.5, bold: true, align: i ? 'right' : 'left' });
      x += ws[i];
    });
    c.y += 18;
    for (const h of t.hsn) {
      const half = Math.round((h.tax / 2) * 100) / 100;
      const cells = t.interState ? [h.hsn || '—', c.money(h.taxable), fmtRate(h.rate), c.money(h.tax), c.money(h.tax)] : [h.hsn || '—', c.money(h.taxable), `${fmtRate(h.rate / 2)} · ${c.money(half)}`, `${fmtRate(h.rate / 2)} · ${c.money(h.tax - half)}`, c.money(h.tax)];
      x = M;
      cells.forEach((v, i) => {
        text(c, v, i ? x + ws[i] - 6 : x + 6, c.y + 12, { size: 8, align: i ? 'right' : 'left' });
        x += ws[i];
      });
      c.y += 16;
      rule(c, M, W - M, c.y);
    }
    c.y += 12;
  }

}

function drawStamp(c: Ctx, page: PDFPage) {
  const s = c.d.stamp;
  if (!s) return;
  const word = s.toUpperCase();
  const color = s === 'paid' ? rgb(0.09, 0.5, 0.25) : s === 'draft' ? rgb(0.45, 0.48, 0.52) : rgb(0.75, 0.15, 0.15);
  const size = 26;
  const w = c.f.bold.widthOfTextAtSize(word, size);
  const cx = c.W - c.M - 95;
  const cy = (c.stampAt ?? 150) + 42;
  const ang = 14;
  const rad = (ang * Math.PI) / 180;
  const bw = w + 28;
  const bh = size + 14;
  // Rotate around the centre of the box.
  const ox = cx - (bw / 2) * Math.cos(rad) + (bh / 2) * Math.sin(rad);
  const oy = c.H - cy - (bw / 2) * Math.sin(rad) - (bh / 2) * Math.cos(rad);
  page.drawRectangle({ x: ox, y: oy, width: bw, height: bh, borderColor: color, borderWidth: 2.5, rotate: degrees(ang), opacity: 0, borderOpacity: 0.75 });
  const tx = ox + 14 * Math.cos(rad) - 9 * Math.sin(rad);
  const ty = oy + 14 * Math.sin(rad) + 9 * Math.cos(rad) + 2;
  page.drawText(word, { x: tx, y: ty, size, font: c.f.bold, color, rotate: degrees(ang), opacity: 0.75 });
}

async function embedImage(doc: PDFDocument, dataUrl: string): Promise<PDFImage | undefined> {
  if (!dataUrl) return undefined;
  try {
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1] ?? ''), (ch) => ch.charCodeAt(0));
    return /^data:image\/jpe?g/.test(dataUrl) ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
  } catch {
    return undefined;
  }
}

/** A narrow till roll (80 mm): one column, height to fit. */
function drawRoll(c: Ctx) {
  const { d, t, W } = c;
  const M = 12;
  const k = KINDS[d.kind];
  const cx = W / 2;
  const line = (s: string, o: { size?: number; bold?: boolean; align?: 'left' | 'right' | 'center'; color?: RGB } = {}) => {
    const size = o.size ?? 8.5;
    const ls = wrap(s, o.bold ? c.f.bold : c.f.regular, size, W - 2 * M);
    for (const l of ls) {
      text(c, l, o.align === 'center' ? cx : o.align === 'right' ? W - M : M, c.y + size, { size, bold: o.bold, align: o.align, color: o.color });
      c.y += size + 3.5;
    }
  };
  const pair = (l: string, v: string, bold = false, size = 8.5) => {
    text(c, l, M, c.y + size, { size, bold });
    text(c, v, W - M, c.y + size, { size, bold, align: 'right' });
    c.y += size + 4;
  };
  const dash = () => {
    c.page.drawLine({ start: { x: M, y: c.H - c.y - 3 }, end: { x: W - M, y: c.H - c.y - 3 }, thickness: 0.6, color: MUTED, dashArray: [2, 2] });
    c.y += 8;
  };
  c.y = 14;
  if (c.logo) {
    const s = Math.min(110 / c.logo.width, 40 / c.logo.height);
    c.page.drawImage(c.logo, { x: cx - (c.logo.width * s) / 2, y: c.H - c.y - c.logo.height * s, width: c.logo.width * s, height: c.logo.height * s });
    c.y += c.logo.height * s + 6;
  }
  if (d.from.name.trim()) line(d.from.name.trim(), { size: 11, bold: true, align: 'center' });
  for (const l of partyLines(c, d.from, false)) line(l, { size: 7.5, align: 'center', color: rgb(0.25, 0.28, 0.32) });
  c.y += 4;
  line((d.kind === 'gst' ? 'Tax Invoice' : k.title).toUpperCase(), { size: 9.5, bold: true, align: 'center' });
  for (const [l, v] of metaRows(c)) pair(l, v, false, 7.5);
  if (d.to.name.trim()) pair(k.toLabel, d.to.name.trim(), false, 7.5);
  if (d.to.phone.trim()) pair('Phone', d.to.phone.trim(), false, 7.5);
  dash();
  for (const l of t.lines) {
    line(l.item.desc || '—', { size: 8.5 });
    if (k.money) pair(`  ${fmtQty(l.qty)}${l.item.unit ? ` ${l.item.unit}` : ''} × ${Number.isFinite(l.item.price) ? c.money(l.item.price) : ''}`, c.money(l.amount), false, 8);
    else pair('  Qty', fmtQty(l.qty), false, 8);
  }
  dash();
  for (const r of totalRows(c)) pair(r.label, r.value, !!r.strong, r.big ? 10.5 : 8.5);
  if (c.look.words && k.money && t.total) {
    c.y += 2;
    line(totalInWords(t.total, c.look.currency), { size: 7.5, color: MUTED });
  }
  if (k.pay && d.upi.trim() && c.look.currency === 'INR') {
    c.y += 6;
    const due = k.paid ? t.balance : t.total;
    drawQr(c, `upi://pay?pa=${encodeURIComponent(d.upi.trim()).replace(/%40/g, '@')}${d.from.name.trim() ? `&pn=${encodeURIComponent(d.from.name.trim())}` : ''}${due > 0 ? `&am=${due.toFixed(2)}` : ''}&cu=INR`, cx - 45, c.y, 90);
    c.y += 94;
    line(`UPI: ${d.upi.trim()}`, { size: 7.5, align: 'center' });
  }
  if (d.notes.trim()) {
    c.y += 4;
    line(d.notes.trim(), { size: 7.5, align: 'center', color: rgb(0.25, 0.28, 0.32) });
  }
  c.y += 14;
}

/** Builds the PDF. Returns its bytes and page count. */
export async function renderDoc(d: Doc, look: Look): Promise<{ bytes: Uint8Array; pages: number }> {
  const doc = await newPdf();
  const f = await embedFonts(doc, ['regular', 'bold']);
  const chars = new Set(f.regular.getCharacterSet());
  const has = (s: string) => [...s].every((ch) => chars.has(ch.codePointAt(0)!) || ch === ' ' || ch === ' ' || ch === ' ');
  const t = totals(d, look.currency);
  const acc = hex(look.accent);
  const roll = look.paper === 'roll';
  const [W, H] = roll ? [226.77, 4000] : (PAGE_SIZES[look.paper] ?? PAGE_SIZES.a4).size;
  const base: Omit<Ctx, 'page' | 'y' | 'pages'> = {
    doc,
    f,
    d,
    look,
    t,
    W,
    H,
    M: look.paper === 'a5' ? 30 : 42,
    acc,
    accent: rgb(...acc),
    money: (x) => fmtMoney(x, look.currency, (ch) => has(ch)),
    date: (iso) => fmtDate(iso, look.dates),
    logo: await embedImage(doc, d.logo),
    sign: await embedImage(doc, d.signature),
  };
  const title = `${KINDS[d.kind].title} ${d.number}`.trim();
  doc.setTitle(title);
  if (d.from.name.trim()) doc.setAuthor(d.from.name.trim());

  if (roll) {
    const page = doc.addPage([W, H]);
    const c: Ctx = { ...base, page, y: 0, pages: [page] };
    drawRoll(c);
    const used = Math.min(H, Math.max(200, c.y));
    page.setMediaBox(0, H - used, W, used);
    page.setCropBox(0, H - used, W, used);
    return { bytes: await doc.save(), pages: 1 };
  }

  const copies = d.kind === 'gst' ? Math.max(1, Math.min(3, d.copies)) : 1;
  const copyNames = ['Original for recipient', 'Duplicate for transporter', 'Triplicate for supplier'];
  for (let i = 0; i < copies; i++) {
    const page = doc.addPage([W, H]);
    const c: Ctx = { ...base, page, y: base.M, pages: [page], copy: copies > 1 ? copyNames[i].toUpperCase() : undefined };
    drawHeader(c);
    drawTable(c);
    if (KINDS[d.kind].gst && c.t.hsn.length) drawHsn(c);
    drawFooterBlocks(c);
    drawStamp(c, c.pages[0]);
    const n = c.pages.length;
    c.pages.forEach((p, j) => {
      const foot = n > 1 ? `${title} · Page ${j + 1} of ${n}` : '';
      if (foot) text(c, foot, W / 2, H - 20, { size: 7.5, color: MUTED, align: 'center', page: p });
    });
  }
  return { bytes: await doc.save(), pages: doc.getPageCount() };
}
