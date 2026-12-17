// Draws PowerPoint slides (.pptx) onto PDF pages. The .pptx is a ZIP of XML
// files; we read the slide size, each slide's shapes, pictures, tables and
// text (with the layout and master slides they inherit from) and draw them
// with real text. Charts, SmartArt and effects (shadows, 3D) are not drawn.
import {
  clip, degrees, endPath, popGraphicsState, pushGraphicsState, rectangle, PDFString, rgb,
  type PDFDocument, type PDFFont, type PDFImage, type PDFPage, type RGB,
} from '@cantoo/pdf-lib';
import { unzipBytes } from '../../lib/zip.ts';
import { embedFont, newPdf, savePdf } from '../../lib/pdflib.ts';
import { blobToImage } from './html.ts';

const EMU = 12700; // EMUs per point

export interface Pptx {
  files: Record<string, Uint8Array>;
  slides: { path: string; hidden: boolean }[];
  width: number;
  height: number;
}

const xmlCache = new WeakMap<Pptx, Map<string, Document | null>>();

function xml(p: Pptx, path: string): Document | null {
  let m = xmlCache.get(p);
  if (!m) xmlCache.set(p, (m = new Map()));
  if (m.has(path)) return m.get(path)!;
  const bytes = p.files[path];
  const doc = bytes ? new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml') : null;
  m.set(path, doc && !doc.getElementsByTagName('parsererror').length ? doc : null);
  return m.get(path)!;
}

// ---- small XML helpers (namespaces ignored, local names only) --------------
const kids = (el: Element | null | undefined, name?: string): Element[] => (el ? Array.from(el.children).filter((c) => !name || c.localName === name) : []);
const kid = (el: Element | null | undefined, name: string): Element | null => kids(el, name)[0] ?? null;
const path = (el: Element | null | undefined, ...names: string[]): Element | null => names.reduce<Element | null>((e, n) => kid(e, n), el ?? null);
const attr = (el: Element | null | undefined, name: string): string | null => {
  if (!el) return null;
  if (el.hasAttribute(name)) return el.getAttribute(name);
  for (const a of Array.from(el.attributes)) if (a.localName === name) return a.value;
  return null;
};
const num = (el: Element | null | undefined, name: string): number | undefined => {
  const v = attr(el, name);
  return v === null ? undefined : Number(v);
};

function dirOf(p: string) {
  return p.slice(0, p.lastIndexOf('/') + 1);
}
function resolve(from: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (dirOf(from) + target).split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else if (part !== '.') out.push(part);
  }
  return out.join('/');
}

interface Rel {
  type: string;
  target: string;
  external: boolean;
}
function rels(p: Pptx, part: string): Map<string, Rel> {
  const relPath = `${dirOf(part)}_rels/${part.slice(part.lastIndexOf('/') + 1)}.rels`;
  const doc = xml(p, relPath);
  const out = new Map<string, Rel>();
  if (!doc) return out;
  for (const r of Array.from(doc.getElementsByTagName('*')).filter((e) => e.localName === 'Relationship')) {
    const external = r.getAttribute('TargetMode') === 'External';
    const t = r.getAttribute('Target') ?? '';
    out.set(r.getAttribute('Id') ?? '', { type: r.getAttribute('Type') ?? '', target: external ? t : resolve(part, t), external });
  }
  return out;
}
const relOfType = (m: Map<string, Rel>, suffix: string) => [...m.values()].find((r) => r.type.endsWith(suffix));

export async function readPptx(bytes: Uint8Array): Promise<Pptx> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error('This is an old PowerPoint 97–2003 file (.ppt). Sarva reads .pptx files: open it in PowerPoint, Keynote or LibreOffice and save it as .pptx.');
    throw new Error('This file is not a PowerPoint presentation (.pptx).');
  }
  const files = await unzipBytes(bytes);
  const p: Pptx = { files, slides: [], width: 720, height: 405 };
  const pres = xml(p, 'ppt/presentation.xml');
  if (!pres) throw new Error('This file is not a PowerPoint presentation (.pptx).');
  const root = pres.documentElement;
  const sz = kid(root, 'sldSz');
  if (sz) {
    p.width = (num(sz, 'cx') ?? 9144000) / EMU;
    p.height = (num(sz, 'cy') ?? 5143500) / EMU;
  }
  const r = rels(p, 'ppt/presentation.xml');
  for (const id of kids(kid(root, 'sldIdLst'), 'sldId')) {
    const rid = Array.from(id.attributes).find((a) => a.localName === 'id' && a.namespaceURI?.includes('relationships'))?.value ?? '';
    const rel = r.get(rid);
    if (!rel) continue;
    const doc = xml(p, rel.target);
    if (!doc) continue;
    p.slides.push({ path: rel.target, hidden: doc.documentElement.getAttribute('show') === '0' });
  }
  if (!p.slides.length) throw new Error('This presentation has no slides.');
  return p;
}

// ---- colours ---------------------------------------------------------------
type Hex = string;
interface Theme {
  colors: Record<string, Hex>;
  map: Record<string, string>;
}

function hexToRgb(h: Hex): RGB {
  const n = parseInt(h, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function applyMods(hex: Hex, el: Element): Hex {
  let r = parseInt(hex.slice(0, 2), 16) / 255;
  let g = parseInt(hex.slice(2, 4), 16) / 255;
  let b = parseInt(hex.slice(4, 6), 16) / 255;
  for (const m of kids(el)) {
    const v = (num(m, 'val') ?? 100000) / 100000;
    if (m.localName === 'lumMod' || m.localName === 'lumOff') {
      // In HSL space.
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      let h = 0;
      let s = 0;
      let l = (max + min) / 2;
      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h /= 6;
      }
      l = m.localName === 'lumMod' ? l * v : l + v;
      l = Math.max(0, Math.min(1, l));
      const hue = (p: number, q: number, t: number) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
      };
      if (s === 0) r = g = b = l;
      else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue(p, q, h + 1 / 3);
        g = hue(p, q, h);
        b = hue(p, q, h - 1 / 3);
      }
    } else if (m.localName === 'tint') {
      r += (1 - r) * (1 - v);
      g += (1 - g) * (1 - v);
      b += (1 - b) * (1 - v);
    } else if (m.localName === 'shade') {
      r *= v;
      g *= v;
      b *= v;
    }
  }
  const to = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0');
  return `${to(r)}${to(g)}${to(b)}`;
}

const PRESET: Record<string, Hex> = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080', orange: 'FFA500' };

/** Colour of an element that holds a colour child (srgbClr, schemeClr…). */
function colorIn(el: Element | null, theme: Theme, phClr?: Hex): Hex | null {
  if (!el) return null;
  for (const c of kids(el)) {
    let hex: Hex | null = null;
    if (c.localName === 'srgbClr') hex = attr(c, 'val');
    else if (c.localName === 'schemeClr') {
      const v = attr(c, 'val') ?? '';
      if (v === 'phClr') hex = phClr ?? null;
      else hex = theme.colors[theme.map[v] ?? v] ?? null;
    } else if (c.localName === 'sysClr') hex = attr(c, 'lastClr') ?? (attr(c, 'val') === 'window' ? 'FFFFFF' : '000000');
    else if (c.localName === 'prstClr') hex = PRESET[attr(c, 'val') ?? ''] ?? null;
    else if (c.localName === 'scrgbClr') hex = ['r', 'g', 'b'].map((k) => Math.round(((num(c, k) ?? 0) / 100000) * 255).toString(16).padStart(2, '0')).join('');
    if (hex) return applyMods(hex.padStart(6, '0').slice(-6), c);
  }
  return null;
}

/** Fill colour from a spPr-like element: solid, or the first stop of a gradient. */
function fillOf(spPr: Element | null, theme: Theme): Hex | 'none' | null {
  if (!spPr) return null;
  if (kid(spPr, 'noFill')) return 'none';
  const solid = kid(spPr, 'solidFill');
  if (solid) return colorIn(solid, theme);
  const grad = kid(spPr, 'gradFill');
  if (grad) {
    const stops = kids(kid(grad, 'gsLst'), 'gs');
    return colorIn(stops[Math.floor(stops.length / 2)] ?? stops[0] ?? null, theme);
  }
  return null;
}

// ---- rendering -------------------------------------------------------------

interface Xf {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}
const ID: Xf = { sx: 1, sy: 1, tx: 0, ty: 0 };

interface Ctx {
  p: Pptx;
  doc: PDFDocument;
  page: PDFPage;
  theme: Theme;
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont };
  images: Map<string, PDFImage | null>;
  slidePath: string;
  slideNo: number;
  layout: Element | null;
  master: Element | null;
  masterDoc: Document | null;
  presStyle: Element | null;
  notes: Set<string>;
}

export async function pptxToPdf(p: Pptx, opts: { hidden: boolean }, progress?: (m: string) => void): Promise<Blob> {
  const doc = await newPdf();
  progress?.('Loading fonts…');
  const fonts = {
    regular: await embedFont(doc, 'regular'),
    bold: await embedFont(doc, 'bold'),
    italic: await embedFont(doc, 'italic'),
    boldItalic: await embedFont(doc, 'boldItalic'),
  };
  const images = new Map<string, PDFImage | null>();
  const notes = new Set<string>();
  const presStyle = path(xml(p, 'ppt/presentation.xml')?.documentElement, 'defaultTextStyle');
  const slides = p.slides.filter((s) => opts.hidden || !s.hidden);
  for (const [i, s] of slides.entries()) {
    progress?.(`Drawing slide ${i + 1} of ${slides.length}…`);
    const page = doc.addPage([p.width, p.height]);
    const sr = rels(p, s.path);
    const layoutPath = relOfType(sr, '/slideLayout')?.target;
    const masterPath = layoutPath ? relOfType(rels(p, layoutPath), '/slideMaster')?.target : undefined;
    const themePath = masterPath ? relOfType(rels(p, masterPath), '/theme')?.target : undefined;
    const masterDoc = masterPath ? xml(p, masterPath) : null;
    const theme = readTheme(themePath ? xml(p, themePath) : null, masterDoc);
    const ctx: Ctx = {
      p, doc, page, theme, fonts, images, notes, presStyle,
      slidePath: s.path,
      slideNo: p.slides.indexOf(s) + 1,
      layout: layoutPath ? xml(p, layoutPath)?.documentElement ?? null : null,
      master: masterDoc?.documentElement ?? null,
      masterDoc,
    };
    const slide = xml(p, s.path)!.documentElement;
    await background(ctx, [
      { el: slide, part: s.path },
      { el: ctx.layout, part: layoutPath ?? '' },
      { el: ctx.master, part: masterPath ?? '' },
    ]);
    // Decorations from the master and layout (not their placeholders), unless the slide hides them.
    const showMaster = slide.getAttribute('showMasterSp') !== '0';
    const layoutShowsMaster = ctx.layout?.getAttribute('showMasterSp') !== '0';
    if (showMaster && layoutShowsMaster && ctx.master && masterPath) await tree(ctx, path(ctx.master, 'cSld', 'spTree'), ID, masterPath, true);
    if (showMaster && ctx.layout && layoutPath) await tree(ctx, path(ctx.layout, 'cSld', 'spTree'), ID, layoutPath, true);
    await tree(ctx, path(slide, 'cSld', 'spTree'), ID, s.path, false);
  }
  progress?.('Saving…');
  return savePdf(doc);
}

/** Things in the file Sarva cannot draw, to tell the user up front. */
export function pptxNotes(p: Pptx): string[] {
  const names = Object.keys(p.files);
  const notes: string[] = [];
  if (names.some((n) => n.startsWith('ppt/charts/chart'))) notes.push('Charts are not drawn yet; their space is left empty.');
  if (names.some((n) => n.startsWith('ppt/diagrams/data'))) notes.push('SmartArt graphics are not drawn yet; their space is left empty.');
  if (names.some((n) => /^ppt\/media\/.*\.(emf|wmf)$/i.test(n))) notes.push('Some pictures are EMF or WMF drawings, which browsers cannot show; they are left out.');
  if (names.some((n) => n.startsWith('ppt/media/') && /\.(mp4|mov|m4v|wmv|avi|mp3|wav|m4a)$/i.test(n))) notes.push('Videos and sounds cannot go into a PDF; a still picture is shown where PowerPoint has one.');
  return notes;
}

function readTheme(themeDoc: Document | null, master: Document | null): Theme {
  const colors: Record<string, Hex> = { dk1: '000000', lt1: 'FFFFFF', dk2: '44546A', lt2: 'E7E6E6', accent1: '4472C4', accent2: 'ED7D31', accent3: 'A5A5A5', accent4: 'FFC000', accent5: '5B9BD5', accent6: '70AD47', hlink: '0563C1', folHlink: '954F72' };
  const scheme = themeDoc ? Array.from(themeDoc.getElementsByTagName('*')).find((e) => e.localName === 'clrScheme') : null;
  const plain: Theme = { colors, map: {} };
  for (const c of kids(scheme ?? null)) {
    const hex = colorIn(c, plain);
    if (hex) colors[c.localName] = hex;
  }
  const map: Record<string, string> = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
  const cm = master ? kid(master.documentElement, 'clrMap') : null;
  if (cm) for (const a of Array.from(cm.attributes)) map[a.localName] = a.value;
  return { colors, map };
}

async function background(ctx: Ctx, parts: { el: Element | null; part: string }[]) {
  const { page, p } = ctx;
  for (const { el, part } of parts) {
    const bg = path(el, 'cSld', 'bg');
    if (!bg) continue;
    const pr = kid(bg, 'bgPr');
    if (pr) {
      const blip = path(pr, 'blipFill', 'blip');
      if (blip) {
        const img = await image(ctx, part, attr(blip, 'embed'));
        if (img) {
          page.drawImage(img, { x: 0, y: 0, width: p.width, height: p.height });
          return;
        }
      }
      const f = fillOf(pr, ctx.theme);
      if (f && f !== 'none') page.drawRectangle({ x: 0, y: 0, width: p.width, height: p.height, color: hexToRgb(f) });
      return;
    }
    const ref = kid(bg, 'bgRef');
    if (ref) {
      const c = colorIn(ref, ctx.theme);
      if (c) page.drawRectangle({ x: 0, y: 0, width: p.width, height: p.height, color: hexToRgb(c) });
      return;
    }
  }
}

async function image(ctx: Ctx, part: string, rid: string | null): Promise<PDFImage | null> {
  if (!rid) return null;
  const rel = rels(ctx.p, part).get(rid);
  if (!rel || rel.external) return null;
  if (ctx.images.has(rel.target)) return ctx.images.get(rel.target)!;
  let img: PDFImage | null = null;
  const bytes = ctx.p.files[rel.target];
  if (bytes) {
    try {
      const ext = rel.target.split('.').pop()!.toLowerCase();
      const type = ext === 'svg' ? 'image/svg+xml' : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
      const got = await blobToImage(new Blob([bytes as BlobPart], { type }));
      img = got.kind === 'png' ? await ctx.doc.embedPng(got.bytes) : await ctx.doc.embedJpg(got.bytes);
    } catch {
      ctx.notes.add('Some pictures are in a format browsers cannot draw (such as EMF or WMF) and were left out.');
    }
  }
  ctx.images.set(rel.target, img);
  return img;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
}

function xfrmBox(xfrm: Element | null, xf: Xf): Box | null {
  const off = kid(xfrm, 'off');
  const ext = kid(xfrm, 'ext');
  if (!off || !ext) return null;
  const x = (num(off, 'x') ?? 0) / EMU;
  const y = (num(off, 'y') ?? 0) / EMU;
  const w = (num(ext, 'cx') ?? 0) / EMU;
  const h = (num(ext, 'cy') ?? 0) / EMU;
  return { x: x * xf.sx + xf.tx, y: y * xf.sy + xf.ty, w: w * xf.sx, h: h * xf.sy, rot: (num(xfrm, 'rot') ?? 0) / 60000 };
}

function phOf(el: Element): { type: string; idx: string | null } | null {
  const nv = kids(el).find((k) => k.localName.startsWith('nv'));
  const ph = path(nv ?? null, 'nvPr', 'ph');
  if (!ph) return null;
  return { type: attr(ph, 'type') ?? 'obj', idx: attr(ph, 'idx') };
}

function findPh(root: Element | null, ph: { type: string; idx: string | null }, byIdx: boolean): Element | null {
  if (!root) return null;
  const shapes = kids(path(root, 'cSld', 'spTree')).filter((e) => e.localName === 'sp' || e.localName === 'pic');
  const norm = (t: string) => (t === 'ctrTitle' ? 'title' : t === 'subTitle' || t === 'obj' ? 'body' : t);
  if (byIdx && ph.idx !== null) {
    const hit = shapes.find((s) => phOf(s)?.idx === ph.idx);
    if (hit) return hit;
  }
  return shapes.find((s) => {
    const o = phOf(s);
    return o && (o.type === ph.type || norm(o.type) === norm(ph.type));
  }) ?? null;
}

async function tree(ctx: Ctx, spTree: Element | null, xf: Xf, part: string, decorationsOnly: boolean) {
  for (const el of kids(spTree)) {
    try {
      if (decorationsOnly && phOf(el)) continue;
      if (el.localName === 'sp' || el.localName === 'cxnSp') await shape(ctx, el, xf, part);
      else if (el.localName === 'pic') await picture(ctx, el, xf, part);
      else if (el.localName === 'grpSp') {
        const gx = path(el, 'grpSpPr', 'xfrm');
        const off = kid(gx, 'off');
        const ext = kid(gx, 'ext');
        const chOff = kid(gx, 'chOff');
        const chExt = kid(gx, 'chExt');
        let inner = xf;
        if (off && ext && chOff && chExt) {
          const sx = (num(ext, 'cx') ?? 1) / ((num(chExt, 'cx') ?? 1) || 1);
          const sy = (num(ext, 'cy') ?? 1) / ((num(chExt, 'cy') ?? 1) || 1);
          const tx = (num(off, 'x') ?? 0) / EMU - ((num(chOff, 'x') ?? 0) / EMU) * sx;
          const ty = (num(off, 'y') ?? 0) / EMU - ((num(chOff, 'y') ?? 0) / EMU) * sy;
          inner = { sx: xf.sx * sx, sy: xf.sy * sy, tx: xf.tx + tx * xf.sx, ty: xf.ty + ty * xf.sy };
        }
        await tree(ctx, el, inner, part, decorationsOnly);
      } else if (el.localName === 'graphicFrame') await frame(ctx, el, xf, part);
      else if (el.localName === 'AlternateContent') {
        const fallback = kid(el, 'Fallback') ?? kid(el, 'Choice');
        if (fallback) await tree(ctx, fallback, xf, part, decorationsOnly);
      }
    } catch (err) {
      console.warn('pptx shape skipped', err);
    }
  }
}

/** Finds the shape a placeholder inherits from on the layout and master. */
function inherited(ctx: Ctx, el: Element, part: string): Element[] {
  const ph = phOf(el);
  if (!ph || part !== ctx.slidePath) return [];
  const out: Element[] = [];
  const l = findPh(ctx.layout, ph, true);
  if (l) out.push(l);
  const m = findPh(ctx.master, phOf(l ?? el) ?? ph, false);
  if (m) out.push(m);
  return out;
}

function corner(b: Box, pageH: number) {
  // PowerPoint turns clockwise around the centre; pdf-lib turns anticlockwise around the bottom-left corner.
  const cx = b.x + b.w / 2;
  const cy = pageH - (b.y + b.h / 2);
  const a = (-b.rot * Math.PI) / 180;
  const dx = -b.w / 2;
  const dy = -b.h / 2;
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a), angle: -b.rot };
}

async function shape(ctx: Ctx, el: Element, xf: Xf, part: string) {
  const parents = inherited(ctx, el, part);
  const spPr = kid(el, 'spPr');
  let box = xfrmBox(kid(spPr, 'xfrm'), xf);
  for (const pe of parents) box ??= xfrmBox(path(pe, 'spPr', 'xfrm'), ID);
  if (!box) return;
  const H = ctx.p.height;
  const style = kid(el, 'style');
  // Fill
  let fill = fillOf(spPr, ctx.theme);
  if (fill === null && kid(spPr, 'blipFill')) {
    const img = await image(ctx, part, attr(path(spPr, 'blipFill', 'blip'), 'embed'));
    if (img) ctx.page.drawImage(img, { x: box.x, y: H - box.y - box.h, width: box.w, height: box.h });
  }
  if (fill === null && style) {
    const ref = kid(style, 'fillRef');
    if (ref && (num(ref, 'idx') ?? 0) > 0) fill = colorIn(ref, ctx.theme);
  }
  for (const pe of parents) if (fill === null) fill = fillOf(kid(pe, 'spPr'), ctx.theme);
  // Outline
  const ln = kid(spPr, 'ln');
  let line: Hex | null = null;
  let lineW = ln ? (num(ln, 'w') ?? 12700) / EMU : 0.75;
  if (ln && kid(ln, 'noFill')) line = null;
  else if (ln && kid(ln, 'solidFill')) line = colorIn(kid(ln, 'solidFill'), ctx.theme);
  else if (style && !(ln && kid(ln, 'noFill'))) {
    const ref = kid(style, 'lnRef');
    if (ref && (num(ref, 'idx') ?? 0) > 0) line = colorIn(ref, ctx.theme);
    if (!ln) lineW = 1;
  }
  const geom = attr(kid(spPr, 'prstGeom'), 'prst') ?? (kid(spPr, 'custGeom') ? 'cust' : 'rect');
  const fillRgb = fill && fill !== 'none' ? hexToRgb(fill) : undefined;
  const lineRgb = line ? hexToRgb(line) : undefined;
  if (el.localName === 'cxnSp' || geom === 'line' || geom.startsWith('straightConnector') || geom.startsWith('bentConnector')) {
    if (lineRgb) {
      const flipH = attr(kid(spPr, 'xfrm'), 'flipH') === '1';
      const flipV = attr(kid(spPr, 'xfrm'), 'flipV') === '1';
      const x1 = flipH ? box.x + box.w : box.x;
      const x2 = flipH ? box.x : box.x + box.w;
      const y1 = flipV ? box.y + box.h : box.y;
      const y2 = flipV ? box.y : box.y + box.h;
      ctx.page.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, thickness: lineW, color: lineRgb });
    }
  } else if ((fillRgb || lineRgb) && geom !== 'cust') {
    const common = { color: fillRgb, borderColor: lineRgb, borderWidth: lineRgb ? lineW : 0 };
    if (geom === 'ellipse') {
      ctx.page.drawEllipse({ x: box.x + box.w / 2, y: H - box.y - box.h / 2, xScale: box.w / 2, yScale: box.h / 2, ...common });
    } else if (geom === 'roundRect') {
      const r = Math.min(box.w, box.h) * 0.16667;
      const { w, h } = box;
      const d = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
      ctx.page.drawSvgPath(d, { x: box.x, y: H - box.y, ...common });
    } else if (geom === 'triangle' || geom === 'rtTriangle' || geom === 'diamond' || geom === 'rightArrow' || geom === 'leftArrow' || geom === 'chevron' || geom === 'homePlate') {
      const { w, h } = box;
      const paths: Record<string, string> = {
        triangle: `M ${w / 2} 0 L ${w} ${h} L 0 ${h} Z`,
        rtTriangle: `M 0 0 L ${w} ${h} L 0 ${h} Z`,
        diamond: `M ${w / 2} 0 L ${w} ${h / 2} L ${w / 2} ${h} L 0 ${h / 2} Z`,
        rightArrow: `M 0 ${h * 0.25} H ${w - h / 2} V 0 L ${w} ${h / 2} L ${w - h / 2} ${h} V ${h * 0.75} H 0 Z`,
        leftArrow: `M ${w} ${h * 0.25} H ${h / 2} V 0 L 0 ${h / 2} L ${h / 2} ${h} V ${h * 0.75} H ${w} Z`,
        chevron: `M 0 0 H ${w - h / 2} L ${w} ${h / 2} L ${w - h / 2} ${h} H 0 L ${h / 2} ${h / 2} Z`,
        homePlate: `M 0 0 H ${w - h / 2} L ${w} ${h / 2} L ${w - h / 2} ${h} H 0 Z`,
      };
      ctx.page.drawSvgPath(paths[geom], { x: box.x, y: H - box.y, ...common });
    } else {
      const c = box.rot ? corner(box, H) : { x: box.x, y: H - box.y - box.h, angle: 0 };
      ctx.page.drawRectangle({ x: c.x, y: c.y, width: box.w, height: box.h, rotate: degrees(c.angle), ...common });
    }
  }
  const txBody = kid(el, 'txBody');
  if (txBody) drawText(ctx, txBody, box, el, parents, part);
}

async function picture(ctx: Ctx, el: Element, xf: Xf, part: string) {
  const parents = inherited(ctx, el, part);
  let box = xfrmBox(path(el, 'spPr', 'xfrm'), xf);
  for (const pe of parents) box ??= xfrmBox(path(pe, 'spPr', 'xfrm'), ID);
  if (!box) return;
  const blipFill = kid(el, 'blipFill');
  const img = await image(ctx, part, attr(kid(blipFill, 'blip'), 'embed'));
  if (!img) return;
  const H = ctx.p.height;
  const src = kid(blipFill, 'srcRect');
  const l = (num(src, 'l') ?? 0) / 100000;
  const t = (num(src, 't') ?? 0) / 100000;
  const r = (num(src, 'r') ?? 0) / 100000;
  const b = (num(src, 'b') ?? 0) / 100000;
  if (box.rot && !src) {
    const c = corner(box, H);
    ctx.page.drawImage(img, { x: c.x, y: c.y, width: box.w, height: box.h, rotate: degrees(c.angle) });
    return;
  }
  // Cropped pictures: draw the whole picture larger and clip to the frame.
  const fw = box.w / Math.max(0.01, 1 - l - r);
  const fh = box.h / Math.max(0.01, 1 - t - b);
  const y0 = H - box.y - box.h;
  ctx.page.pushOperators(pushGraphicsState(), rectangle(box.x, y0, box.w, box.h), clip(), endPath());
  ctx.page.drawImage(img, { x: box.x - l * fw, y: y0 - b * fh, width: fw, height: fh });
  ctx.page.pushOperators(popGraphicsState());
}

async function frame(ctx: Ctx, el: Element, xf: Xf, part: string) {
  const data = path(el, 'graphic', 'graphicData');
  const uri = attr(data, 'uri') ?? '';
  const box = xfrmBox(kid(el, 'xfrm'), xf);
  if (!box) return;
  if (uri.endsWith('/table')) {
    const tbl = kid(data, 'tbl');
    if (tbl) await table(ctx, tbl, box, part);
    return;
  }
  if (uri.includes('chart')) ctx.notes.add('Charts are not drawn yet; their space is left empty.');
  else if (uri.includes('diagram')) ctx.notes.add('SmartArt graphics are not drawn yet; their space is left empty.');
}

async function table(ctx: Ctx, tbl: Element, box: Box, part: string) {
  const H = ctx.p.height;
  const cols = kids(kid(tbl, 'tblGrid'), 'gridCol').map((c) => (num(c, 'w') ?? 0) / EMU);
  const firstRow = attr(kid(tbl, 'tblPr'), 'firstRow') === '1';
  const band = attr(kid(tbl, 'tblPr'), 'bandRow') === '1';
  let y = box.y;
  const rows = kids(tbl, 'tr');
  rows.forEach((tr, ri) => {
    const h = (num(tr, 'h') ?? 0) / EMU;
    let x = box.x;
    let ci = 0;
    // Row height grows to fit its text.
    let rowH = h;
    const cells = kids(tr, 'tc');
    const measured = cells.map((tc) => {
      const span = num(tc, 'gridSpan') ?? 1;
      const w = cols.slice(ci, ci + span).reduce((a, c) => a + c, 0);
      ci += span;
      return { tc, w };
    });
    for (const m of measured) {
      const body = kid(m.tc, 'txBody');
      if (body) rowH = Math.max(rowH, measureText(ctx, body, m.w - 14.4, null, [], ri === 0 && firstRow) + 7.2);
    }
    for (const { tc, w } of measured) {
      if (attr(tc, 'hMerge') === '1' || attr(tc, 'vMerge') === '1') {
        x += w;
        continue;
      }
      const tcPr = kid(tc, 'tcPr');
      let fill = fillOf(tcPr, ctx.theme);
      if (fill === null) fill = ri === 0 && firstRow ? ctx.theme.colors.accent1 : band && ri % 2 === (firstRow ? 1 : 0) ? applyBand(ctx.theme.colors.accent1) : null;
      const cellBox = { x, y, w, h: rowH, rot: 0 };
      if (fill && fill !== 'none') ctx.page.drawRectangle({ x, y: H - y - rowH, width: w, height: rowH, color: hexToRgb(fill) });
      ctx.page.drawRectangle({ x, y: H - y - rowH, width: w, height: rowH, borderColor: rgb(1, 1, 1), borderWidth: 0.75 });
      const body = kid(tc, 'txBody');
      if (body) drawText(ctx, body, cellBox, tc, [], part, { header: ri === 0 && firstRow, ins: { l: 7.2, r: 7.2, t: 3.6, b: 3.6 }, anchor: attr(tcPr, 'anchor') ?? 't' });
      x += w;
    }
    y += rowH;
  });
}

function applyBand(hex: Hex): Hex {
  const el = new DOMParser().parseFromString('<c><tint val="20000"/></c>', 'application/xml').documentElement;
  return applyMods(hex, el);
}

// ---- text ------------------------------------------------------------------

interface ParaStyle {
  algn: string;
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: Hex | null;
  bullet: { kind: 'none' } | { kind: 'char'; char: string } | { kind: 'num'; scheme: string; start: number };
  marL: number;
  indent: number;
  spcBef: number;
  spcAft: number;
  lnSpc: number;
}

function lstStyles(ctx: Ctx, el: Element, parents: Element[], part: string): Element[] {
  const out: Element[] = [];
  const own = path(el, 'txBody', 'lstStyle');
  if (own) out.push(own);
  for (const pe of parents) {
    const ls = path(pe, 'txBody', 'lstStyle');
    if (ls) out.push(ls);
  }
  const ph = phOf(el) ?? (parents[0] ? phOf(parents[0]) : null);
  const tx = path(ctx.master, 'txStyles');
  if (ph) {
    const t = ph.type;
    const which = t === 'title' || t === 'ctrTitle' ? 'titleStyle' : t === 'body' || t === 'subTitle' || t === 'obj' ? 'bodyStyle' : 'otherStyle';
    const s = kid(tx, which);
    if (s) out.push(s);
  } else {
    const s = kid(tx, 'otherStyle');
    if (s) out.push(s);
    if (ctx.presStyle) out.push(ctx.presStyle);
  }
  void part;
  return out;
}

function paraStyle(ctx: Ctx, pPr: Element | null, sources: Element[], header: boolean): ParaStyle {
  const lvl = num(pPr, 'lvl') ?? 0;
  const chain = [pPr, ...sources.map((s) => kid(s, `lvl${lvl + 1}pPr`))].filter(Boolean) as Element[];
  const first = <T,>(get: (e: Element) => T | null | undefined): T | undefined => {
    for (const e of chain) {
      const v = get(e);
      if (v !== null && v !== undefined) return v;
    }
    return undefined;
  };
  const defR = (e: Element) => kid(e, 'defRPr');
  const st: ParaStyle = {
    algn: first((e) => attr(e, 'algn')) ?? 'l',
    size: (first((e) => num(defR(e), 'sz')) ?? 1800) / 100,
    bold: header || first((e) => (attr(defR(e), 'b') === null ? null : attr(defR(e), 'b') === '1')) === true,
    italic: first((e) => (attr(defR(e), 'i') === null ? null : attr(defR(e), 'i') === '1')) === true,
    underline: false,
    color: header ? 'FFFFFF' : (first((e) => colorIn(kid(defR(e), 'solidFill'), ctx.theme)) ?? null),
    bullet: { kind: 'none' },
    marL: (first((e) => num(e, 'marL')) ?? 0) / EMU,
    indent: (first((e) => num(e, 'indent')) ?? 0) / EMU,
    spcBef: 0,
    spcAft: 0,
    lnSpc: 1,
  };
  for (const e of chain) {
    if (kid(e, 'buNone')) break;
    const bc = kid(e, 'buChar');
    if (bc) {
      const ch = attr(bc, 'char') ?? '•';
      const code = ch.charCodeAt(0);
      st.bullet = { kind: 'char', char: code >= 0xf000 || code < 0x20 || /[§Ø]/.test(ch) ? '•' : ch };
      break;
    }
    const an = kid(e, 'buAutoNum');
    if (an) {
      st.bullet = { kind: 'num', scheme: attr(an, 'type') ?? 'arabicPeriod', start: num(an, 'startAt') ?? 1 };
      break;
    }
  }
  const spc = (name: string) => first((e) => {
    const s = kid(e, name);
    if (!s) return null;
    const pts = num(kid(s, 'spcPts'), 'val');
    if (pts !== undefined) return { pts: pts / 100 };
    const pct = num(kid(s, 'spcPct'), 'val');
    if (pct !== undefined) return { pct: pct / 100000 };
    return null;
  });
  const bef = spc('spcBef');
  const aft = spc('spcAft');
  const ls = spc('lnSpc');
  st.spcBef = bef ? ('pts' in bef ? bef.pts! : bef.pct! * st.size * 1.2) : 0;
  st.spcAft = aft ? ('pts' in aft ? aft.pts! : aft.pct! * st.size * 1.2) : 0;
  st.lnSpc = ls && 'pct' in ls ? ls.pct! : 1;
  return st;
}

interface TRun {
  text: string;
  font: PDFFont;
  size: number;
  color: RGB;
  underline: boolean;
  link?: string;
}

function bodyPr(txBody: Element, parents: Element[]) {
  const chain = [kid(txBody, 'bodyPr'), ...parents.map((p) => path(p, 'txBody', 'bodyPr'))].filter(Boolean) as Element[];
  const get = (n: string) => {
    for (const e of chain) {
      const v = attr(e, n);
      if (v !== null) return v;
    }
    return null;
  };
  const autofit = kid(chain[0] ?? null, 'normAutofit');
  return {
    l: Number(get('lIns') ?? 91440) / EMU,
    r: Number(get('rIns') ?? 91440) / EMU,
    t: Number(get('tIns') ?? 45720) / EMU,
    b: Number(get('bIns') ?? 45720) / EMU,
    anchor: get('anchor') ?? 't',
    wrap: get('wrap') !== 'none',
    scale: (num(autofit, 'fontScale') ?? 100000) / 100000,
  };
}

interface LaidPara {
  lines: { runs: TRun[]; width: number; size: number }[];
  st: ParaStyle;
  bullet: string | null;
  before: number;
  after: number;
}

function layoutParas(ctx: Ctx, txBody: Element, width: number, el: Element | null, parents: Element[], header: boolean, scale: number, wrap: boolean): LaidPara[] {
  const sources = el ? lstStyles(ctx, el, parents, ctx.slidePath) : [];
  const counters: number[] = [];
  const out: LaidPara[] = [];
  const partRels = rels(ctx.p, ctx.slidePath);
  for (const p of kids(txBody, 'p')) {
    const pPr = kid(p, 'pPr');
    const st = paraStyle(ctx, pPr, sources, header);
    const lvl = num(pPr, 'lvl') ?? 0;
    const runs: TRun[] = [];
    for (const r of kids(p)) {
      if (r.localName === 'br') {
        runs.push({ text: '\n', font: ctx.fonts.regular, size: st.size * scale, color: rgb(0, 0, 0), underline: false });
        continue;
      }
      if (r.localName !== 'r' && r.localName !== 'fld') continue;
      const rPr = kid(r, 'rPr');
      let text = kid(r, 't')?.textContent ?? '';
      if (r.localName === 'fld' && attr(r, 'type') === 'slidenum') text = String(ctx.slideNo);
      const bold = attr(rPr, 'b') === null ? st.bold : attr(rPr, 'b') === '1';
      const italic = attr(rPr, 'i') === null ? st.italic : attr(rPr, 'i') === '1';
      const size = ((num(rPr, 'sz') ?? st.size * 100) / 100) * scale;
      const color = colorIn(kid(rPr, 'solidFill'), ctx.theme) ?? st.color ?? colorIn(kid(kids(el ?? null).find((k) => k.localName === 'style') ?? null, 'fontRef'), ctx.theme) ?? ctx.theme.colors[ctx.theme.map.tx1 ?? 'dk1'] ?? '000000';
      const font = bold && italic ? ctx.fonts.boldItalic : bold ? ctx.fonts.bold : italic ? ctx.fonts.italic : ctx.fonts.regular;
      const caps = attr(rPr, 'cap');
      if (caps === 'all') text = text.toUpperCase();
      const linkRel = partRels.get(attr(kid(rPr, 'hlinkClick'), 'id') ?? '');
      runs.push({ text: clean(text), font, size, color: hexToRgb(color), underline: (attr(rPr, 'u') ?? 'none') !== 'none' || !!linkRel?.external, link: linkRel?.external ? linkRel.target : undefined });
    }
    const endSize = ((num(kid(p, 'endParaRPr'), 'sz') ?? st.size * 100) / 100) * scale;
    const hasText = runs.some((r) => r.text.trim());
    let bullet: string | null = null;
    counters.length = lvl + 1;
    if (hasText && st.bullet.kind === 'char') bullet = st.bullet.char;
    if (hasText && st.bullet.kind === 'num') {
      counters[lvl] = (counters[lvl] ?? st.bullet.start - 1) + 1;
      bullet = numLabel(counters[lvl], st.bullet.scheme);
    }
    const indentL = st.marL;
    const lines = wrapRuns(runs, wrap ? Math.max(10, width - indentL) : Infinity, hasText ? Math.max(...runs.map((r) => r.size)) : endSize);
    out.push({ lines, st, bullet, before: st.spcBef * scale, after: st.spcAft * scale });
  }
  return out;
}

function numLabel(n: number, scheme: string): string {
  const roman = (v: number) => {
    const map: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
    let s = '';
    let x = v;
    for (const [k, r] of map) while (x >= k) {
      s += r;
      x -= k;
    }
    return s;
  };
  let core = String(n);
  if (scheme.startsWith('alphaLc')) core = String.fromCharCode(96 + ((n - 1) % 26) + 1);
  else if (scheme.startsWith('alphaUc')) core = String.fromCharCode(64 + ((n - 1) % 26) + 1);
  else if (scheme.startsWith('romanLc')) core = roman(n);
  else if (scheme.startsWith('romanUc')) core = roman(n).toUpperCase();
  if (scheme.endsWith('ParenBoth')) return `(${core})`;
  if (scheme.endsWith('ParenR')) return `${core})`;
  return `${core}.`;
}

function wrapRuns(runs: TRun[], width: number, emptySize: number) {
  const lines: { runs: TRun[]; width: number; size: number }[] = [];
  let cur: TRun[] = [];
  let w = 0;
  const push = () => {
    while (cur.length && !cur[cur.length - 1].text.trim()) w -= measure(cur.pop()!);
    lines.push({ runs: cur, width: w, size: cur.length ? Math.max(...cur.map((r) => r.size)) : emptySize });
    cur = [];
    w = 0;
  };
  for (const r of runs) {
    if (r.text === '\n') {
      push();
      continue;
    }
    for (const part of r.text.split(/(\s+)/)) {
      if (!part) continue;
      const piece = { ...r, text: part };
      const pw = measure(piece);
      if (/^\s+$/.test(part)) {
        if (cur.length) {
          cur.push(piece);
          w += pw;
        }
        continue;
      }
      if (w + pw > width && cur.length) push();
      if (pw > width) {
        let buf = '';
        for (const ch of Array.from(part)) {
          if (measure({ ...r, text: buf + ch }) > width && buf) {
            cur.push({ ...r, text: buf });
            w += measure({ ...r, text: buf });
            push();
            buf = ch;
          } else buf += ch;
        }
        if (buf) {
          cur.push({ ...r, text: buf });
          w += measure({ ...r, text: buf });
        }
        continue;
      }
      cur.push(piece);
      w += pw;
    }
  }
  if (cur.length || !lines.length) push();
  return lines;
}

function measure(r: TRun): number {
  try {
    return r.font.widthOfTextAtSize(r.text, r.size);
  } catch {
    return r.text.length * r.size * 0.55;
  }
}

function clean(t: string): string {
  return t.replace(/\t/g, '    ').replace(/[\u0000-\u0008\u000b-\u001f\u007f​﻿]/g, '').replace(/ /g, ' ');
}

function paraHeight(p: LaidPara): number {
  return p.before + p.after + p.lines.reduce((h, l) => h + l.size * 1.2 * p.st.lnSpc, 0);
}

function measureText(ctx: Ctx, txBody: Element, width: number, el: Element | null, parents: Element[], header: boolean): number {
  const paras = layoutParas(ctx, txBody, width, el, parents, header, 1, true);
  return paras.reduce((h, p) => h + paraHeight(p), 0);
}

function drawText(ctx: Ctx, txBody: Element, box: Box, el: Element, parents: Element[], part: string, over: { header?: boolean; ins?: { l: number; r: number; t: number; b: number }; anchor?: string } = {}) {
  const bp = bodyPr(txBody, parents);
  const ins = over.ins ?? bp;
  const anchor = over.anchor ?? bp.anchor;
  const innerW = box.w - ins.l - ins.r;
  const paras = layoutParas(ctx, txBody, innerW, el, parents, !!over.header, bp.scale, bp.wrap);
  if (!paras.some((p) => p.lines.some((l) => l.runs.some((r) => r.text.trim())))) return;
  const total = paras.reduce((h, p) => h + paraHeight(p), 0);
  const innerH = box.h - ins.t - ins.b;
  let y = box.y + ins.t + (anchor === 'ctr' ? (innerH - total) / 2 : anchor === 'b' ? innerH - total : 0);
  const H = ctx.p.height;
  for (const p of paras) {
    y += p.before;
    p.lines.forEach((ln, li) => {
      const lh = ln.size * 1.2 * p.st.lnSpc;
      const base = H - (y + ln.size * 0.95 + (lh - ln.size * 1.2) / 2);
      const left = box.x + ins.l + p.st.marL;
      const avail = innerW - p.st.marL;
      let x = left;
      if (p.st.algn === 'ctr') x = left + (avail - ln.width) / 2;
      else if (p.st.algn === 'r') x = left + avail - ln.width;
      if (li === 0 && p.bullet && ln.runs[0]) {
        const r0 = ln.runs[0];
        const bx = box.x + ins.l + p.st.marL + p.st.indent;
        ctx.page.drawText(p.bullet, { x: Math.max(box.x, bx), y: base, size: r0.size, font: ctx.fonts.regular, color: r0.color });
      }
      for (const r of ln.runs) {
        const w = measure(r);
        if (r.text.trim()) ctx.page.drawText(r.text, { x, y: base, size: r.size, font: r.font, color: r.color });
        if (r.underline && r.text.trim()) ctx.page.drawLine({ start: { x, y: base - r.size * 0.12 }, end: { x: x + w, y: base - r.size * 0.12 }, thickness: Math.max(0.5, r.size / 18), color: r.color });
        if (r.link && /^(https?:|mailto:)/i.test(r.link)) {
          const c = ctx.doc.context;
          ctx.page.node.addAnnot(c.register(c.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, base - r.size * 0.25, x + w, base + r.size * 0.9], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(r.link) } })));
        }
        x += w;
      }
      y += lh;
    });
    y += p.after;
  }
  void part;
}
