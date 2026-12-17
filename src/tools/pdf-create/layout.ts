// Lays out a simple document model (paragraphs, headings, lists, tables,
// code, images) onto PDF pages as real, selectable text. Used by Text,
// Markdown, HTML, Word and Excel to PDF.
import { PDFName, PDFString, rgb, type PDFDocument, type PDFFont, type PDFImage, type PDFPage, type RGB } from '@cantoo/pdf-lib';
import { embedFont, hexToRgb, mm, newPdf, PAGE_SIZES, savePdf, type FontFace } from '../../lib/pdflib.ts';

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  mono?: boolean;
  /** #rrggbb */
  color?: string;
  /** Highlight behind the text, #rrggbb */
  bg?: string;
  link?: string;
  underline?: boolean;
  strike?: boolean;
  /** Size relative to the surrounding text (1 = same). */
  size?: number;
}

export type Align = 'left' | 'center' | 'right' | 'justify';

export interface Cell {
  runs: Run[];
  header?: boolean;
  align?: Align;
  colspan?: number;
  bg?: string;
}

export type Block =
  | { t: 'p'; runs: Run[]; align?: Align; size?: number; indent?: number }
  | { t: 'h'; level: number; runs: Run[]; align?: Align }
  | { t: 'list'; ordered: boolean; start?: number; items: { blocks: Block[]; checked?: boolean }[] }
  | { t: 'quote'; blocks: Block[] }
  | { t: 'code'; text: string }
  /** Preformatted text, e.g. a whole .txt file: spacing kept, optional line numbers. */
  | { t: 'pre'; text: string; mono?: boolean; lineNumbers?: boolean }
  | { t: 'hr' }
  | { t: 'table'; rows: { cells: Cell[]; header?: boolean }[]; widths?: number[]; grid?: boolean; fit?: boolean; repeatHeader?: boolean }
  | { t: 'image'; bytes: Uint8Array; kind: 'png' | 'jpg'; width?: number; height?: number; align?: Align }
  | { t: 'break' };

export interface LayoutOptions {
  pageSize: string;
  orientation: 'portrait' | 'landscape';
  /** Margin on all sides in mm. */
  marginMm: number;
  fontSize: number;
  lineHeight?: number;
  /** Default face for body text. */
  font?: 'sans' | 'mono';
  pageNumbers?: boolean;
  title?: string;
}

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
  mono: PDFFont;
}

interface Seg {
  text: string;
  font: PDFFont;
  size: number;
  color: RGB;
  width: number;
  link?: string;
  underline?: boolean;
  strike?: boolean;
  bg?: RGB;
  space?: boolean;
}

interface Line {
  segs: Seg[];
  width: number;
  size: number;
  /** Extra marker drawn before the line (list bullets). */
  hard?: boolean;
}

const INK = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.42, 0.44, 0.48);
const RULE = rgb(0.8, 0.82, 0.85);
const CODE_BG = rgb(0.955, 0.96, 0.965);
const LINK = rgb(0.05, 0.4, 0.75);
const HEAD_BG = rgb(0.93, 0.94, 0.95);
const HEADING_SIZE = [0, 2, 1.6, 1.3, 1.12, 1, 0.92];

/** Which font files a document needs, so only those are loaded. */
function facesUsed(blocks: Block[], mono: boolean): Set<FontFace> {
  const used = new Set<FontFace>(['regular', 'bold']);
  if (mono) used.add('mono');
  const runs = (rs: Run[]) =>
    rs.forEach((r) => {
      if (r.mono) used.add('mono');
      else if (r.bold && r.italic) used.add('boldItalic');
      else if (r.italic) used.add('italic');
    });
  const walk = (bs: Block[]) =>
    bs.forEach((b) => {
      if (b.t === 'p' || b.t === 'h') runs(b.runs);
      else if (b.t === 'list') b.items.forEach((i) => walk(i.blocks));
      else if (b.t === 'quote') walk(b.blocks);
      else if (b.t === 'code' || (b.t === 'pre' && b.mono)) used.add('mono');
      else if (b.t === 'table') b.rows.forEach((r) => r.cells.forEach((c) => runs(c.runs)));
    });
  walk(blocks);
  return used;
}

export async function layoutPdf(blocks: Block[], opts: LayoutOptions, progress?: (m: string) => void): Promise<Blob> {
  const doc = await newPdf();
  await layoutInto(doc, blocks, opts, progress);
  if (opts.title) doc.setTitle(opts.title);
  return savePdf(doc);
}

export async function layoutInto(doc: PDFDocument, blocks: Block[], opts: LayoutOptions, progress?: (m: string) => void) {
  progress?.('Loading fonts…');
  const used = facesUsed(blocks, opts.font === 'mono');
  const loaded: Partial<Record<FontFace, PDFFont>> = {};
  for (const f of used) loaded[f] = await embedFont(doc, f);
  const fonts: Fonts = {
    regular: loaded.regular!,
    bold: loaded.bold!,
    italic: loaded.italic ?? loaded.regular!,
    boldItalic: loaded.boldItalic ?? loaded.bold!,
    mono: loaded.mono ?? loaded.regular!,
  };
  progress?.('Laying out pages…');
  const lay = new Layouter(doc, fonts, opts);
  await lay.blocks(blocks, 0);
  lay.finish();
}

class Layouter {
  page!: PDFPage;
  y = 0;
  W: number;
  H: number;
  m: number;
  size: number;
  lh: number;
  body: PDFFont;
  pages: PDFPage[] = [];
  images = new Map<Uint8Array, PDFImage>();
  /** Space wanted before the next block (collapses with previous). */
  gap = 0;

  constructor(
    public doc: PDFDocument,
    public f: Fonts,
    public o: LayoutOptions,
  ) {
    const [w, h] = (PAGE_SIZES[o.pageSize] ?? PAGE_SIZES.a4).size;
    [this.W, this.H] = o.orientation === 'landscape' ? [h, w] : [w, h];
    this.m = mm(o.marginMm);
    this.size = o.fontSize;
    this.lh = o.lineHeight ?? 1.4;
    this.body = o.font === 'mono' ? f.mono : f.regular;
    this.newPage();
  }

  get top() {
    return this.H - this.m;
  }
  get bottom() {
    return this.m + (this.o.pageNumbers ? this.size * 1.6 : 0);
  }
  get width() {
    return this.W - 2 * this.m;
  }

  newPage() {
    this.page = this.doc.addPage([this.W, this.H]);
    this.pages.push(this.page);
    this.y = this.top;
    this.gap = 0;
  }

  /** Makes sure h points fit below the cursor; starts a new page if not. */
  need(h: number) {
    if (this.y - h < this.bottom && this.y < this.top - 0.5) this.newPage();
  }

  space(pt: number) {
    this.gap = Math.max(this.gap, pt);
  }

  applyGap() {
    if (this.y < this.top - 0.5) this.y -= this.gap;
    this.gap = 0;
  }

  fontFor(r: Run): PDFFont {
    if (r.mono) return this.f.mono;
    if (r.bold && r.italic) return this.f.boldItalic;
    if (r.bold) return this.f.bold;
    if (r.italic) return this.f.italic;
    return this.body;
  }

  /** Breaks runs into lines no wider than width. */
  lines(runs: Run[], width: number, size: number, opts: { keepSpaces?: boolean; defaults?: Partial<Run> } = {}): Line[] {
    type Piece = Seg & { brk?: boolean };
    const pieces: Piece[] = [];
    for (const raw of runs) {
      const r = { ...opts.defaults, ...raw };
      const font = this.fontFor(r);
      const sz = size * (r.size ?? 1);
      const color = r.link ? LINK : r.color ? hexToRgb(r.color) : INK;
      const text = clean(r.text);
      const parts = opts.keepSpaces ? text.split(/(\n| )/) : text.split(/(\n|\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (part === '\n') {
          pieces.push({ text: '', font, size: sz, color, width: 0, brk: true });
          continue;
        }
        const space = /^\s+$/.test(part);
        const t = space && !opts.keepSpaces ? ' ' : part;
        pieces.push({ text: t, font, size: sz, color, width: safeWidth(font, t, sz), link: r.link, underline: r.underline || !!r.link, strike: r.strike, bg: r.bg ? hexToRgb(r.bg) : undefined, space });
      }
    }
    const out: Line[] = [];
    let cur: Seg[] = [];
    let curW = 0;
    let maxSize = size;
    const push = (hard = false) => {
      while (!opts.keepSpaces && cur.length && cur[cur.length - 1].space) curW -= cur.pop()!.width;
      out.push({ segs: cur, width: curW, size: maxSize, hard });
      cur = [];
      curW = 0;
      maxSize = size;
    };
    // Group pieces into words: a word may span runs (e.g. **bold**ly).
    let i = 0;
    while (i < pieces.length) {
      const p = pieces[i];
      if (p.brk) {
        push(true);
        i += 1;
        continue;
      }
      if (p.space) {
        if (cur.length || opts.keepSpaces) {
          if (opts.keepSpaces && curW + p.width > width && cur.length) push();
          cur.push(p);
          curW += p.width;
        }
        i += 1;
        continue;
      }
      const word: Piece[] = [];
      while (i < pieces.length && !pieces[i].space && !pieces[i].brk) word.push(pieces[i++]);
      const ww = word.reduce((s, x) => s + x.width, 0);
      if (curW + ww > width && cur.length) push();
      if (ww > width) {
        // Too long for any line: break it letter by letter.
        for (const wp of word) {
          let buf = '';
          for (const ch of Array.from(wp.text)) {
            const w = safeWidth(wp.font, buf + ch, wp.size);
            if (curW + w > width && (buf || cur.length)) {
              if (buf) cur.push({ ...wp, text: buf, width: safeWidth(wp.font, buf, wp.size) });
              curW += buf ? safeWidth(wp.font, buf, wp.size) : 0;
              push();
              buf = ch;
            } else buf += ch;
          }
          if (buf) {
            const w = safeWidth(wp.font, buf, wp.size);
            cur.push({ ...wp, text: buf, width: w });
            curW += w;
            maxSize = Math.max(maxSize, wp.size);
          }
        }
        continue;
      }
      for (const wp of word) {
        cur.push(wp);
        curW += wp.width;
        maxSize = Math.max(maxSize, wp.size);
      }
    }
    if (cur.length || !out.length) push();
    return out;
  }

  /** Draws a line with its left edge at x and baseline at y. */
  drawLine(line: Line, x: number, y: number, width: number, align: Align = 'left', last = true) {
    let gapExtra = 0;
    let dx = 0;
    if (align === 'center') dx = (width - line.width) / 2;
    else if (align === 'right') dx = width - line.width;
    else if (align === 'justify' && !last && !line.hard) {
      const spaces = line.segs.filter((s) => s.space).length;
      if (spaces) gapExtra = (width - line.width) / spaces;
    }
    let cx = x + Math.max(0, dx);
    // Neighbouring pieces in the same style are drawn as one string (spaces
    // included), so copied text comes out with normal spacing.
    let buf: { text: string; x: number; font: PDFFont; size: number; color: RGB } | null = null;
    const flush = () => {
      if (buf && buf.text.trim()) this.page.drawText(buf.text.replace(/\s+$/, ''), { x: buf.x, y, size: buf.size, font: buf.font, color: buf.color });
      buf = null;
    };
    for (const s of line.segs) {
      const w = s.width + (s.space ? gapExtra : 0);
      if (s.bg) this.page.drawRectangle({ x: cx, y: y - s.size * 0.25, width: w, height: s.size * 1.15, color: s.bg });
      const same = buf && !gapExtra && buf.font === s.font && buf.size === s.size && sameColor(buf.color, s.color);
      if (!same) {
        flush();
        if (!s.space || !gapExtra) buf = { text: s.space && gapExtra ? '' : s.text, x: cx, font: s.font, size: s.size, color: s.color };
        if (s.space && gapExtra) buf = null;
      } else buf!.text += s.text;
      if (s.underline && s.text) this.page.drawLine({ start: { x: cx, y: y - s.size * 0.12 }, end: { x: cx + w, y: y - s.size * 0.12 }, thickness: Math.max(0.4, s.size / 18), color: s.color });
      if (s.strike && s.text) this.page.drawLine({ start: { x: cx, y: y + s.size * 0.3 }, end: { x: cx + w, y: y + s.size * 0.3 }, thickness: Math.max(0.4, s.size / 18), color: s.color });
      if (s.link && !s.space) this.link(s.link, cx, y - s.size * 0.25, w, s.size * 1.15);
      cx += w;
    }
    flush();
  }

  link(url: string, x: number, y: number, w: number, h: number) {
    if (!/^(https?:|mailto:)/i.test(url)) return;
    const ctx = this.doc.context;
    const annot = ctx.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [x, y, x + w, y + h],
      Border: [0, 0, 0],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) },
    });
    this.page.node.addAnnot(ctx.register(annot));
    void PDFName;
  }

  /** Lays out a paragraph's lines, moving to new pages as needed. */
  paragraph(runs: Run[], x: number, width: number, size: number, align: Align = 'left', opts: { keepSpaces?: boolean; defaults?: Partial<Run>; bar?: boolean } = {}) {
    this.applyGap();
    const lines = this.lines(runs, width, size, opts);
    lines.forEach((ln, k) => {
      const h = ln.size * this.lh;
      this.need(h);
      const base = this.y - ln.size * 0.95 - (h - ln.size * 1.2) / 2;
      this.drawLine(ln, x, base, width, align, k === lines.length - 1);
      this.y -= h;
    });
  }

  async blocks(bs: Block[], indent: number) {
    for (const b of bs) await this.block(b, indent);
  }

  async block(b: Block, indent: number) {
    const x = this.m + indent;
    const width = this.width - indent;
    const s = this.size;
    switch (b.t) {
      case 'p': {
        const sz = s * (b.size ?? 1);
        if (!b.runs.some((r) => r.text.trim())) {
          this.applyGap();
          this.need(sz * this.lh);
          this.y -= sz * this.lh;
          this.space(0);
          return;
        }
        this.paragraph(b.runs, x + (b.indent ?? 0), width - (b.indent ?? 0), sz, b.align);
        this.space(sz * 0.6);
        return;
      }
      case 'h': {
        const sz = s * (HEADING_SIZE[b.level] ?? 1);
        this.space(sz * (b.level <= 2 ? 0.9 : 0.7));
        this.applyGap();
        this.need(sz * this.lh * 2.2); // keep a heading with the text after it
        this.paragraph(b.runs, x, width, sz, b.align, { defaults: { bold: true } });
        if (b.level <= 2) {
          this.y -= sz * 0.15;
          this.page.drawLine({ start: { x, y: this.y }, end: { x: x + width, y: this.y }, thickness: 0.6, color: RULE });
        }
        this.space(sz * 0.45);
        return;
      }
      case 'list': {
        this.applyGap();
        const ind = s * 1.6;
        let n = b.start ?? 1;
        for (const item of b.items) {
          this.need(s * this.lh);
          const markerY = this.y - s * 0.95 - (s * this.lh - s * 1.2) / 2;
          const startPage = this.page;
          const label = b.ordered ? `${n}.` : '•';
          const mx = x + ind - 4;
          if (item.checked !== undefined) {
            const bx = x + ind - s * 1.1;
            this.page.drawRectangle({ x: bx, y: markerY - 1, width: s * 0.75, height: s * 0.75, borderColor: MUTED, borderWidth: 0.8 });
            if (item.checked) {
              this.page.drawLine({ start: { x: bx + s * 0.14, y: markerY + s * 0.35 }, end: { x: bx + s * 0.32, y: markerY + s * 0.12 }, thickness: 1.1, color: INK });
              this.page.drawLine({ start: { x: bx + s * 0.32, y: markerY + s * 0.12 }, end: { x: bx + s * 0.64, y: markerY + s * 0.62 }, thickness: 1.1, color: INK });
            }
          } else {
            const lw = safeWidth(this.body, label, s);
            this.page.drawText(label, { x: mx - lw, y: markerY, size: s, font: this.body, color: b.ordered ? INK : MUTED });
          }
          void startPage;
          this.gap = 0;
          const inner = item.blocks.length ? item.blocks : [{ t: 'p', runs: [{ text: '' }] } as Block];
          for (const [k, ib] of inner.entries()) {
            await this.block(ib, indent + ind);
            if (k < inner.length - 1) this.space(s * 0.3);
          }
          this.gap = Math.min(this.gap, s * 0.25);
          n += 1;
        }
        this.space(s * 0.6);
        return;
      }
      case 'quote': {
        this.applyGap();
        const startY = this.y;
        const startPage = this.pages.length;
        this.gap = 0;
        await this.blocks(b.blocks, indent + s * 1.2);
        this.gap = 0;
        // Draw the bar on every page the quote touched.
        for (let p = startPage - 1; p < this.pages.length; p += 1) {
          const pg = this.pages[p];
          const y1 = p === startPage - 1 ? startY : this.top;
          const y2 = p === this.pages.length - 1 ? this.y + s * 0.2 : this.bottom;
          pg.drawRectangle({ x: x + 2, y: y2, width: 2.5, height: Math.max(0, y1 - y2), color: RULE });
        }
        this.space(s * 0.6);
        return;
      }
      case 'code':
      case 'pre': {
        const code = b.t === 'code';
        const mono = code || (b.t === 'pre' && !!b.mono);
        const sz = code ? s * 0.88 : s;
        const pad = code ? 6 : 0;
        const numbered = b.t === 'pre' && b.lineNumbers;
        const srcLines = clean(b.text).replace(/\n$/, '').split('\n');
        const numW = numbered ? safeWidth(this.f.mono, String(srcLines.length), sz * 0.85) + 10 : 0;
        this.applyGap();
        const innerW = width - 2 * pad - numW;
        const h = sz * (code ? 1.35 : this.lh);
        let freshTop = true;
        srcLines.forEach((src, li) => {
          const wrapped = this.lines([{ text: src || ' ', mono }], innerW, sz, { keepSpaces: true });
          wrapped.forEach((ln, k) => {
            const last = li === srcLines.length - 1 && k === wrapped.length - 1;
            if (this.y - h - (freshTop ? pad : 0) - (last ? pad : 0) < this.bottom && this.y < this.top - 0.5) {
              this.newPage();
              freshTop = true;
            }
            const topPad = freshTop ? pad : 0;
            const botPad = last ? pad : 0;
            if (code) this.page.drawRectangle({ x, y: this.y - topPad - h - botPad, width, height: topPad + h + botPad, color: CODE_BG });
            this.y -= topPad;
            freshTop = false;
            const base = this.y - sz * 0.95 - (h - sz * 1.2) / 2;
            if (numbered && k === 0) {
              const label = String(li + 1);
              this.page.drawText(label, { x: x + numW - 10 - safeWidth(this.f.mono, label, sz * 0.85), y: base, size: sz * 0.85, font: this.f.mono, color: MUTED });
            }
            this.drawLine(ln, x + pad + numW, base, innerW);
            this.y -= h + botPad;
          });
        });
        this.space(s * 0.7);
        return;
      }
      case 'hr': {
        this.space(s * 0.6);
        this.applyGap();
        this.need(s);
        this.page.drawLine({ start: { x, y: this.y - s * 0.4 }, end: { x: x + width, y: this.y - s * 0.4 }, thickness: 0.8, color: RULE });
        this.y -= s * 0.8;
        this.space(s * 0.6);
        return;
      }
      case 'break':
        if (this.y < this.top - 0.5) this.newPage();
        return;
      case 'image': {
        let img = this.images.get(b.bytes);
        try {
          if (!img) {
            img = b.kind === 'png' ? await this.doc.embedPng(b.bytes) : await this.doc.embedJpg(b.bytes);
            this.images.set(b.bytes, img);
          }
        } catch {
          return; // a broken picture is skipped, not fatal
        }
        let w = b.width ? b.width * 0.75 : img.width * 0.75;
        let h = b.height ? b.height * 0.75 : b.width ? (img.height / img.width) * w : img.height * 0.75;
        const maxH = this.top - this.bottom;
        const k = Math.min(1, width / w, maxH / h);
        w *= k;
        h *= k;
        this.applyGap();
        this.need(h);
        const ix = b.align === 'center' ? x + (width - w) / 2 : b.align === 'right' ? x + width - w : x;
        this.page.drawImage(img, { x: ix, y: this.y - h, width: w, height: h });
        this.y -= h;
        this.space(s * 0.6);
        return;
      }
      case 'table':
        this.applyGap();
        this.table(b, x, width);
        this.space(s * 0.8);
        return;
    }
  }

  table(b: Extract<Block, { t: 'table' }>, x: number, avail: number) {
    const rows = b.rows.filter((r) => r.cells.length);
    if (!rows.length) return;
    const cols = Math.max(...rows.map((r) => r.cells.reduce((n, c) => n + (c.colspan ?? 1), 0)));
    let sz = this.size * 0.92;
    const pad = 4;
    const grid = b.grid !== false;
    // Natural and minimum widths per column.
    const measure = (size: number) => {
      const nat = Array(cols).fill(0);
      const min = Array(cols).fill(0);
      for (const r of rows) {
        let c = 0;
        for (const cell of r.cells) {
          const span = cell.colspan ?? 1;
          if (span === 1) {
            const font = (run: Run) => this.fontFor({ ...run, bold: run.bold || cell.header || r.header });
            for (const para of splitRuns(cell.runs)) {
              const w = para.reduce((s2, run) => s2 + safeWidth(font(run), clean(run.text), size * (run.size ?? 1)), 0);
              nat[c] = Math.max(nat[c], w + 2 * pad);
            }
            for (const run of cell.runs)
              for (const word of clean(run.text).split(/\s+/)) min[c] = Math.max(min[c], Math.min(safeWidth(font(run), word, size), 140) + 2 * pad);
          }
          c += span;
        }
      }
      return { nat, min };
    };
    let widths: number[];
    if (b.widths && b.widths.length >= cols) {
      widths = b.widths.slice(0, cols);
      const total = widths.reduce((a, c) => a + c, 0);
      if (total > avail || b.fit) {
        const k = avail / total;
        if (k < 1) sz = Math.max(4, sz * Math.max(k, 0.45));
        widths = widths.map((w) => w * k);
      }
    } else {
      let { nat, min } = measure(sz);
      if (b.fit) {
        const total = nat.reduce((a, c) => a + c, 0);
        if (total > avail) {
          const k = Math.max(0.5, avail / total);
          sz *= k;
          ({ nat, min } = measure(sz));
        }
      }
      const sumNat = nat.reduce((a, c) => a + c, 0);
      const sumMin = min.reduce((a, c) => a + c, 0);
      if (sumNat <= avail) widths = b.fit ? nat : nat.map((w) => w + (avail - sumNat) / cols);
      else if (sumMin >= avail) widths = min.map((w) => (w / sumMin) * avail);
      else widths = min.map((w, i) => w + ((avail - sumMin) * (nat[i] - min[i])) / Math.max(1, sumNat - sumMin));
    }
    const tableW = widths.reduce((a, c) => a + c, 0);
    const lh = 1.3;
    const layoutRow = (r: (typeof rows)[number]) => {
      let c = 0;
      return r.cells.map((cell) => {
        const span = cell.colspan ?? 1;
        const cx = x + widths.slice(0, c).reduce((a, w) => a + w, 0);
        const w = widths.slice(c, c + span).reduce((a, ww) => a + ww, 0);
        c += span;
        const head = cell.header || r.header;
        const lines = this.lines(cell.runs, Math.max(4, w - 2 * pad), sz, { defaults: head ? { bold: true } : {} });
        return { cell, cx, w, lines, head, done: 0 };
      });
    };
    const headerRows = b.repeatHeader !== false ? rows.filter((r, i) => r.header && rows.slice(0, i).every((p) => p.header)) : [];
    const drawRow = (r: (typeof rows)[number], laid = layoutRow(r)) => {
      while (laid.some((l) => l.done < l.lines.length) || laid.every((l) => l.lines.length === 0)) {
        const remaining = laid.map((l) => l.lines.slice(l.done));
        const fullH = Math.max(...remaining.map((ls) => ls.reduce((h, ln) => h + ln.size * lh, 0))) + 2 * pad;
        if (this.y - fullH < this.bottom && this.y < this.top - 0.5) {
          // Not enough room for the whole row: if a fresh page fits it, move on.
          const fresh = this.top - this.bottom;
          if (fullH <= fresh || this.y - this.bottom < sz * lh * 3 + 2 * pad) {
            this.newPage();
            if (!r.header) for (const hr of headerRows) drawRow(hr);
            continue;
          }
        }
        const room = this.y - this.bottom - 2 * pad;
        let rowH = 0;
        const parts = laid.map((l) => {
          let h = 0;
          let k = l.done;
          while (k < l.lines.length && h + l.lines[k].size * lh <= room + 0.01) {
            h += l.lines[k].size * lh;
            k += 1;
          }
          if (k === l.done && l.done < l.lines.length && room >= this.top - this.bottom - 2 * pad - 1) {
            h += l.lines[k].size * lh;
            k += 1;
          }
          rowH = Math.max(rowH, h);
          return { from: l.done, to: k };
        });
        rowH += 2 * pad;
        for (const [i, l] of laid.entries()) {
          const bg = l.cell.bg ? hexToRgb(l.cell.bg) : l.head ? HEAD_BG : undefined;
          if (bg) this.page.drawRectangle({ x: l.cx, y: this.y - rowH, width: l.w, height: rowH, color: bg });
          if (grid) this.page.drawRectangle({ x: l.cx, y: this.y - rowH, width: l.w, height: rowH, borderColor: RULE, borderWidth: 0.6 });
          let ly = this.y - pad;
          for (let k = parts[i].from; k < parts[i].to; k += 1) {
            const ln = l.lines[k];
            ly -= ln.size * lh;
            this.drawLine(ln, l.cx + pad, ly + ln.size * 0.28, l.w - 2 * pad, l.cell.align ?? 'left', k === l.lines.length - 1);
          }
          l.done = parts[i].to;
        }
        if (!grid) this.page.drawLine({ start: { x, y: this.y - rowH }, end: { x: x + tableW, y: this.y - rowH }, thickness: 0.4, color: RULE });
        this.y -= rowH;
        if (laid.every((l) => l.lines.length === 0)) break;
        if (laid.some((l) => l.done < l.lines.length)) {
          this.newPage();
          if (!r.header) for (const hr of headerRows) drawRow(hr);
        }
      }
    };
    for (const r of rows) drawRow(r);
  }

  finish() {
    if (!this.o.pageNumbers) return;
    const n = this.pages.length;
    this.pages.forEach((p, i) => {
      const label = `${i + 1} / ${n}`;
      const sz = this.size * 0.8;
      const w = safeWidth(this.f.regular, label, sz);
      p.drawText(label, { x: (this.W - w) / 2, y: this.m * 0.6 + 2, size: sz, font: this.f.regular, color: MUTED });
    });
  }
}

/** Splits runs at hard line breaks, for measuring each line's natural width. */
function splitRuns(runs: Run[]): Run[][] {
  const out: Run[][] = [[]];
  for (const r of runs) {
    const parts = clean(r.text).split('\n');
    parts.forEach((t, i) => {
      if (i > 0) out.push([]);
      if (t) out[out.length - 1].push({ ...r, text: t });
    });
  }
  return out;
}

/** Removes characters fonts cannot draw (control codes) and expands tabs. */
export function clean(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​﻿]/g, '')
    .replace(/ /g, ' ');
}

function sameColor(a: RGB, b: RGB) {
  return a === b || (a.red === b.red && a.green === b.green && a.blue === b.blue);
}

function safeWidth(font: PDFFont, text: string, size: number): number {
  try {
    return font.widthOfTextAtSize(text, size);
  } catch {
    return text.length * size * 0.55;
  }
}
