// Turns HTML (pasted, from a file, from Markdown or from a Word document)
// into the layout engine's blocks. The HTML is parsed with DOMParser, which
// never runs scripts or loads anything. Pictures are used only when they are
// already in the file (data: or blob: links); web addresses are skipped.
import type { Align, Block, Cell, Run } from './layout.ts';

interface Style {
  bold?: boolean;
  italic?: boolean;
  mono?: boolean;
  color?: string;
  bg?: string;
  link?: string;
  underline?: boolean;
  strike?: boolean;
  size?: number;
}

export interface Converted {
  blocks: Block[];
  /** Pictures that point to the web and were left out. */
  skippedImages: number;
  title?: string;
}

const BLOCK_TAGS = new Set([
  'p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'nav', 'figure', 'figcaption',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'table', 'hr', 'dl', 'dt', 'dd',
  'address', 'form', 'fieldset', 'details', 'summary', 'center', 'body', 'html',
]);
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'title', 'meta', 'link', 'iframe', 'object', 'embed', 'svg', 'canvas', 'video', 'audio', 'button', 'select', 'textarea']);

export async function htmlToBlocks(html: string): Promise<Converted> {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const conv = new Converter();
  const blocks = conv.children(doc.body, {});
  await conv.loadImages();
  return { blocks: prune(blocks), skippedImages: conv.skipped, title: doc.title || undefined };
}

type Pending = { t: 'image'; src: string; width?: number; height?: number; align?: Align; block: Block & { t: 'image' } };

class Converter {
  skipped = 0;
  pending: Pending[] = [];

  children(el: Element, st: Style): Block[] {
    const out: Block[] = [];
    let runs: Run[] = [];
    const flush = () => {
      if (runs.some((r) => r.text.trim() || r.text === '\n')) out.push({ t: 'p', runs: trimRuns(runs), align: alignOf(el) });
      runs = [];
    };
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === 3) {
        this.text(node.textContent ?? '', st, runs);
        continue;
      }
      if (node.nodeType !== 1) continue;
      const e = node as Element;
      const tag = e.tagName.toLowerCase();
      if (SKIP_TAGS.has(tag) || isHidden(e)) continue;
      if (tag === 'img') {
        const img = this.image(e);
        // An inline picture breaks the paragraph; pictures are always placed on their own line.
        if (img) {
          flush();
          out.push(img);
        }
        continue;
      }
      if (BLOCK_TAGS.has(tag)) {
        flush();
        out.push(...this.block(e, tag, st));
        continue;
      }
      this.inline(e, st, runs, out, flush);
    }
    flush();
    return out;
  }

  block(e: Element, tag: string, st: Style): Block[] {
    const s = styleOf(e, st);
    const align = alignOf(e);
    if (/^h[1-6]$/.test(tag)) return [{ t: 'h', level: Number(tag[1]), runs: trimRuns(this.runsOf(e, s)), align }];
    if (tag === 'hr') return [{ t: 'hr' }];
    if (tag === 'pre') return [{ t: 'code', text: e.textContent ?? '' }];
    if (tag === 'blockquote') return [{ t: 'quote', blocks: this.children(e, s) }];
    if (tag === 'ul' || tag === 'ol') {
      const items: { blocks: Block[]; checked?: boolean }[] = [];
      for (const li of Array.from(e.children)) {
        if (li.tagName.toLowerCase() !== 'li') continue;
        const box = li.querySelector(':scope > input[type=checkbox], :scope > p > input[type=checkbox]') as HTMLInputElement | null;
        items.push({ blocks: this.children(li, s), checked: box ? box.hasAttribute('checked') : undefined });
      }
      const start = Number(e.getAttribute('start'));
      return [{ t: 'list', ordered: tag === 'ol', start: Number.isFinite(start) && start > 0 ? start : 1, items }];
    }
    if (tag === 'li') return [{ t: 'list', ordered: false, items: [{ blocks: this.children(e, s) }] }];
    if (tag === 'table') return [this.table(e, s)];
    if (tag === 'dt') return [{ t: 'p', runs: trimRuns(this.runsOf(e, { ...s, bold: true })) }];
    if (tag === 'dd') return this.children(e, s).map((b) => (b.t === 'p' ? { ...b, indent: 18 } : b));
    if (tag === 'center') return this.children(e, s).map((b) => (b.t === 'p' || b.t === 'h' ? { ...b, align: 'center' as Align } : b));
    if (/page-break-before:\s*always|break-before:\s*page/i.test(e.getAttribute('style') ?? '')) return [{ t: 'break' }, ...this.children(e, s)];
    const inner = this.children(e, s);
    if (align) return inner.map((b) => (b.t === 'p' && !b.align ? { ...b, align } : b));
    return inner;
  }

  inline(e: Element, st: Style, runs: Run[], out: Block[], flush: () => void) {
    const tag = e.tagName.toLowerCase();
    if (tag === 'br') {
      runs.push({ text: '\n' });
      return;
    }
    if (tag === 'input') {
      const type = e.getAttribute('type');
      if (type === 'checkbox') return; // shown as a list box
      return;
    }
    const s = styleOf(e, st);
    for (const node of Array.from(e.childNodes)) {
      if (node.nodeType === 3) this.text(node.textContent ?? '', s, runs);
      else if (node.nodeType === 1) {
        const c = node as Element;
        const ct = c.tagName.toLowerCase();
        if (SKIP_TAGS.has(ct) || isHidden(c)) continue;
        if (ct === 'img') {
          const img = this.image(c);
          if (img) {
            flush();
            out.push(img);
          }
        } else if (BLOCK_TAGS.has(ct)) {
          flush();
          out.push(...this.block(c, ct, s));
        } else this.inline(c, s, runs, out, flush);
      }
    }
  }

  text(t: string, st: Style, runs: Run[]) {
    const text = t.replace(/[\s ]+/g, (m) => (m.includes(' ') && !/[\n\t ]/.test(m) ? ' ' : ' '));
    if (!text) return;
    runs.push({ text, ...st });
  }

  /** Inline content of an element as runs (block children become line breaks). */
  runsOf(e: Element, st: Style): Run[] {
    const runs: Run[] = [];
    const walk = (el: Element, s: Style) => {
      for (const node of Array.from(el.childNodes)) {
        if (node.nodeType === 3) this.text(node.textContent ?? '', s, runs);
        else if (node.nodeType === 1) {
          const c = node as Element;
          const tag = c.tagName.toLowerCase();
          if (SKIP_TAGS.has(tag) || isHidden(c)) continue;
          if (tag === 'br') runs.push({ text: '\n' });
          else if (tag === 'img') {
            const alt = c.getAttribute('alt');
            if (alt) runs.push({ text: alt, ...s, italic: true });
          } else {
            const isBlock = BLOCK_TAGS.has(tag);
            if (isBlock && runs.length && !runs[runs.length - 1].text.endsWith('\n')) runs.push({ text: '\n' });
            walk(c, styleOf(c, s));
            if (isBlock && tag === 'li') runs.push({ text: '\n' });
          }
        }
      }
    };
    walk(e, st);
    return runs;
  }

  table(e: Element, st: Style): Block {
    const rows: { cells: Cell[]; header?: boolean }[] = [];
    const trs = Array.from(e.querySelectorAll('tr')).filter((tr) => tr.closest('table') === e);
    for (const tr of trs) {
      const inHead = tr.parentElement?.tagName.toLowerCase() === 'thead';
      const cells: Cell[] = [];
      for (const td of Array.from(tr.children)) {
        const tag = td.tagName.toLowerCase();
        if (tag !== 'td' && tag !== 'th') continue;
        const span = Number(td.getAttribute('colspan')) || 1;
        const bg = colorOf((td as HTMLElement).style?.backgroundColor || td.getAttribute('bgcolor') || '');
        cells.push({ runs: trimRuns(this.runsOf(td, styleOf(td, st))), header: tag === 'th' || inHead, align: alignOf(td), colspan: Math.min(span, 50), bg });
      }
      if (cells.length) rows.push({ cells, header: inHead || cells.every((c) => c.header) });
    }
    return { t: 'table', rows };
  }

  image(e: Element): Block | null {
    const src = e.getAttribute('src') ?? '';
    if (!/^(data:image\/|blob:)/i.test(src)) {
      if (src) this.skipped += 1;
      return null;
    }
    const w = Number(e.getAttribute('width')) || parseFloat((e as HTMLElement).style?.width || '') || undefined;
    const h = Number(e.getAttribute('height')) || parseFloat((e as HTMLElement).style?.height || '') || undefined;
    const block = { t: 'image', bytes: new Uint8Array(), kind: 'png', width: w, height: h, align: alignOf(e.parentElement) } as Block & { t: 'image' };
    this.pending.push({ t: 'image', src, width: w, height: h, block });
    return block;
  }

  async loadImages() {
    for (const p of this.pending) {
      try {
        const got = await imageBytes(p.src);
        p.block.bytes = got.bytes;
        p.block.kind = got.kind;
      } catch {
        p.block.bytes = new Uint8Array();
        this.skipped += 1;
      }
    }
  }
}

/** Fetches a data:/blob: picture; anything other than PNG or JPEG is redrawn as PNG. */
export async function imageBytes(src: string): Promise<{ bytes: Uint8Array; kind: 'png' | 'jpg' }> {
  const blob = await (await fetch(src)).blob();
  return blobToImage(blob);
}

export async function blobToImage(blob: Blob): Promise<{ bytes: Uint8Array; kind: 'png' | 'jpg' }> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { bytes, kind: 'png' };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes, kind: 'jpg' };
  const bmp = await createImageBitmap(new Blob([bytes], { type: blob.type || 'image/svg+xml' }));
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0);
  const png = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/png'));
  return { bytes: new Uint8Array(await png.arrayBuffer()), kind: 'png' };
}

function styleOf(e: Element, st: Style): Style {
  const tag = e.tagName.toLowerCase();
  const s: Style = { ...st };
  if (tag === 'b' || tag === 'strong' || tag === 'th') s.bold = true;
  if (tag === 'i' || tag === 'em' || tag === 'cite' || tag === 'var' || tag === 'dfn') s.italic = true;
  if (tag === 'code' || tag === 'kbd' || tag === 'samp' || tag === 'tt') s.mono = true;
  if (tag === 'u' || tag === 'ins') s.underline = true;
  if (tag === 's' || tag === 'del' || tag === 'strike') s.strike = true;
  if (tag === 'mark') s.bg = '#fff1a8';
  if (tag === 'small') s.size = (s.size ?? 1) * 0.85;
  if (tag === 'big') s.size = (s.size ?? 1) * 1.2;
  if (tag === 'sup' || tag === 'sub') s.size = (s.size ?? 1) * 0.75;
  if (tag === 'a') {
    const href = e.getAttribute('href') ?? '';
    if (/^(https?:|mailto:)/i.test(href)) s.link = href;
  }
  const font = e.getAttribute('color');
  if (tag === 'font' && font) s.color = colorOf(font) ?? s.color;
  const css = (e as HTMLElement).style;
  if (css) {
    if (/^(bold|bolder|[6-9]00)$/.test(css.fontWeight)) s.bold = true;
    else if (/^(normal|[1-4]00)$/.test(css.fontWeight)) s.bold = false;
    if (css.fontStyle === 'italic' || css.fontStyle === 'oblique') s.italic = true;
    if (css.textDecoration.includes('underline') || css.textDecorationLine?.includes('underline')) s.underline = true;
    if (css.textDecoration.includes('line-through') || css.textDecorationLine?.includes('line-through')) s.strike = true;
    if (/monospace|courier|consolas|menlo/i.test(css.fontFamily)) s.mono = true;
    const c = colorOf(css.color);
    if (c) s.color = c;
    const bg = colorOf(css.backgroundColor);
    if (bg && bg !== '#ffffff' && tag !== 'td' && tag !== 'th' && tag !== 'table' && tag !== 'tr' && !BLOCK_TAGS.has(tag)) s.bg = bg;
    const fs = css.fontSize;
    const m = fs.match(/^([\d.]+)(px|pt|em|rem|%)$/);
    if (m) {
      const v = parseFloat(m[1]);
      const rel = m[2] === 'px' ? v / 16 : m[2] === 'pt' ? v / 12 : m[2] === '%' ? v / 100 : v;
      if (rel > 0.4 && rel < 4) s.size = m[2] === 'em' || m[2] === '%' ? (s.size ?? 1) * rel : rel;
    }
  }
  return s;
}

function alignOf(e: Element | null): Align | undefined {
  if (!e) return undefined;
  const a = ((e as HTMLElement).style?.textAlign || e.getAttribute('align') || '').toLowerCase();
  if (a === 'center' || a === 'right' || a === 'justify' || a === 'left') return a;
  return undefined;
}

function isHidden(e: Element): boolean {
  const css = (e as HTMLElement).style;
  return e.hasAttribute('hidden') || css?.display === 'none' || css?.visibility === 'hidden';
}

/** "#abc", "rgb(1,2,3)" or a basic colour name → #rrggbb. Black and white are ignored (default ink/paper). */
export function colorOf(v: string): string | undefined {
  const s = v.trim().toLowerCase();
  if (!s || s === 'inherit' || s === 'transparent' || s === 'initial' || s === 'currentcolor') return undefined;
  let hex: string | undefined;
  const h = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (h) hex = h[1].length === 3 ? `#${h[1].split('').map((c) => c + c).join('')}` : `#${h[1]}`;
  const r = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?/);
  if (r) {
    if (r[4] !== undefined && parseFloat(r[4]) === 0) return undefined;
    hex = `#${[r[1], r[2], r[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}`;
  }
  const named: Record<string, string> = { red: '#ff0000', blue: '#0000ff', green: '#008000', gray: '#808080', grey: '#808080', orange: '#ffa500', purple: '#800080', navy: '#000080', maroon: '#800000', teal: '#008080', olive: '#808000', yellow: '#ffff00', white: '#ffffff', black: '#000000' };
  hex ??= named[s];
  if (!hex || hex === '#000000') return undefined;
  return hex;
}

function trimRuns(runs: Run[]): Run[] {
  const out = runs.map((r) => ({ ...r }));
  while (out.length && !out[0].text.trim() && out[0].text !== '\n') out.shift();
  if (out.length) out[0].text = out[0].text.replace(/^ +/, '');
  while (out.length && !out[out.length - 1].text.trim()) out.pop();
  if (out.length) out[out.length - 1].text = out[out.length - 1].text.replace(/ +$/, '');
  // Spaces either side of a line break are dropped.
  for (let i = 0; i < out.length; i += 1) {
    if (out[i].text === '\n') {
      if (out[i - 1]) out[i - 1].text = out[i - 1].text.replace(/ +$/, '');
      if (out[i + 1]) out[i + 1].text = out[i + 1].text.replace(/^ +/, '');
    }
  }
  return out;
}

/** Drops empty paragraphs at the edges and images that failed. */
function prune(blocks: Block[]): Block[] {
  const out = blocks.filter((b) => !(b.t === 'image' && !b.bytes.length));
  for (const b of out) {
    if (b.t === 'list') b.items.forEach((i) => (i.blocks = prune(i.blocks)));
    if (b.t === 'quote') b.blocks = prune(b.blocks);
  }
  while (out.length && out[0].t === 'p' && !out[0].runs.some((r) => r.text.trim())) out.shift();
  return out;
}
