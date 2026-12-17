// A JSON reader that keeps numbers exactly as written, notices repeated keys,
// explains mistakes in plain words, and can mend the common ones
// (comments, trailing commas, single quotes, bare keys, Python literals…).

export type JNode =
  | { t: 'obj'; e: { k: string; v: JNode; at: number }[]; at: number; end: number }
  | { t: 'arr'; e: JNode[]; at: number; end: number }
  | { t: 'str'; v: string; at: number; end: number }
  | { t: 'num'; raw: string; at: number; end: number }
  | { t: 'lit'; v: true | false | null; at: number; end: number };

export interface JIssue {
  at: number;
  line: number;
  col: number;
  text: string;
  severity: 'error' | 'warning';
  /** Mendable: Repair fixes it. */
  fix?: boolean;
}
export interface JParse {
  node: JNode | null;
  issues: JIssue[];
  /** Several values, one per line (JSON Lines). */
  lines: boolean;
  /** No errors at all: strict, standard JSON. */
  valid: boolean;
}

class Fatal extends Error {
  at: number;
  constructor(at: number, msg: string) {
    super(msg);
    this.at = at;
  }
}

const IDENT = /[A-Za-z_$À-￿][\w$À-￿]*/y;
const NUM = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const LOOSE_NUM = /[+-]?(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y;
const MAX_DEPTH = 3000;

export function lineCol(text: string, at: number): { line: number; col: number } {
  let line = 1;
  let last = -1;
  for (let i = 0; i < at && i < text.length; i++) if (text.charCodeAt(i) === 10) [line, last] = [line + 1, i];
  return { line, col: at - last };
}

const show = (c: string | undefined) => (c === undefined ? 'the end' : c === '\n' ? 'a line break' : c === '\t' ? 'a tab' : /\s/.test(c) ? 'an odd space character' : `“${c}”`);

export function parseJson(text: string): JParse {
  const s = text;
  let i = 0;
  const raw: Omit<JIssue, 'line' | 'col'>[] = [];
  const err = (at: number, t: string, fix = true) => raw.push({ at, text: t, severity: 'error', fix });
  const warn = (at: number, t: string) => raw.push({ at, text: t, severity: 'warning' });
  let depth = 0;

  const ws = () => {
    for (;;) {
      const c = s[i];
      if (c === ' ' || c === '\n' || c === '\r' || c === '\t') i++;
      else if (c === '/' && s[i + 1] === '/') {
        err(i, 'Comments are not allowed in JSON');
        while (i < s.length && s[i] !== '\n') i++;
      } else if (c === '/' && s[i + 1] === '*') {
        err(i, 'Comments are not allowed in JSON');
        const e = s.indexOf('*/', i + 2);
        if (e < 0) throw new Fatal(i, 'This comment is never closed');
        i = e + 2;
      } else if (c === '#' && (i === 0 || s[i - 1] === '\n' || /\s/.test(s[i - 1]))) {
        err(i, 'Comments are not allowed in JSON');
        while (i < s.length && s[i] !== '\n') i++;
      } else if (c === ' ' || c === '﻿' || c === ' ' || c === ' ' || c === '​') {
        if (!(c === '﻿' && i === 0)) err(i, 'An invisible space character that JSON does not allow');
        i++;
      } else return;
    }
  };

  const str = (q: string): string => {
    const start = i;
    const close = q === '“' || q === '”' ? /[”“]/ : null;
    i++;
    let out = '';
    for (;;) {
      if (i >= s.length) throw new Fatal(start, 'This text value is never closed: a quote is missing');
      const c = s[i];
      if (close ? close.test(c) : c === q) {
        i++;
        return out;
      }
      if (c === '\\') {
        const n = s[i + 1];
        const map: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (n in map) [out, i] = [out + map[n], i + 2];
        else if (n === 'u') {
          const h = s.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(h)) throw new Fatal(i, 'A \\u code needs four hex digits, like \\u00e9');
          [out, i] = [out + String.fromCharCode(parseInt(h, 16)), i + 6];
        } else if (n === "'" && q === "'") [out, i] = [out + "'", i + 2];
        else {
          err(i, `“\\${n ?? ''}” is not a valid escape; a backslash must be written as \\\\`);
          [out, i] = [out + (n ?? ''), i + 2];
        }
        continue;
      }
      if (c === '\n' || c === '\r' || c.charCodeAt(0) < 0x20) {
        if (c === '\n' && q === '"' && !s.slice(i + 1).includes('"')) throw new Fatal(start, 'This text value is never closed: a quote is missing');
        err(i, c === '\n' || c === '\r' ? 'A line break inside a text value must be written as \\n' : 'A control character inside a text value must be escaped');
      }
      out += c;
      i++;
    }
  };

  const key = (): string => {
    const c = s[i];
    if (c === '"') return str('"');
    if (c === "'") {
      err(i, 'Keys need double quotes, not single quotes');
      return str("'");
    }
    if (c === '“' || c === '”') {
      err(i, 'Curly quotes: JSON needs straight double quotes (")');
      return str(c);
    }
    IDENT.lastIndex = i;
    const m = IDENT.exec(s);
    if (m) {
      err(i, `The key ${m[0]} needs double quotes: "${m[0]}"`);
      i += m[0].length;
      return m[0];
    }
    if (c === ',') throw new Fatal(i, 'Two commas in a row: an item is missing');
    throw new Fatal(i, `Expected a key in double quotes, found ${show(c)}`);
  };

  const startsValue = (c: string | undefined) => c !== undefined && /["'“{[\-+.\dA-Za-z]/.test(c);

  const value = (): JNode => {
    ws();
    const at = i;
    const c = s[i];
    if (c === '{') {
      if (++depth > MAX_DEPTH) throw new Fatal(i, 'Nested too deeply to read safely');
      i++;
      const e: { k: string; v: JNode; at: number }[] = [];
      const seen = new Set<string>();
      ws();
      if (s[i] === '}') {
        i++;
        depth--;
        return { t: 'obj', e, at, end: i };
      }
      for (;;) {
        ws();
        if (s[i] === '}') {
          // A comma right before the closing brace.
          err(i, 'A comma after the last item (trailing comma)');
          i++;
          break;
        }
        const kat = i;
        const k = key();
        ws();
        if (s[i] !== ':') {
          if (s[i] === '=') err(i, 'Use a colon (:) between a key and its value, not =');
          else throw new Fatal(i, `Expected “:” after the key "${k}", found ${show(s[i])}`);
        }
        i++;
        const v = value();
        if (seen.has(k)) warn(kat, `The key "${k}" appears twice here; most programs keep only the last one`);
        seen.add(k);
        e.push({ k, v, at: kat });
        ws();
        if (s[i] === ',') {
          i++;
          continue;
        }
        if (s[i] === '}') {
          i++;
          break;
        }
        if (s[i] === '"' || s[i] === "'" || (s[i] && /[A-Za-z_$]/.test(s[i]))) {
          err(i, 'A comma is missing between two items');
          continue;
        }
        throw new Fatal(i, s[i] === undefined ? 'The text ends before this object is closed: a } is missing' : s[i] === ']' ? 'This object is closed with ] instead of }' : `Expected a comma or }, found ${show(s[i])}`);
      }
      depth--;
      return { t: 'obj', e, at, end: i };
    }
    if (c === '[') {
      if (++depth > MAX_DEPTH) throw new Fatal(i, 'Nested too deeply to read safely');
      i++;
      const e: JNode[] = [];
      ws();
      if (s[i] === ']') {
        i++;
        depth--;
        return { t: 'arr', e, at, end: i };
      }
      for (;;) {
        ws();
        if (s[i] === ']') {
          err(i, 'A comma after the last item (trailing comma)');
          i++;
          break;
        }
        if (s[i] === ',') {
          throw new Fatal(i, 'Two commas in a row: a value is missing');
        }
        e.push(value());
        ws();
        if (s[i] === ',') {
          i++;
          continue;
        }
        if (s[i] === ']') {
          i++;
          break;
        }
        if (startsValue(s[i])) {
          err(i, 'A comma is missing between two items');
          continue;
        }
        throw new Fatal(i, s[i] === undefined ? 'The text ends before this list is closed: a ] is missing' : s[i] === '}' ? 'This list is closed with } instead of ]' : `Expected a comma or ], found ${show(s[i])}`);
      }
      depth--;
      return { t: 'arr', e, at, end: i };
    }
    if (c === '"') return { t: 'str', v: str('"'), at, end: i };
    if (c === "'") {
      err(i, 'Text needs double quotes, not single quotes');
      return { t: 'str', v: str("'"), at, end: i };
    }
    if (c === '“' || c === '”') {
      err(i, 'Curly quotes: JSON needs straight double quotes (")');
      return { t: 'str', v: str(c), at, end: i };
    }
    NUM.lastIndex = i;
    let m = NUM.exec(s);
    LOOSE_NUM.lastIndex = i;
    const lm = LOOSE_NUM.exec(s);
    if (lm && (!m || lm[0].length > m[0].length)) {
      const t = lm[0];
      i += t.length;
      if (/^[+-]?0\d/.test(t) && !/[.eE]/.test(t)) {
        err(at, `Numbers cannot start with 0 (${t}); Repair keeps it as the text "${t}"`);
        return { t: 'str', v: t, at, end: i };
      }
      err(at, `${t} is not a JSON number`);
      const n = /^[+-]?0[xX]/.test(t) ? String((t.startsWith('-') ? -1 : 1) * parseInt(t.replace(/^[+-]/, ''), 16)) : String(Number(t));
      return { t: 'num', raw: n, at, end: i };
    }
    if (m) {
      i += m[0].length;
      const raw = m[0];
      if (!/[.eE]/.test(raw) && !Number.isSafeInteger(Number(raw))) warn(at, `${raw} is too big for many programs to read exactly (JavaScript would read ${Number(raw).toLocaleString('en', { useGrouping: false })})`);
      return { t: 'num', raw, at, end: i };
    }
    IDENT.lastIndex = i;
    m = IDENT.exec(s);
    if (m) {
      const w = m[0];
      i += w.length;
      if (w === 'true' || w === 'false' || w === 'null') return { t: 'lit', v: w === 'true' ? true : w === 'false' ? false : null, at, end: i };
      const py: Record<string, true | false | null> = { True: true, False: false, None: null, TRUE: true, FALSE: false, NULL: null, Null: null, undefined: null, NaN: null, Infinity: null };
      if (w in py) {
        err(at, w === 'undefined' || w === 'NaN' || w === 'Infinity' ? `${w} is not allowed in JSON; Repair writes null` : `${w} should be written ${String(py[w])}`);
        return { t: 'lit', v: py[w], at, end: i };
      }
      throw new Fatal(at, `${w} is not a JSON value; text needs double quotes: "${w}"`);
    }
    if (c === undefined) throw new Fatal(at, 'A value is missing here');
    if (c === ',' || c === '}' || c === ']') throw new Fatal(at, `A value is missing before ${show(c)}`);
    throw new Fatal(at, `Unexpected ${show(c)}`);
  };

  let node: JNode | null = null;
  let lines = false;
  try {
    ws();
    if (i < s.length) {
      node = value();
      ws();
      if (i < s.length) {
        // More values after the first: JSON Lines, if each starts on its own line.
        const first = node;
        const items: JNode[] = [first];
        let ok = s.slice(first.end, i).includes('\n');
        while (ok && i < s.length) {
          const before = i;
          items.push(value());
          ws();
          if (i < s.length && !s.slice(before, i).includes('\n') && !s.slice(items[items.length - 1].end, i).includes('\n')) ok = false;
        }
        if (ok && items.length > 1) {
          lines = true;
          node = { t: 'arr', e: items, at: 0, end: s.length };
        } else throw new Fatal(i, `There is more after the end of the JSON value (${show(s[i])})`);
      }
    }
  } catch (e) {
    if (!(e instanceof Fatal)) throw e;
    node = null;
    raw.push({ at: e.at, text: e.message, severity: 'error', fix: false });
  }
  raw.sort((a, b) => a.at - b.at);
  // Line and column numbers in one pass.
  const issues: JIssue[] = [];
  let line = 1;
  let last = -1;
  let p = 0;
  for (const r of raw) {
    for (; p < r.at && p < s.length; p++) if (s.charCodeAt(p) === 10) [line, last] = [line + 1, p];
    issues.push({ ...r, line, col: r.at - last });
  }
  return { node, issues, lines, valid: !!node && !issues.some((x) => x.severity === 'error') };
}

/* ---------- writing ---------- */

export interface PrintOpts {
  indent: number | '\t';
  sortKeys?: boolean;
  /** Write accents and symbols as \u escapes. */
  ascii?: boolean;
  /** Put short lists and objects of plain values on one line, up to this width. */
  inline?: number;
}

const q = (v: string, ascii?: boolean) => {
  const j = JSON.stringify(v);
  return ascii ? j.replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`) : j;
};

export function printJson(n: JNode, o: PrintOpts): string {
  const unit = o.indent === '\t' ? '\t' : ' '.repeat(o.indent);
  const nl = o.indent === 0 ? '' : '\n';
  const sep = o.indent === 0 ? ':' : ': ';
  const flat = (x: JNode): string | null => {
    if (x.t === 'obj') return x.e.length ? `{ ${entries(x).map((e) => `${q(e.k, o.ascii)}: ${flat(e.v)}`).join(', ')} }` : '{}';
    if (x.t === 'arr') return x.e.length ? `[${x.e.map((v) => flat(v)).join(', ')}]` : '[]';
    return leaf(x);
  };
  const leaf = (x: JNode) => (x.t === 'str' ? q(x.v, o.ascii) : x.t === 'num' ? x.raw : String((x as { v: unknown }).v));
  const entries = (x: Extract<JNode, { t: 'obj' }>) => (o.sortKeys ? [...x.e].sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0)) : x.e);
  const plain = (x: JNode) => x.t !== 'obj' && x.t !== 'arr';
  const out: string[] = [];
  const walk = (x: JNode, pad: string) => {
    if (x.t === 'obj' || x.t === 'arr') {
      if (!x.e.length) return void out.push(x.t === 'obj' ? '{}' : '[]');
      if (o.inline && nl && (x.e as (JNode | { v: JNode })[]).every((c) => plain('v' in c && !('t' in c) ? c.v : (c as JNode)))) {
        const f = flat(x)!;
        if (f.length + pad.length <= o.inline) return void out.push(f);
      }
      const inner = pad + unit;
      out.push(x.t === 'obj' ? '{' : '[', nl);
      if (x.t === 'obj') {
        entries(x).forEach((e, k) => {
          out.push(inner, q(e.k, o.ascii), sep);
          walk(e.v, inner);
          out.push(k < x.e.length - 1 ? ',' : '', nl);
        });
      } else {
        x.e.forEach((v, k) => {
          out.push(inner);
          walk(v, inner);
          out.push(k < x.e.length - 1 ? ',' : '', nl);
        });
      }
      out.push(pad, x.t === 'obj' ? '}' : ']');
      return;
    }
    out.push(leaf(x));
  };
  walk(n, '');
  return out.join('');
}

/** A number JavaScript cannot hold exactly, kept as written. */
export class BigNum {
  raw: string;
  constructor(raw: string) {
    this.raw = raw;
  }
}
const exactly = (raw: string) => {
  if (!/[.eE]/.test(raw)) return Number.isSafeInteger(Number(raw));
  return raw.replace(/^-|[.]|[eE].*$/g, '').replace(/^0+/, '').replace(/0+$/, '').length <= 15;
};

/**
 * The plain JavaScript value (repeated keys keep the last). With exact, numbers that
 * JavaScript would round come back as BigNum instead.
 */
export function toValue(n: JNode, exact = false): unknown {
  if (n.t === 'obj') {
    const o: Record<string, unknown> = {};
    for (const e of n.e) o[e.k] = toValue(e.v, exact);
    return o;
  }
  if (n.t === 'arr') return n.e.map((x) => toValue(x, exact));
  if (n.t === 'num') return exact && !exactly(n.raw) ? new BigNum(n.raw) : Number(n.raw);
  return n.v;
}

/** A JS value as a node, so it can be printed the same way. */
export function fromValue(v: unknown): JNode {
  const z = { at: 0, end: 0 };
  if (v instanceof BigNum) return { t: 'num', raw: v.raw, ...z };
  if (Array.isArray(v)) return { t: 'arr', e: v.map(fromValue), ...z };
  if (v && typeof v === 'object') return { t: 'obj', e: Object.entries(v).map(([k, x]) => ({ k, v: fromValue(x), at: 0 })), ...z };
  if (typeof v === 'string') return { t: 'str', v, ...z };
  if (typeof v === 'number') return { t: 'num', raw: Number.isFinite(v) ? String(v) : 'null', ...z };
  if (typeof v === 'boolean') return { t: 'lit', v, ...z };
  return { t: 'lit', v: null, ...z };
}

/* ---------- paths ---------- */

export type Seg = string | number;
/** items[3].name, or ["odd key"] where needed. */
export function pathText(p: Seg[], root = '$'): string {
  return p.reduce<string>((a, s) => a + (typeof s === 'number' ? `[${s}]` : /^[A-Za-z_$][\w$]*$/.test(s) ? `.${s}` : `[${JSON.stringify(s)}]`), root);
}
/** /items/3/name (JSON Pointer, RFC 6901). */
export const pointer = (p: Seg[]) => p.map((s) => `/${String(s).replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');

export function nodeAt(n: JNode, p: Seg[]): JNode | null {
  let x: JNode | undefined = n;
  for (const s of p) {
    if (!x) return null;
    if (x.t === 'obj') x = [...x.e].reverse().find((e) => e.k === s)?.v;
    else if (x.t === 'arr' && typeof s === 'number') x = x.e[s];
    else return null;
  }
  return x ?? null;
}

export function stats(n: JNode): { values: number; depth: number; keys: number } {
  let values = 0;
  let depth = 0;
  let keys = 0;
  const walk = (x: JNode, d: number) => {
    values++;
    depth = Math.max(depth, d);
    if (x.t === 'obj') {
      keys += x.e.length;
      for (const e of x.e) walk(e.v, d + 1);
    } else if (x.t === 'arr') for (const v of x.e) walk(v, d + 1);
  };
  walk(n, 0);
  return { values, depth, keys };
}

export const kindName = (n: JNode) => (n.t === 'obj' ? 'object' : n.t === 'arr' ? 'list' : n.t === 'str' ? 'text' : n.t === 'num' ? 'number' : n.v === null ? 'null' : 'true/false');
