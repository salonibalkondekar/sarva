// Reading, checking, cleaning and drawing SVG files. Nothing here runs the file's scripts.

import { tryParse, toHex } from './color.ts';

export const SVG_NS = 'http://www.w3.org/2000/svg';

export class SvgError extends Error {}

/** Parse SVG text. Throws SvgError with a plain message when it isn't usable SVG. */
export function readSvg(text: string): Document {
  const t = text.replace(/^﻿/, '').trim();
  if (!t) throw new SvgError('There is no SVG here yet.');
  if (!/<svg[\s>]/i.test(t)) throw new SvgError('This isn’t SVG: there is no <svg> tag.');
  const doc = new DOMParser().parseFromString(t, 'image/svg+xml');
  const err = doc.querySelector('parsererror');
  if (err) {
    const line = /line (\d+)/i.exec(err.textContent ?? '')?.[1];
    throw new SvgError(`The SVG has a mistake${line ? ` on line ${line}` : ''}: ${(err.textContent ?? '').split('\n').find((l) => /error/i.test(l))?.replace(/^.*?error[^:]*:\s*/i, '').trim() || 'it isn’t well-formed XML'}.`);
  }
  const root = doc.documentElement;
  if (root.localName !== 'svg') throw new SvgError('The file’s outer tag isn’t <svg>.');
  if (root.namespaceURI !== SVG_NS) throw new SvgError('The <svg> tag is missing xmlns="http://www.w3.org/2000/svg", so browsers won’t draw it as an image.');
  return doc;
}

/** Decode file bytes, including gzip-compressed .svgz. */
export async function svgText(file: Blob & { name?: string }): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const s = file.stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(s).text();
  }
  return file.text();
}

const UNITS: Record<string, number> = { px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
/** A length in px, or NaN for % and missing values. */
export function lengthPx(v: string | null): number {
  if (!v) return NaN;
  const m = /^\s*([\d.]+(?:e[-+]?\d+)?)\s*(px|pt|pc|mm|cm|in)?\s*$/i.exec(v);
  return m ? Number(m[1]) * UNITS[(m[2] ?? 'px').toLowerCase()] : NaN;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export function viewBoxOf(root: Element): Box | null {
  const vb = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  return vb && vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0 ? { x: vb[0], y: vb[1], w: vb[2], h: vb[3] } : null;
}

/** The size the SVG asks to be drawn at, falling back to the viewBox, then 300 × 150 like browsers. */
export function naturalSize(root: Element): { w: number; h: number; from: 'size' | 'viewBox' | 'default' } {
  const w = lengthPx(root.getAttribute('width'));
  const h = lengthPx(root.getAttribute('height'));
  const vb = viewBoxOf(root);
  if (w > 0 && h > 0) return { w, h, from: 'size' };
  if (vb) {
    if (w > 0) return { w, h: (w * vb.h) / vb.w, from: 'size' };
    if (h > 0) return { w: (h * vb.w) / vb.h, h, from: 'size' };
    return { w: vb.w, h: vb.h, from: 'viewBox' };
  }
  return { w: w > 0 ? w : 300, h: h > 0 ? h : 150, from: 'default' };
}

// ---------- cleaning

const EXTERNAL = /^\s*(?!#|data:image\/(?:png|jpe?g|gif|webp|avif|bmp);)/i;
/** A copy that is safe to put on the page: no scripts, event handlers, foreign HTML or outside links. */
export function sanitize(doc: Document): Document {
  const d = doc.cloneNode(true) as Document;
  d.querySelectorAll('script, foreignObject, iframe, embed, object, audio, video, handler, listener').forEach((e) => e.remove());
  for (const el of [d.documentElement, ...d.documentElement.querySelectorAll('*')]) {
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on')) el.removeAttribute(a.name);
      else if ((n === 'href' || n === 'xlink:href' || n === 'src') && EXTERNAL.test(a.value)) el.removeAttribute(a.name);
      else if (/url\(\s*['"]?\s*(?!#|data:)/i.test(a.value) || /javascript:/i.test(a.value)) el.removeAttribute(a.name);
    }
    if (el.localName === 'set' || el.localName === 'animate') {
      const t = (el.getAttribute('attributeName') ?? '').toLowerCase();
      if (t.includes('href') || t.startsWith('on')) el.remove();
    }
  }
  d.querySelectorAll('style').forEach((s) => {
    s.textContent = (s.textContent ?? '').replace(/@import[^;]+;?/gi, '').replace(/url\(\s*['"]?\s*(?!#|data:)[^)]*\)/gi, 'none');
  });
  return d;
}

export const serialize = (doc: Document | Element) => new XMLSerializer().serializeToString(doc);

// ---------- looking inside

export interface Risk {
  kind: 'script' | 'handler' | 'external' | 'foreign' | 'import';
  text: string;
}
export interface SvgInfo {
  size: { w: number; h: number; from: string };
  width: string | null;
  height: string | null;
  viewBox: Box | null;
  bytes: number;
  elements: number;
  counts: [string, number][];
  colors: { hex: string; uses: number; raw: string[] }[];
  ids: string[];
  images: { href: string; bytes: number; external: boolean }[];
  fonts: string[];
  text: string[];
  paths: number;
  pathData: number;
  risks: Risk[];
  title: string;
  hasStyle: boolean;
  editor: string | null;
  comments: number;
}

const PAINT = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color'];
const NONE = new Set(['none', 'transparent', 'currentcolor', 'inherit', 'initial', 'unset']);

/** Every colour written in the file, wherever it is. */
export function colorsIn(doc: Document): Map<string, { uses: number; raw: Set<string> }> {
  const found = new Map<string, { uses: number; raw: Set<string> }>();
  const add = (v: string) => {
    const raw = v.trim();
    if (!raw || NONE.has(raw.toLowerCase()) || raw.startsWith('url(')) return;
    const c = tryParse(raw);
    if (!c) return;
    const hex = toHex({ ...c, a: 1 });
    const e = found.get(hex) ?? { uses: 0, raw: new Set() };
    e.uses += 1;
    e.raw.add(raw);
    found.set(hex, e);
  };
  for (const el of doc.querySelectorAll('*')) {
    for (const p of PAINT) {
      const v = el.getAttribute(p);
      if (v) add(v);
    }
    const st = el.getAttribute('style');
    if (st) for (const m of st.matchAll(/(?:^|;)\s*(fill|stroke|stop-color|flood-color|lighting-color|color)\s*:\s*([^;]+)/gi)) add(m[2]);
  }
  doc.querySelectorAll('style').forEach((s) => {
    for (const m of (s.textContent ?? '').matchAll(/(fill|stroke|stop-color|flood-color|color)\s*:\s*([^;}]+)/gi)) add(m[2]);
  });
  return found;
}

export function inspect(doc: Document, bytes: number): SvgInfo {
  const root = doc.documentElement;
  const all = [...root.querySelectorAll('*')];
  const counts = new Map<string, number>();
  for (const el of all) counts.set(el.localName, (counts.get(el.localName) ?? 0) + 1);
  const risks: Risk[] = [];
  const scripts = root.querySelectorAll('script').length;
  if (scripts) risks.push({ kind: 'script', text: `${scripts} script${scripts > 1 ? 's' : ''}` });
  const handlers = [root, ...all].flatMap((el) => [...el.attributes].filter((a) => /^on/i.test(a.name)).map((a) => `${el.localName} ${a.name}`));
  if (handlers.length) risks.push({ kind: 'handler', text: `${handlers.length} event handler${handlers.length > 1 ? 's' : ''} (${[...new Set(handlers)].slice(0, 3).join(', ')})` });
  const foreign = root.querySelectorAll('foreignObject').length;
  if (foreign) risks.push({ kind: 'foreign', text: `${foreign} block${foreign > 1 ? 's' : ''} of HTML inside (foreignObject)` });
  const images: SvgInfo['images'] = [];
  const links = new Set<string>();
  for (const el of [root, ...all]) {
    const href = el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
    if (href && !href.startsWith('#')) {
      if (el.localName === 'image') images.push({ href: href.startsWith('data:') ? `${href.slice(0, 30)}…` : href, bytes: href.length, external: !href.startsWith('data:') });
      if (!href.startsWith('data:')) links.add(href);
    }
  }
  if (links.size) risks.push({ kind: 'external', text: `links to ${links.size} outside address${links.size > 1 ? 'es' : ''}: ${[...links].slice(0, 2).join(', ')}` });
  const styleText = [...root.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
  if (/@import/i.test(styleText)) risks.push({ kind: 'import', text: 'its CSS pulls in another file (@import)' });
  const fonts = new Set<string>();
  for (const el of [root, ...all]) {
    const f = el.getAttribute('font-family') ?? /font-family\s*:\s*([^;]+)/i.exec(el.getAttribute('style') ?? '')?.[1];
    if (f) fonts.add(f.replace(/['"]/g, '').trim());
  }
  for (const m of styleText.matchAll(/font-family\s*:\s*([^;}]+)/gi)) fonts.add(m[1].replace(/['"]/g, '').trim());
  const paths = root.querySelectorAll('path');
  let pathData = 0;
  paths.forEach((p) => (pathData += (p.getAttribute('d') ?? '').length));
  const editorNs = [...root.attributes].map((a) => a.value).find((v) => /inkscape|sodipodi|adobe|sketch|figma|illustrator/i.test(v));
  const gen = /<!--\s*Generator:\s*([^-]+)/i.exec(serialize(doc))?.[1]?.trim();
  let comments = 0;
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) comments++;
  return {
    size: naturalSize(root),
    width: root.getAttribute('width'),
    height: root.getAttribute('height'),
    viewBox: viewBoxOf(root),
    bytes,
    elements: all.length + 1,
    counts: [...counts].sort((a, b) => b[1] - a[1]),
    colors: [...colorsIn(doc)].map(([hex, v]) => ({ hex, uses: v.uses, raw: [...v.raw] })).sort((a, b) => b.uses - a.uses),
    ids: [root, ...all].map((e) => e.getAttribute('id')).filter((x): x is string => !!x),
    images,
    fonts: [...fonts],
    text: [...root.querySelectorAll('text')].map((t) => (t.textContent ?? '').trim()).filter(Boolean),
    paths: paths.length,
    pathData,
    risks,
    title: root.querySelector(':scope > title')?.textContent?.trim() ?? '',
    hasStyle: !!styleText,
    editor: gen ?? (editorNs ? (/inkscape|sodipodi/i.test(editorNs) ? 'Inkscape' : /adobe|illustrator/i.test(editorNs) ? 'Adobe Illustrator' : /sketch/i.test(editorNs) ? 'Sketch' : 'Figma') : null),
    comments,
  };
}

/** Swap one colour for another everywhere it is written. */
export function recolor(doc: Document, fromHex: string, to: string): Document {
  const d = doc.cloneNode(true) as Document;
  const same = (v: string) => {
    const c = tryParse(v.trim());
    return !!c && toHex({ ...c, a: 1 }) === fromHex;
  };
  const swapIn = (text: string, re: RegExp) => text.replace(re, (m, p: string, v: string) => (same(v) ? m.replace(v.trim(), to) : m));
  for (const el of d.querySelectorAll('*')) {
    for (const p of PAINT) {
      const v = el.getAttribute(p);
      if (v && same(v)) el.setAttribute(p, to);
    }
    const st = el.getAttribute('style');
    if (st) el.setAttribute('style', swapIn(st, /(fill|stroke|stop-color|flood-color|lighting-color|color)\s*:\s*([^;]+)/gi));
  }
  d.querySelectorAll('style').forEach((s) => {
    s.textContent = swapIn(s.textContent ?? '', /(fill|stroke|stop-color|flood-color|color)\s*:\s*([^;}]+)/gi);
  });
  return d;
}

// ---------- drawing

/** Draw the SVG into a canvas of the given size. Scripts never run: browsers draw SVG images without them. */
export async function rasterize(text: string, w: number, h: number, background?: string): Promise<HTMLCanvasElement> {
  const doc = readSvg(text);
  const root = doc.documentElement;
  // give the image a definite size, keeping its own aspect handling
  if (!viewBoxOf(root)) {
    const n = naturalSize(root);
    root.setAttribute('viewBox', `0 0 ${n.w} ${n.h}`);
  }
  root.setAttribute('width', String(w));
  root.setAttribute('height', String(h));
  const url = URL.createObjectURL(new Blob([serialize(doc)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new SvgError('The browser couldn’t draw this SVG.');
    });
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const g = c.getContext('2d')!;
    if (background) {
      g.fillStyle = background;
      g.fillRect(0, 0, c.width, c.height);
    }
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Largest difference in any channel between two drawings of the same size, 0–255, and the share of pixels that differ by more than 8. */
export function pixelDiff(a: HTMLCanvasElement, b: HTMLCanvasElement): { max: number; changed: number } {
  const da = a.getContext('2d')!.getImageData(0, 0, a.width, a.height).data;
  const db = b.getContext('2d')!.getImageData(0, 0, b.width, b.height).data;
  let max = 0;
  let changed = 0;
  for (let i = 0; i < da.length; i += 4) {
    // compare colours as drawn over white, so fully clear pixels with different hidden colours don't count
    let m = 0;
    for (let k = 0; k < 3; k++) {
      const x = 255 + ((da[i + k] - 255) * da[i + 3]) / 255;
      const y = 255 + ((db[i + k] - 255) * db[i + 3]) / 255;
      m = Math.max(m, Math.abs(x - y));
    }
    if (m > max) max = m;
    if (m > 8) changed++;
  }
  return { max: Math.round(max), changed: changed / (da.length / 4) };
}

export const kb = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);
export const byteLength = (s: string) => new TextEncoder().encode(s).length;
