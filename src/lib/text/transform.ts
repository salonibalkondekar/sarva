// Plain text in, plain text out. Shared by the line and clean-up tools.

export const splitLines = (t: string) => t.split(/\r\n|\r|\n/);
const eol = (t: string) => (t.includes('\r\n') ? '\r\n' : '\n');
const joinLike = (orig: string, ls: string[]) => ls.join(eol(orig));

export interface DedupeOpts {
  ignoreCase: boolean;
  trim: boolean;
  keep: 'first' | 'last' | 'unique';
  keepEmpty: boolean;
}

/** Removes repeated lines. "unique" keeps only lines that appear exactly once. */
export function dedupeLines(text: string, o: DedupeOpts): { text: string; removed: number } {
  const ls = splitLines(text);
  const key = (l: string) => {
    let k = o.trim ? l.trim() : l;
    if (o.ignoreCase) k = k.toLocaleLowerCase();
    return k;
  };
  const count = new Map<string, number>();
  for (const l of ls) count.set(key(l), (count.get(key(l)) ?? 0) + 1);
  let out: string[];
  if (o.keep === 'unique') out = ls.filter((l) => (o.keepEmpty && !l.trim()) || count.get(key(l)) === 1);
  else {
    const seen = new Set<string>();
    const src = o.keep === 'last' ? [...ls].reverse() : ls;
    out = [];
    for (const l of src) {
      const k = key(l);
      if (o.keepEmpty && !l.trim()) {
        out.push(l);
        continue;
      }
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(l);
    }
    if (o.keep === 'last') out.reverse();
  }
  return { text: joinLike(text, out), removed: ls.length - out.length };
}

export type SortMode = 'az' | 'za' | 'natural' | 'number' | 'length' | 'lengthDesc';

const collator = (ignoreCase: boolean, numeric: boolean) => new Intl.Collator(undefined, { sensitivity: ignoreCase ? 'base' : 'variant', numeric, caseFirst: 'upper' });

export function sortLines(text: string, o: { mode: SortMode; ignoreCase: boolean; dedupe: boolean; skipEmpty: boolean; header: boolean }): string {
  let ls = splitLines(text);
  let head: string[] = [];
  if (o.header && ls.length) head = ls.splice(0, 1);
  if (o.skipEmpty) ls = ls.filter((l) => l.trim());
  if (o.dedupe) {
    const seen = new Set<string>();
    ls = ls.filter((l) => {
      const k = o.ignoreCase ? l.toLocaleLowerCase() : l;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const base = collator(o.ignoreCase, o.mode === 'natural');
  // Indents and leading spaces do not decide the order.
  const c = { compare: (a: string, b: string) => base.compare(a.trimStart(), b.trimStart()) || base.compare(a, b) };
  const num = (l: string) => {
    const m = l.replace(/,/g, '').match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i);
    return m ? parseFloat(m[0]) : Number.POSITIVE_INFINITY;
  };
  const len = (l: string) => [...l.trim()].length;
  const cmp: Record<SortMode, (a: string, b: string) => number> = {
    az: (a, b) => c.compare(a, b),
    za: (a, b) => c.compare(b, a),
    natural: (a, b) => c.compare(a, b),
    number: (a, b) => num(a) - num(b) || c.compare(a, b),
    length: (a, b) => len(a) - len(b) || c.compare(a, b),
    lengthDesc: (a, b) => len(b) - len(a) || c.compare(a, b),
  };
  ls.sort(cmp[o.mode]);
  return joinLike(text, [...head, ...ls]);
}

/** A fair shuffle using the browser's secure random numbers. */
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  const r = new Uint32Array(a.length);
  crypto.getRandomValues(r);
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = r[i] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function trimLines(text: string, o: { start: boolean; end: boolean; whole: boolean; tabs: boolean }): string {
  let ls = splitLines(text).map((l) => {
    let x = l;
    if (o.start) x = x.replace(o.tabs ? /^[ \t 　]+/ : /^[  　]+/, '');
    if (o.end) x = x.replace(/[ \t 　]+$/, '');
    return x;
  });
  if (o.whole) {
    while (ls.length && !ls[0].trim()) ls.shift();
    while (ls.length && !ls[ls.length - 1].trim()) ls.pop();
    if (ls.length && !o.start) ls[0] = ls[0].replace(/^\s+/, (m) => m);
  }
  return joinLike(text, ls);
}

export function removeExtraSpaces(text: string, o: { keepIndent: boolean; tabs: boolean; punctuation: boolean; nbsp: boolean; trim: boolean }): string {
  return joinLike(
    text,
    splitLines(text).map((l) => {
      let x = l;
      if (o.nbsp) x = x.replace(/[  -   　]/g, ' ');
      if (o.tabs) x = x.replace(/\t/g, ' ');
      const indent = o.keepIndent ? (x.match(/^[ \t]*/)?.[0] ?? '') : '';
      let body = x.slice(indent.length).replace(/ {2,}/g, ' ');
      if (o.punctuation) body = body.replace(/ +([,.;:!?%)\]}])/g, '$1').replace(/([(\[{]) +/g, '$1');
      if (o.trim) body = body.trim();
      return indent + body;
    }),
  );
}

export function removeEmptyLines(text: string, o: { whitespaceOnly: boolean; mode: 'all' | 'collapse' | 'ends' }): { text: string; removed: number } {
  const ls = splitLines(text);
  const empty = (l: string) => (o.whitespaceOnly ? !l.trim() : l === '');
  let out: string[];
  if (o.mode === 'all') out = ls.filter((l) => !empty(l));
  else if (o.mode === 'collapse') out = ls.filter((l, i) => !(empty(l) && i > 0 && empty(ls[i - 1])));
  else {
    out = [...ls];
    while (out.length && empty(out[0])) out.shift();
    while (out.length && empty(out[out.length - 1])) out.pop();
  }
  return { text: joinLike(text, out), removed: ls.length - out.length };
}

/** Curly quotes, dashes and other typographic characters to plain keyboard ones. */
export function straightenQuotes(text: string, o: { quotes: boolean; dashes: boolean; ellipsis: boolean; spaces: boolean; other: boolean }): string {
  let t = text;
  if (o.quotes) t = t.replace(/[‘’‚‛′‵`´]/g, "'").replace(/[“”„‟″‶«»‹›]/g, (c) => (c === '‹' || c === '›' ? "'" : '"'));
  if (o.dashes) t = t.replace(/[–‒―]/g, '-').replace(/—/g, '--').replace(/[‐‑−]/g, '-');
  if (o.ellipsis) t = t.replace(/…/g, '...');
  if (o.spaces) t = t.replace(/[  -   　]/g, ' ').replace(/[​‌‍⁠﻿]/g, '');
  if (o.other) t = t.replace(/•/g, '*').replace(/×/g, 'x').replace(/⁄/g, '/').replace(/©/g, '(c)').replace(/®/g, '(R)').replace(/™/g, '(TM)');
  return t;
}

/** Straight quotes to typographic ones (the reverse direction). */
export function smartenQuotes(text: string): string {
  return text
    .replace(/(^|[\s([{—\-])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(\w)'(\w)/g, '$1’$2')
    .replace(/(^|[\s([{—\-])'/g, '$1‘')
    .replace(/'/g, '’')
    .replace(/(^|[^-])--(?!-)/g, '$1—')
    .replace(/\.\.\./g, '…');
}

const BLOCK = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'TABLE', 'TR', 'UL', 'TITLE']);

/** The readable text of an HTML document, with paragraphs and list items on their own lines. */
export function stripHtml(html: string, o: { keepBreaks: boolean; links: boolean; images: boolean; bullets: boolean }): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, noscript, template, head > :not(title)').forEach((e) => e.remove());
  if (!o.keepBreaks) return (doc.documentElement.textContent ?? '').replace(/\s+/g, ' ').trim();
  let out = '';
  const walk = (n: Node, pre: boolean) => {
    if (n.nodeType === 3) {
      const t = n.textContent ?? '';
      // Text sitting straight in the body is pasted plain text with a few tags: keep its line breaks.
      const loose = n.parentNode?.nodeName === 'BODY';
      out += pre ? t : loose ? t.replace(/[ \t\f\v]+/g, ' ').replace(/ ?\n ?/g, '\n') : t.replace(/\s+/g, ' ');
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as Element;
    const tag = el.tagName;
    if (tag === 'BR') {
      out += '\n';
      return;
    }
    if (tag === 'IMG') {
      if (o.images && el.getAttribute('alt')) out += `[${el.getAttribute('alt')}]`;
      return;
    }
    const block = BLOCK.has(tag);
    const nl = () => {
      if (out && !out.endsWith('\n')) out += '\n';
    };
    if (block) nl();
    if (tag === 'LI' && o.bullets) out += el.parentElement?.tagName === 'OL' ? `${[...el.parentElement.children].indexOf(el) + 1}. ` : '• ';
    if (tag === 'TD' || tag === 'TH') out += el.previousElementSibling ? '\t' : '';
    for (const c of el.childNodes) walk(c, pre || tag === 'PRE');
    if (tag === 'A' && o.links) {
      const href = el.getAttribute('href');
      if (href && !href.startsWith('#') && href !== el.textContent?.trim()) out += ` (${href})`;
    }
    if (block) nl();
    if (/^H[1-6]$|^P$|^UL$|^OL$|^TABLE$|^BLOCKQUOTE$|^PRE$/.test(tag)) out += '\n';
  };
  walk(doc.body ?? doc.documentElement, false);
  return out
    .split('\n')
    .map((l) => l.replace(/^[  ]+|[  ]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function slugify(text: string, o: { sep: string; lower: boolean; max: number; stop: boolean; ascii: boolean }): string {
  const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'at', 'by', 'with', 'is']);
  let t = text;
  if (o.ascii) {
    t = t
      .replace(/[ßẞ]/g, 'ss')
      .replace(/[æÆ]/g, 'ae')
      .replace(/[øØ]/g, 'o')
      .replace(/[łŁ]/g, 'l')
      .replace(/[đĐ]/g, 'd')
      .replace(/[þÞ]/g, 'th')
      .replace(/[œŒ]/g, 'oe')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '');
  }
  t = t.replace(/&/g, ' and ').replace(/['’]/g, '');
  let parts = t.split(o.ascii ? /[^A-Za-z0-9]+/ : /[^\p{L}\p{N}]+/u).filter(Boolean);
  if (o.lower) parts = parts.map((p) => p.toLocaleLowerCase());
  if (o.stop && parts.length > 2) parts = parts.filter((p) => !STOP.has(p.toLowerCase()));
  let slug = parts.join(o.sep);
  if (o.max > 0 && slug.length > o.max) {
    slug = slug.slice(0, o.max);
    const cut = slug.lastIndexOf(o.sep);
    if (cut > o.max * 0.6 && o.sep) slug = slug.slice(0, cut);
  }
  return slug.replace(new RegExp(`^\\${o.sep || '-'}+|\\${o.sep || '-'}+$`, 'g'), '');
}

/** Characters that are invisible or easy to confuse, for the whitespace tools. */
export const INVISIBLE: { re: RegExp; name: string; show: string }[] = [
  { re: / /g, name: 'Non-breaking space', show: '⍽' },
  { re: /[ -   　]/g, name: 'Other wide or thin space', show: '⎵' },
  { re: /[​‌‍⁠]/g, name: 'Zero-width character', show: '¤' },
  { re: /﻿/g, name: 'Byte order mark', show: '¤' },
  { re: /[­]/g, name: 'Soft hyphen', show: '‐' },
  { re: /[‪-‮⁦-⁩‎‏]/g, name: 'Text direction mark', show: '⇄' },
  { re: /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, name: 'Control character', show: '␀' },
];
