// Text and byte encodings: Base64, Base32, hex, binary, decimal and octal codes,
// URL and HTML escaping, Unicode escapes and code points, ROT ciphers.

export const utf8 = (s: string) => new TextEncoder().encode(s);

/** Bytes as text, or null when they aren't valid UTF-8 (a file, not text). */
export function asText(b: Uint8Array): string | null {
  try {
    const t = new TextDecoder('utf-8', { fatal: true }).decode(b);
    // Control characters other than tab and line breaks mean binary data.
    return /[\u0000-\u0008\u000e-\u001f]/.test(t) ? null : t;
  } catch {
    return null;
  }
}

export class CodecError extends Error {}
const fail = (m: string): never => {
  throw new CodecError(m);
};

// ---- Base64

export interface B64Opts {
  urlSafe: boolean;
  pad: boolean;
  /** Break lines every 76 characters, as email (MIME) does. */
  wrap: boolean;
}

export function b64encode(b: Uint8Array, o: B64Opts): string {
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  let s = btoa(bin);
  if (o.urlSafe) s = s.replace(/\+/g, '-').replace(/\//g, '_');
  if (!o.pad) s = s.replace(/=+$/, '');
  if (o.wrap) s = s.replace(/(.{76})(?=.)/g, '$1\n');
  return s;
}

/** Reads standard or URL-safe Base64, with or without padding, line breaks or a data: prefix. */
export function b64decode(text: string): { bytes: Uint8Array; mime?: string } {
  let s = text.trim();
  let mime: string | undefined;
  const du = /^data:([^;,]*)(?:;[^,]*)?;base64,/i.exec(s);
  if (du) {
    mime = du[1] || undefined;
    s = s.slice(du[0].length);
  }
  s = s.replace(/\s+/g, '');
  const bad = /[^A-Za-z0-9+/_\-=]/.exec(s);
  if (bad) fail(`“${bad[0]}” at position ${bad.index + 1} isn't Base64.`);
  if (/=[^=]/.test(s)) fail('“=” can only come at the end.');
  s = s.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  if (s.length % 4 === 1) fail('One character too many or too few: Base64 comes in groups of 4.');
  s += '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return { bytes: out, mime };
}

// ---- Base32

export type B32Kind = 'rfc' | 'hex' | 'crockford';
const B32: Record<B32Kind, string> = {
  rfc: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
  hex: '0123456789ABCDEFGHIJKLMNOPQRSTUV',
  crockford: '0123456789ABCDEFGHJKMNPQRSTVWXYZ',
};

export function b32encode(b: Uint8Array, kind: B32Kind, pad: boolean): string {
  const abc = B32[kind];
  let out = '';
  let bits = 0;
  let val = 0;
  for (const x of b) {
    val = (val << 8) | x;
    bits += 8;
    while (bits >= 5) {
      out += abc[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += abc[(val << (5 - bits)) & 31];
  if (pad && kind !== 'crockford') out += '='.repeat((8 - (out.length % 8)) % 8);
  return out;
}

export function b32decode(text: string, kind: B32Kind): Uint8Array {
  let s = text.replace(/[\s-]+/g, '').replace(/=+$/, '').toUpperCase();
  if (kind === 'crockford') s = s.replace(/O/g, '0').replace(/[IL]/g, '1');
  const abc = B32[kind];
  const out: number[] = [];
  let bits = 0;
  let val = 0;
  for (let i = 0; i < s.length; i++) {
    const v = abc.indexOf(s[i]);
    if (v < 0) fail(`“${s[i]}” at position ${i + 1} isn't in this Base32 alphabet.`);
    val = ((val << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

// ---- Numbers per byte or per character (hex, binary, decimal, octal)

export interface NumOpts {
  base: 2 | 8 | 10 | 16;
  /** Per UTF-8 byte, or per character (code point). */
  unit: 'bytes' | 'points';
  sep: string;
  upper?: boolean;
  /** Text put before each number, like 0x or \x. */
  prefix?: string;
  /** Pad to full width (8 bits, 2 hex digits, 3 octal digits). */
  pad?: boolean;
}

const WIDTH: Record<number, number> = { 2: 8, 8: 3, 10: 0, 16: 2 };

export function toNumbers(text: string, o: NumOpts): string {
  const vals = o.unit === 'bytes' ? [...utf8(text)] : [...text].map((c) => c.codePointAt(0)!);
  return vals
    .map((v) => {
      let s = v.toString(o.base);
      if (o.pad !== false && WIDTH[o.base]) s = s.padStart(o.unit === 'points' && v > 255 ? Math.ceil(s.length / WIDTH[o.base]) * WIDTH[o.base] : WIDTH[o.base], '0');
      if (o.upper) s = s.toUpperCase();
      return (o.prefix ?? '') + s;
    })
    .join(o.sep);
}

/** Reads numbers back into text. Hex and binary with no gaps are read in fixed-width chunks. */
export function fromNumbers(text: string, o: Pick<NumOpts, 'base' | 'unit'>): Uint8Array | string {
  let s = text.trim();
  if (o.base === 16) s = s.replace(/0x|\\x|%|&#x|U\+/gi, ' ');
  if (o.base === 2) s = s.replace(/0b/gi, ' ');
  if (o.base === 8) s = s.replace(/\\|0o/gi, ' ');
  const digits = { 2: '01', 8: '0-7', 10: '0-9', 16: '0-9a-fA-F' }[o.base];
  const bad = new RegExp(`[^${digits}\\s,;:.|-]`).exec(s);
  if (bad) fail(`“${bad[0]}” isn't a ${{ 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hex' }[o.base]} digit.`);
  let tokens = s.split(/[\s,;:.|-]+/).filter(Boolean);
  const w = WIDTH[o.base];
  // One long run with no separators: split into bytes.
  if (tokens.length === 1 && w && o.unit === 'bytes' && tokens[0].length > w) {
    const t = tokens[0];
    if (t.length % w) fail(`${t.length} digits don't split evenly into bytes of ${w}.`);
    tokens = t.match(new RegExp(`.{${w}}`, 'g'))!;
  }
  const vals = tokens.map((t) => parseInt(t, o.base));
  if (o.unit === 'points') {
    const big = vals.find((v) => v > 0x10ffff);
    if (big !== undefined) fail(`${big.toString(o.base)} is past the last Unicode character.`);
    return String.fromCodePoint(...vals);
  }
  const big = vals.find((v) => v > 255);
  if (big !== undefined) fail(`${big.toString(o.base)} is more than one byte (255).`);
  return new Uint8Array(vals);
}

// ---- URL

export type UrlMode = 'component' | 'uri' | 'form' | 'all';
export function urlEncode(text: string, mode: UrlMode): string {
  if (mode === 'uri') return encodeURI(text);
  if (mode === 'all') return [...utf8(text)].map((b) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`).join('');
  const s = encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return mode === 'form' ? s.replace(/%20/g, '+') : s;
}

/** Decodes %XX sequences; broken ones are left as they are and counted. */
export function urlDecode(text: string, plusIsSpace: boolean): { text: string; bad: number } {
  const s = plusIsSpace ? text.replace(/\+/g, ' ') : text;
  let bad = 0;
  const out = s.replace(/(?:%[0-9a-f]{2})+/gi, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      // Decode the valid parts of a mixed run, keep the rest.
      const bytes = run.match(/%[0-9a-f]{2}/gi)!.map((x) => parseInt(x.slice(1), 16));
      const t = new TextDecoder('utf-8').decode(new Uint8Array(bytes));
      bad += (t.match(/�/g) ?? []).length;
      return t;
    }
  });
  bad += (out.match(/%(?![0-9a-f]{2})/gi) ?? []).length;
  return { text: out, bad };
}

// ---- HTML entities

const NAMED: Record<string, string> = {
  '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot', "'": 'apos', ' ': 'nbsp', '©': 'copy', '®': 'reg', '™': 'trade', '€': 'euro', '£': 'pound', '¥': 'yen', '¢': 'cent',
  '—': 'mdash', '–': 'ndash', '…': 'hellip', '‘': 'lsquo', '’': 'rsquo', '“': 'ldquo', '”': 'rdquo', '«': 'laquo', '»': 'raquo', '°': 'deg', '±': 'plusmn', '×': 'times',
  '÷': 'divide', '·': 'middot', '•': 'bull', '←': 'larr', '→': 'rarr', '↑': 'uarr', '↓': 'darr', '♥': 'hearts', '§': 'sect', '¶': 'para', '½': 'frac12', '¼': 'frac14',
  '¾': 'frac34', 'é': 'eacute', 'è': 'egrave', 'ê': 'ecirc', 'á': 'aacute', 'à': 'agrave', 'ä': 'auml', 'ö': 'ouml', 'ü': 'uuml', 'ñ': 'ntilde', 'ç': 'ccedil', 'ß': 'szlig',
};

export interface HtmlOpts {
  /** Which characters: only the five that break HTML, or every non-ASCII character too. */
  which: 'basic' | 'nonascii';
  style: 'named' | 'decimal' | 'hex';
}
export function htmlEncode(text: string, o: HtmlOpts): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const must = ch === '&' || ch === '<' || ch === '>' || ch === '"' || ch === "'";
    if (!must && !(o.which === 'nonascii' && cp > 126)) {
      out += ch;
      continue;
    }
    if (o.style === 'named' && NAMED[ch] && !(ch === "'" && o.which === 'basic')) out += `&${NAMED[ch]};`;
    else if (o.style === 'hex' || (o.style === 'named' && cp > 126)) out += `&#x${cp.toString(16).toUpperCase()};`;
    else out += `&#${cp};`;
  }
  return out;
}

/** Decodes every HTML entity (all 2,000+ names) the way a browser does. */
export function htmlDecode(text: string): string {
  if (typeof document === 'undefined') return text;
  const t = document.createElement('textarea');
  t.innerHTML = text;
  return t.value;
}

// ---- Unicode escapes

export type EscStyle = 'js' | 'es6' | 'python' | 'css' | 'html';
export function unicodeEscape(text: string, style: EscStyle, all: boolean): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (!all && cp < 128) {
      out += ch;
      continue;
    }
    const h = (n: number, w: number) => n.toString(16).toUpperCase().padStart(w, '0');
    if (style === 'es6') out += `\\u{${h(cp, 1)}}`;
    else if (style === 'python') out += cp > 0xffff ? `\\U${h(cp, 8)}` : `\\u${h(cp, 4)}`;
    else if (style === 'css') out += `\\${h(cp, 1)} `;
    else if (style === 'html') out += `&#x${h(cp, 1)};`;
    else if (cp > 0xffff) {
      const v = cp - 0x10000;
      out += `\\u${h(0xd800 + (v >> 10), 4)}\\u${h(0xdc00 + (v & 0x3ff), 4)}`;
    } else out += `\\u${h(cp, 4)}`;
  }
  return out;
}

const SIMPLE: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0', '\\': '\\', '"': '"', "'": "'", '/': '/' };
/** Reads JavaScript, Python, CSS and HTML escapes back into characters. */
export function unicodeUnescape(text: string, css: boolean): string {
  const re = css
    ? /\\([0-9a-fA-F]{1,6}) ?|\\(.)/g
    : /\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\U([0-9a-fA-F]{8})|\\x([0-9a-fA-F]{2})|&#x([0-9a-fA-F]+);|&#(\d+);|\\([ntrbfv0\\"'/])/g;
  const out = text.replace(re, (m, a, b, c, d, e, f, g) => {
    if (css) return a ? cp(parseInt(a, 16), m) : b;
    const hex = a ?? b ?? c ?? d ?? e;
    if (hex) return cp(parseInt(hex, 16), m);
    if (f) return cp(parseInt(f, 10), m);
    return SIMPLE[g] ?? m;
  });
  // Join surrogate pairs written as two \u escapes.
  return out;
}
const cp = (n: number, m: string) => (n <= 0x10ffff ? String.fromCharCode(...(n > 0xffff ? [0xd800 + ((n - 0x10000) >> 10), 0xdc00 + ((n - 0x10000) & 0x3ff)] : [n])) : m);

// ---- Code points

export type CpFormat = 'U+' | '0x' | 'decimal';
export function toCodePoints(text: string, f: CpFormat, sep: string): string {
  return [...text].map((c) => {
    const n = c.codePointAt(0)!;
    return f === 'decimal' ? String(n) : `${f}${n.toString(16).toUpperCase().padStart(4, '0')}`;
  }).join(sep);
}
export function fromCodePoints(text: string, f: CpFormat): string {
  const tokens = text.split(/[\s,;]+/).filter(Boolean);
  const vals = tokens.map((t) => {
    const hex = /^(?:U\+|0x|\\u|&#x)/i.test(t) || f !== 'decimal';
    const body = t.replace(/^(?:U\+|0x|\\u\{?|&#x?)/i, '').replace(/[};]$/, '');
    if (!(hex ? /^[0-9a-f]+$/i : /^\d+$/).test(body)) fail(`“${t}” isn't a code point.`);
    const v = parseInt(body, hex ? 16 : 10);
    if (v > 0x10ffff) fail(`${t} is past the last Unicode character (U+10FFFF).`);
    return v;
  });
  return String.fromCodePoint(...vals);
}

// ---- ROT

export type RotKind = 'rot13' | 'rot47' | 'rot18' | 'rotn';
export function rot(text: string, kind: RotKind, n = 13): string {
  return text.replace(/[\s\S]/g, (ch) => {
    const c = ch.charCodeAt(0);
    if (kind === 'rot47') return c >= 33 && c <= 126 ? String.fromCharCode(33 + ((c - 33 + 47) % 94)) : ch;
    const shift = kind === 'rotn' ? ((n % 26) + 26) % 26 : 13;
    if (c >= 65 && c <= 90) return String.fromCharCode(65 + ((c - 65 + shift) % 26));
    if (c >= 97 && c <= 122) return String.fromCharCode(97 + ((c - 97 + shift) % 26));
    if (kind === 'rot18' && c >= 48 && c <= 57) return String.fromCharCode(48 + ((c - 48 + 5) % 10));
    return ch;
  });
}

// ---- What a file is, from its first bytes

const MAGIC: [number[], string, string][] = [
  [[0x89, 0x50, 0x4e, 0x47], 'PNG image', 'image/png'],
  [[0xff, 0xd8, 0xff], 'JPEG image', 'image/jpeg'],
  [[0x47, 0x49, 0x46, 0x38], 'GIF image', 'image/gif'],
  [[0x25, 0x50, 0x44, 0x46], 'PDF document', 'application/pdf'],
  [[0x50, 0x4b, 0x03, 0x04], 'ZIP archive (or Office file)', 'application/zip'],
  [[0x1f, 0x8b], 'Gzip file', 'application/gzip'],
  [[0x49, 0x44, 0x33], 'MP3 audio', 'audio/mpeg'],
  [[0x4f, 0x67, 0x67, 0x53], 'Ogg media', 'audio/ogg'],
  [[0x00, 0x61, 0x73, 0x6d], 'WebAssembly module', 'application/wasm'],
  [[0x7f, 0x45, 0x4c, 0x46], 'ELF program', 'application/octet-stream'],
];
export function sniff(b: Uint8Array): { name: string; mime: string; ext: string } {
  const is = (sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
  if (is([0x52, 0x49, 0x46, 0x46]) && is([0x57, 0x45, 0x42, 0x50], 8)) return { name: 'WebP image', mime: 'image/webp', ext: 'webp' };
  if (is([0x66, 0x74, 0x79, 0x70], 4)) return { name: 'MP4 / MOV / HEIC file', mime: 'video/mp4', ext: 'mp4' };
  for (const [sig, name, mime] of MAGIC) if (is(sig)) return { name, mime, ext: mime.split('/')[1].replace('jpeg', 'jpg').replace('mpeg', 'mp3').replace('octet-stream', 'bin') };
  if (/^\s*<svg[\s>]/i.test(new TextDecoder().decode(b.subarray(0, 200)))) return { name: 'SVG image', mime: 'image/svg+xml', ext: 'svg' };
  return { name: 'Binary data', mime: 'application/octet-stream', ext: 'bin' };
}

/** A short hex view of bytes for showing binary results. */
export function hexDump(b: Uint8Array, max = 512): string {
  const rows: string[] = [];
  for (let i = 0; i < Math.min(b.length, max); i += 16) {
    const row = [...b.subarray(i, Math.min(i + 16, b.length))];
    rows.push(`${i.toString(16).padStart(8, '0')}  ${row.map((x) => x.toString(16).padStart(2, '0')).join(' ').padEnd(48)}  ${row.map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')}`);
  }
  if (b.length > max) rows.push(`… ${(b.length - max).toLocaleString()} more bytes`);
  return rows.join('\n');
}
