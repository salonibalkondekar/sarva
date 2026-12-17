import { BigNum, pointer, type Seg } from './jsonparse.ts';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof BigNum);

/* ---------- JSON Schema from examples ---------- */

export interface SchemaOpts {
  draft: '2020-12' | '07';
  required: 'all' | 'none';
  formats: boolean;
  strict: boolean;
  enums: boolean;
  title: string;
}

const FORMATS: [string, RegExp][] = [
  ['date-time', /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/],
  ['date', /^\d{4}-\d{2}-\d{2}$/],
  ['time', /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/],
  ['email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ['uri', /^[a-z][a-z0-9+.-]*:\/\/\S+$/i],
  ['uuid', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ['ipv4', /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/],
];
const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v);

/** A schema that fits every one of the sample values. */
function infer(samples: unknown[], o: SchemaOpts): Record<string, unknown> {
  const types = new Set(samples.map(typeOf));
  if (types.has('integer') && types.has('number')) types.delete('integer');
  const s: Record<string, unknown> = {};
  const t = [...types];
  if (t.length) s.type = t.length === 1 ? t[0] : t.sort((a, b) => (a === 'null' ? 1 : b === 'null' ? -1 : 0));
  const objs = samples.filter(isObj);
  if (objs.length) {
    const keys: string[] = [];
    const seen = new Map<string, number>();
    for (const x of objs) for (const k of Object.keys(x)) seen.set(k, (seen.get(k) ?? (keys.push(k), 0)) + 1);
    s.properties = Object.fromEntries(keys.map((k) => [k, infer(objs.filter((x) => k in x).map((x) => x[k]), o)]));
    const req = o.required === 'all' ? keys.filter((k) => seen.get(k) === objs.length) : [];
    if (req.length) s.required = req;
    if (o.strict) s.additionalProperties = false;
  }
  const arrs = samples.filter(Array.isArray) as unknown[][];
  if (arrs.length) {
    const all = arrs.flat();
    if (all.length) s.items = infer(all, o);
  }
  const strs = samples.filter((v): v is string => typeof v === 'string');
  if (strs.length && t.length <= 2) {
    if (o.formats) {
      const f = FORMATS.find(([, re]) => strs.every((x) => re.test(x)));
      if (f) s.format = f[0];
    }
    const distinct = [...new Set(strs)];
    if (o.enums && !s.format && strs.length >= 4 && distinct.length <= Math.min(8, Math.ceil(strs.length / 2))) s.enum = distinct.sort();
  }
  return s;
}

export function makeSchema(data: unknown, o: SchemaOpts): Record<string, unknown> {
  const head: Record<string, unknown> = { $schema: o.draft === '07' ? 'http://json-schema.org/draft-07/schema#' : 'https://json-schema.org/draft/2020-12/schema' };
  if (o.title) head.title = o.title;
  return { ...head, ...infer([data], o) };
}

/* ---------- comparing two documents ---------- */

export type ArrayMode = 'index' | 'key' | 'set';
export interface Change {
  kind: 'add' | 'del' | 'change';
  path: Seg[];
  a?: unknown;
  b?: unknown;
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a instanceof BigNum || b instanceof BigNum) return a instanceof BigNum && b instanceof BigNum && a.raw === b.raw;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => same(x, (b as unknown[])[i]));
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => k in (b as object) && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/** The field that identifies list items (id, key, name…), if every item has a distinct one. */
export function guessKey(a: unknown[], b: unknown[]): string | null {
  const items = [...a, ...b];
  if (!items.length || !items.every(isObj)) return null;
  for (const k of ['id', '_id', 'uuid', 'key', 'code', 'sku', 'slug', 'name', 'email']) {
    const ok = (xs: unknown[]) => {
      const vals = xs.map((x) => (x as Record<string, unknown>)[k]);
      return vals.every((v) => typeof v === 'string' || typeof v === 'number') && new Set(vals).size === vals.length;
    };
    if (ok(a) && ok(b)) return k;
  }
  return null;
}

export function diffJson(a: unknown, b: unknown, mode: ArrayMode, key = ''): Change[] {
  const out: Change[] = [];
  const walk = (x: unknown, y: unknown, p: Seg[]) => {
    if (same(x, y)) return;
    if (isObj(x) && isObj(y)) {
      for (const k of Object.keys(x)) if (!(k in y)) out.push({ kind: 'del', path: [...p, k], a: x[k] });
      for (const k of Object.keys(x)) if (k in y) walk(x[k], y[k], [...p, k]);
      for (const k of Object.keys(y)) if (!(k in x)) out.push({ kind: 'add', path: [...p, k], b: y[k] });
      return;
    }
    if (Array.isArray(x) && Array.isArray(y)) {
      const k = mode === 'key' ? key || guessKey(x, y) : null;
      if (k) {
        // Match items by their id, wherever they sit in the list.
        const at = new Map(y.map((v, i) => [(v as Record<string, unknown>)[k], i]));
        const used = new Set<number>();
        x.forEach((v, i) => {
          const j = at.get((v as Record<string, unknown>)[k]);
          if (j === undefined) out.push({ kind: 'del', path: [...p, i], a: v });
          else (used.add(j), walk(v, y[j], [...p, i]));
        });
        y.forEach((v, j) => !used.has(j) && out.push({ kind: 'add', path: [...p, j], b: v }));
        return;
      }
      if (mode === 'set') {
        // Order does not matter: only items missing on one side count.
        const left = [...y];
        x.forEach((v, i) => {
          const j = left.findIndex((w) => same(v, w));
          if (j >= 0) left.splice(j, 1);
          else out.push({ kind: 'del', path: [...p, i], a: v });
        });
        for (const v of left) out.push({ kind: 'add', path: [...p, y.indexOf(v)], b: v });
        return;
      }
      const n = Math.min(x.length, y.length);
      for (let i = 0; i < n; i++) walk(x[i], y[i], [...p, i]);
      for (let i = n; i < y.length; i++) out.push({ kind: 'add', path: [...p, i], b: y[i] });
      for (let i = n; i < x.length; i++) out.push({ kind: 'del', path: [...p, i], a: x[i] });
      return;
    }
    out.push({ kind: 'change', path: p, a: x, b: y });
  };
  walk(a, b, []);
  return out;
}

/**
 * The changes as a JSON Patch (RFC 6902) that turns A into B. Removals from lists run
 * from the back so the positions stay right; additions to lists go on the end.
 */
export function toPatch(changes: Change[], b: unknown): { op: string; path: string; value?: unknown }[] {
  const repl = changes.filter((c) => c.kind === 'change').map((c) => ({ op: 'replace', path: pointer(c.path), value: c.b }));
  const objDel = changes.filter((c) => c.kind === 'del' && typeof c.path[c.path.length - 1] === 'string').map((c) => ({ op: 'remove', path: pointer(c.path) }));
  const objAdd = changes.filter((c) => c.kind === 'add' && typeof c.path[c.path.length - 1] === 'string').map((c) => ({ op: 'add', path: pointer(c.path), value: c.b }));
  // Deepest first, then from the back, so earlier removals never shift a later path.
  const listDel = changes
    .filter((c) => c.kind === 'del' && typeof c.path[c.path.length - 1] === 'number')
    .sort((x, y) => y.path.length - x.path.length || (y.path[y.path.length - 1] as number) - (x.path[x.path.length - 1] as number))
    .map((c) => ({ op: 'remove', path: pointer(c.path) }));
  const listAdd = changes
    .filter((c) => c.kind === 'add' && typeof c.path[c.path.length - 1] === 'number')
    .sort((x, y) => (x.path[x.path.length - 1] as number) - (y.path[y.path.length - 1] as number))
    .map((c) => ({ op: 'add', path: `${pointer(c.path.slice(0, -1))}/-`, value: c.b }));
  void b;
  return [...repl, ...objDel, ...objAdd, ...listAdd, ...listDel];
}

/* ---------- picking values by path ---------- */

type Step = { k: 'key'; v: string } | { k: 'index'; v: number } | { k: 'all' } | { k: 'deep'; v: string | null };

/** Reads paths like $.items[*].name, items[0], ..price or orders[-1]. */
export function parsePath(src: string): Step[] {
  const s = src.trim().replace(/^\$/, '');
  const out: Step[] = [];
  let i = 0;
  const ident = () => {
    const m = /^[^.[\]\s]+/.exec(s.slice(i));
    if (!m) throw new Error(`Expected a key at “${s.slice(i, i + 8) || 'the end'}”`);
    i += m[0].length;
    return m[0];
  };
  if (s[0] && s[0] !== '.' && s[0] !== '[') out.push({ k: 'key', v: ident() });
  while (i < s.length) {
    if (s.startsWith('..', i)) {
      i += 2;
      if (s[i] === '*') (i++, out.push({ k: 'deep', v: null }));
      else out.push({ k: 'deep', v: ident() });
    } else if (s[i] === '.') {
      i++;
      if (s[i] === '*') (i++, out.push({ k: 'all' }));
      else out.push({ k: 'key', v: ident() });
    } else if (s[i] === '[') {
      const e = s.indexOf(']', i);
      if (e < 0) throw new Error('A ] is missing');
      const inner = s.slice(i + 1, e).trim();
      i = e + 1;
      if (inner === '*') out.push({ k: 'all' });
      else if (/^-?\d+$/.test(inner)) out.push({ k: 'index', v: Number(inner) });
      else if (/^(["']).*\1$/.test(inner)) out.push({ k: 'key', v: inner.slice(1, -1) });
      else throw new Error(`“[${inner}]” is not understood; use [0], [*] or ["key"]`);
    } else throw new Error(`Unexpected “${s[i]}”`);
  }
  return out;
}

export function queryJson(data: unknown, path: string): { path: Seg[]; value: unknown }[] {
  let cur: { path: Seg[]; value: unknown }[] = [{ path: [], value: data }];
  for (const st of parsePath(path)) {
    const next: { path: Seg[]; value: unknown }[] = [];
    for (const { path: p, value: v } of cur) {
      if (st.k === 'key' && isObj(v) && st.v in v) next.push({ path: [...p, st.v], value: v[st.v] });
      else if (st.k === 'index' && Array.isArray(v)) {
        const i = st.v < 0 ? v.length + st.v : st.v;
        if (i >= 0 && i < v.length) next.push({ path: [...p, i], value: v[i] });
      } else if (st.k === 'all') {
        if (Array.isArray(v)) v.forEach((x, i) => next.push({ path: [...p, i], value: x }));
        else if (isObj(v)) for (const [k, x] of Object.entries(v)) next.push({ path: [...p, k], value: x });
      } else if (st.k === 'deep') {
        const walk = (x: unknown, q: Seg[]) => {
          if (isObj(x)) {
            for (const [k, y] of Object.entries(x)) {
              if (st.v === null || k === st.v) next.push({ path: [...q, k], value: y });
              walk(y, [...q, k]);
            }
          } else if (Array.isArray(x)) x.forEach((y, i) => (st.v === null && next.push({ path: [...q, i], value: y }), walk(y, [...q, i])));
        };
        walk(v, p);
      }
      if (next.length > 50000) break;
    }
    cur = next;
  }
  return cur;
}

/* ---------- CSV to JSON ---------- */

export interface CsvJsonOpts {
  shape: 'objects' | 'arrays' | 'columns' | 'lines';
  header: boolean;
  numbers: boolean;
  booleans: boolean;
  empty: 'null' | 'text' | 'omit';
  nest: boolean;
}

export function csvToJson(rows: string[][], o: CsvJsonOpts, num: (s: string) => number | null): unknown[] | Record<string, unknown[]> {
  const conv = (v: string): unknown => {
    if (v === '') return o.empty === 'null' ? null : '';
    if (o.numbers) {
      const n = num(v);
      if (n !== null) return n;
    }
    if (o.booleans && /^(true|false)$/i.test(v.trim())) return v.trim().toLowerCase() === 'true';
    return v;
  };
  const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const headers = o.header ? (rows[0] ?? []).map((h, i) => h.trim() || `Column ${i + 1}`) : Array.from({ length: w }, (_, i) => `Column ${i + 1}`);
  while (headers.length < w) headers.push(`Column ${headers.length + 1}`);
  const body = o.header ? rows.slice(1) : rows;
  if (o.shape === 'arrays') return (o.header ? [headers, ...body.map((r) => headers.map((_, i) => conv(r[i] ?? '')))] : body.map((r) => headers.map((_, i) => conv(r[i] ?? '')))) as unknown[];
  if (o.shape === 'columns') return Object.fromEntries(headers.map((h, i) => [h, body.map((r) => conv(r[i] ?? ''))]));
  return body.map((r) => {
    const rec: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      const raw = r[i] ?? '';
      if (raw === '' && o.empty === 'omit') return;
      const v = conv(raw);
      if (o.nest && h.includes('.')) {
        // "address.city" becomes { address: { city } }.
        const parts = h.split('.');
        let at = rec;
        for (const p of parts.slice(0, -1)) {
          if (!isObj(at[p])) at[p] = {};
          at = at[p] as Record<string, unknown>;
        }
        at[parts[parts.length - 1]] = v;
      } else rec[h] = v;
    });
    return rec;
  });
}
