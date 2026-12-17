// JSON reshaping for developer tools: sorting keys, flattening, escaping, and TypeScript or Zod from a sample.

import { BigNum, type JNode } from '../data/jsonparse.ts';

const z = { at: 0, end: 0 };

// ---- Sorting keys

export interface SortOpts {
  desc: boolean;
  natural: boolean;
  caseless: boolean;
  /** Sort lists of plain values (strings, numbers) too. */
  arrays: boolean;
  /** Only the outermost object. */
  topOnly: boolean;
}

export function sortNode(n: JNode, o: SortOpts, depth = 0): JNode {
  const coll = new Intl.Collator(undefined, { numeric: o.natural, sensitivity: o.caseless ? 'base' : 'variant', caseFirst: 'upper' });
  const cmp = (a: string, b: string) => {
    const r = o.caseless || o.natural ? coll.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0) : a < b ? -1 : a > b ? 1 : 0;
    return o.desc ? -r : r;
  };
  const deeper = !o.topOnly || depth === 0;
  if (n.t === 'obj') {
    const e = deeper ? [...n.e].sort((a, b) => cmp(a.k, b.k)) : n.e;
    return { ...n, e: e.map((x) => ({ ...x, v: o.topOnly ? x.v : sortNode(x.v, o, depth + 1) })) };
  }
  if (n.t === 'arr') {
    let e = n.e.map((x) => (o.topOnly ? x : sortNode(x, o, depth + 1)));
    if (o.arrays && deeper && e.every((x) => x.t === 'str' || x.t === 'num')) {
      e = [...e].sort((a, b) => {
        if (a.t === 'num' && b.t === 'num') return (Number(a.raw) - Number(b.raw)) * (o.desc ? -1 : 1);
        if (a.t !== b.t) return (a.t === 'num' ? -1 : 1) * (o.desc ? -1 : 1);
        return cmp((a as { v: string }).v, (b as { v: string }).v);
      });
    }
    return { ...n, e };
  }
  return n;
}

// ---- Flatten and unflatten

export interface FlatOpts {
  sep: string;
  /** a.0.b or a[0].b */
  brackets: boolean;
  /** Keep lists whole instead of flattening into them. */
  keepArrays: boolean;
}

export function flattenNode(n: JNode, o: FlatOpts): JNode {
  const out: { k: string; v: JNode; at: number }[] = [];
  const walk = (x: JNode, key: string) => {
    if (x.t === 'obj' && x.e.length) for (const e of x.e) walk(e.v, key ? `${key}${o.sep}${e.k}` : e.k);
    else if (x.t === 'arr' && x.e.length && !o.keepArrays) x.e.forEach((y, i) => walk(y, o.brackets ? `${key}[${i}]` : key ? `${key}${o.sep}${i}` : String(i)));
    else out.push({ k: key, v: x, at: 0 });
  };
  if (n.t !== 'obj' && n.t !== 'arr') return n;
  walk(n, '');
  return { t: 'obj', e: out, ...z };
}

export function unflattenValue(flat: unknown, o: { sep: string; lists: boolean }): unknown {
  if (!flat || typeof flat !== 'object' || Array.isArray(flat)) throw new Error('Unflatten needs one object of "a.b": value pairs.');
  const root: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(flat as Record<string, unknown>)) {
    // a[0].b reads the same as a.0.b
    const norm = key.replace(/\[(\d+)\]/g, `${o.sep}$1`);
    const path = (norm.startsWith(o.sep) && !key.startsWith(o.sep) ? norm.slice(o.sep.length) : norm).split(o.sep);
    let cur: Record<string, unknown> = root;
    path.forEach((p, i) => {
      if (i === path.length - 1) {
        if (p in cur && typeof cur[p] === 'object' && cur[p] !== null) throw new Error(`“${key}” clashes with keys inside it, like “${key}${o.sep}…”.`);
        cur[p] = value;
        return;
      }
      if (!(p in cur)) cur[p] = Object.create(null);
      else if (typeof cur[p] !== 'object' || cur[p] === null || cur[p] instanceof BigNum) throw new Error(`“${path.slice(0, i + 1).join(o.sep)}” is a value and also has keys inside it.`);
      cur = cur[p] as Record<string, unknown>;
    });
  }
  // Objects whose keys are all 0, 1, 2… become lists.
  const fix = (v: unknown): unknown => {
    if (!v || typeof v !== 'object' || v instanceof BigNum) return v;
    const obj = v as Record<string, unknown>;
    const keys = Object.keys(obj);
    for (const k of keys) obj[k] = fix(obj[k]);
    if (o.lists && keys.length && keys.every((k) => /^(0|[1-9]\d{0,4})$/.test(k))) {
      const arr: unknown[] = [];
      for (const k of keys) arr[Number(k)] = obj[k];
      return Array.from(arr, (x) => (x === undefined ? null : x));
    }
    return { ...obj };
  };
  return fix(root);
}

// ---- Escaping text as a JSON string

export function jsonEscape(text: string, o: { quotes: boolean; ascii: boolean }): string {
  let s = JSON.stringify(text);
  if (o.ascii) s = s.replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return o.quotes ? s : s.slice(1, -1);
}

/** Reads a JSON string (with or without its quotes), level after level when asked. */
export function jsonUnescape(text: string, deep: boolean): { text: string; levels: number } {
  let t = text.trim();
  let levels = 0;
  const once = (s: string): string => {
    const quoted = s.length > 1 && s.startsWith('"') && s.endsWith('"');
    const body = quoted ? s : `"${s.replace(/(^|[^\\])"/g, '$1\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '\\r')}"`;
    try {
      return JSON.parse(body) as string;
    } catch (e) {
      const m = /position (\d+)/.exec((e as Error).message);
      throw new Error(m ? `This isn't a JSON string: problem near character ${Math.max(1, Number(m[1]) - (quoted ? 0 : 1))}.` : 'This isn’t a JSON string.');
    }
  };
  t = once(t);
  levels = 1;
  while (deep && levels < 10) {
    const s = t.trim();
    let parsed: unknown;
    let ok = true;
    try {
      parsed = JSON.parse(s);
    } catch {
      ok = false;
    }
    // Real JSON (or plain text) is where unescaping stops; a string inside means another level.
    if (ok && typeof parsed !== 'string') break;
    if (!ok && !/\\"/.test(s)) break;
    try {
      const next = ok ? (parsed as string) : once(s);
      if (next === t) break;
      t = next;
      levels += 1;
    } catch {
      break;
    }
  }
  return { text: t, levels };
}

// ---- TypeScript and Zod from a sample

interface Shape {
  prims: Set<string>;
  obj?: { keys: Map<string, { shape: Shape; seen: number }>; count: number };
  arr?: Shape;
  /** The list was always empty, so its items are unknown. */
  emptyArr?: boolean;
}
const blank = (): Shape => ({ prims: new Set() });

function infer(v: unknown): Shape {
  const s = blank();
  add(s, v);
  return s;
}
function add(s: Shape, v: unknown) {
  if (v === null) s.prims.add('null');
  else if (v instanceof BigNum || typeof v === 'number') s.prims.add('number');
  else if (typeof v === 'string') s.prims.add('string');
  else if (typeof v === 'boolean') s.prims.add('boolean');
  else if (Array.isArray(v)) {
    if (!v.length) {
      if (!s.arr) s.emptyArr = true;
      return;
    }
    s.arr ??= blank();
    s.emptyArr = false;
    for (const x of v) add(s.arr, x);
  } else if (typeof v === 'object') {
    s.obj ??= { keys: new Map(), count: 0 };
    s.obj.count += 1;
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      const e = s.obj.keys.get(k) ?? { shape: blank(), seen: 0 };
      add(e.shape, x);
      e.seen += 1;
      s.obj.keys.set(k, e);
    }
  }
}

export interface TsOpts {
  root: string;
  kind: 'interface' | 'type';
  exported: boolean;
  optional: boolean;
  readonly: boolean;
  lang: 'ts' | 'zod';
}

const pascal = (k: string) => {
  const p = k
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ''))
    .replace(/^[a-z]/, (c) => c.toUpperCase());
  return /^\d/.test(p) ? `T${p}` : p || 'Item';
};
const singular = (k: string) => (/ies$/i.test(k) ? k.slice(0, -3) + 'y' : /(ss|us)$/i.test(k) ? k : /s$/i.test(k) && k.length > 3 ? k.slice(0, -1) : `${k}Item`);
const keyText = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));

export function toTypes(data: unknown, o: TsOpts): string {
  const shape = infer(data);
  const named: { name: string; obj: NonNullable<Shape['obj']>; sig: string }[] = [];
  const bySig = new Map<string, string>();
  const used = new Set<string>();

  const sigOf = (s: Shape): string => {
    const parts = [...s.prims].sort();
    if (s.obj) parts.push(`{${[...s.obj.keys].map(([k, e]) => `${k}${o.optional && e.seen < s.obj!.count ? '?' : ''}:${sigOf(e.shape)}`).join(',')}}`);
    if (s.arr) parts.push(`[${sigOf(s.arr)}]`);
    if (s.emptyArr) parts.push('[]');
    return parts.join('|');
  };
  // Give each object shape a name; the same shape twice shares one.
  const nameFor = (obj: NonNullable<Shape['obj']>, hint: string): string => {
    const sig = sigOf({ prims: new Set(), obj });
    const had = bySig.get(sig);
    if (had) return had;
    let name = pascal(hint);
    for (let i = 2; used.has(name); i++) name = `${pascal(hint)}${i}`;
    used.add(name);
    bySig.set(sig, name);
    const entry = { name, obj, sig };
    named.push(entry);
    for (const [k, e] of obj.keys) walk(e.shape, k);
    return name;
  };
  const refs = new Map<Shape, string>();
  const walk = (s: Shape, hint: string) => {
    if (s.obj) refs.set(s, nameFor(s.obj, hint));
    if (s.arr) walk(s.arr, singular(hint));
  };
  const rootName = pascal(o.root || 'Root');
  if (shape.obj && !shape.arr && !shape.prims.size) {
    used.add(rootName);
    bySig.set(sigOf({ prims: new Set(), obj: shape.obj }), rootName);
    named.push({ name: rootName, obj: shape.obj, sig: '' });
    refs.set(shape, rootName);
    for (const [k, e] of shape.obj.keys) walk(e.shape, k);
  } else walk(shape, rootName);

  const ex = o.exported ? 'export ' : '';
  if (o.lang === 'zod') {
    const zt = (s: Shape): string => {
      const opts: string[] = [];
      for (const p of ['string', 'number', 'boolean']) if (s.prims.has(p)) opts.push(`z.${p}()`);
      if (s.obj) opts.push(`${refs.get(s)}Schema`);
      if (s.arr) opts.push(`z.array(${zt(s.arr)})`);
      if (s.emptyArr && !s.arr) opts.push('z.array(z.unknown())');
      if (!opts.length) return s.prims.has('null') ? 'z.null()' : 'z.unknown()';
      const base = opts.length === 1 ? opts[0] : `z.union([${opts.join(', ')}])`;
      return s.prims.has('null') ? `${base}.nullable()` : base;
    };
    const lines = ["import { z } from 'zod';", ''];
    // Children first, so each schema is defined before it is used.
    for (const n of [...named].reverse()) {
      lines.push(`${ex}const ${n.name}Schema = z.object({`);
      for (const [k, e] of n.obj.keys) lines.push(`  ${keyText(k)}: ${zt(e.shape)}${o.optional && e.seen < n.obj.count ? '.optional()' : ''},`);
      lines.push('});');
      lines.push(`${ex}type ${n.name} = z.infer<typeof ${n.name}Schema>;`, '');
    }
    if (!(shape.obj && !shape.arr && !shape.prims.size)) lines.push(`${ex}const ${rootName}Schema = ${zt(shape)};`, `${ex}type ${rootName} = z.infer<typeof ${rootName}Schema>;`, '');
    return lines.join('\n').trimEnd() + '\n';
  }

  const ts = (s: Shape): string => {
    const opts: string[] = [];
    for (const p of ['string', 'number', 'boolean']) if (s.prims.has(p)) opts.push(p);
    if (s.obj) opts.push(refs.get(s)!);
    if (s.arr) {
      const inner = ts(s.arr);
      opts.push(/[|&]/.test(inner) ? `(${inner})[]` : `${inner}[]`);
    }
    if (s.emptyArr && !s.arr) opts.push('unknown[]');
    if (s.prims.has('null')) opts.push('null');
    return opts.length ? opts.join(' | ') : 'unknown';
  };
  const ro = o.readonly ? 'readonly ' : '';
  const out: string[] = [];
  if (!(shape.obj && !shape.arr && !shape.prims.size)) out.push(`${ex}type ${rootName} = ${ts(shape)};`, '');
  for (const n of named) {
    const body = [...n.obj.keys].map(([k, e]) => `  ${ro}${keyText(k)}${o.optional && e.seen < n.obj.count ? '?' : ''}: ${ts(e.shape)};`);
    if (o.kind === 'interface') out.push(`${ex}interface ${n.name} {`, ...body, '}', '');
    else out.push(`${ex}type ${n.name} = {`, ...body, '};', '');
  }
  return out.join('\n').trimEnd() + '\n';
}
