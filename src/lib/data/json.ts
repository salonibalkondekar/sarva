// Turning JSON into tables and back.

export type Nested = 'flatten' | 'json';
export interface Table {
  name: string;
  headers: string[];
  rows: (string | number | boolean | null)[][];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** {a: {b: 1}, c: [1, 2]} → {"a.b": 1, "c": "1; 2"} (or JSON text for the nested parts). */
export function flatten(o: Record<string, unknown>, nested: Nested, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isObj(v) && nested === 'flatten' && Object.keys(v).length) flatten(v, nested, key, out);
    else if (Array.isArray(v)) out[key] = nested === 'flatten' && v.every((x) => !isObj(x) && !Array.isArray(x)) ? v.join('; ') : JSON.stringify(v);
    else if (isObj(v)) out[key] = JSON.stringify(v);
    else out[key] = v;
  }
  return out;
}

const cell = (v: unknown): string | number | boolean | null => (v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : (v as string | number | boolean));

/** A list of records as a table; columns in the order they first appear. */
export function recordsToTable(name: string, items: unknown[], nested: Nested): Table {
  if (items.every((x) => Array.isArray(x))) {
    const w = items.reduce<number>((m, x) => Math.max(m, (x as unknown[]).length), 0);
    return { name, headers: Array.from({ length: w }, (_, i) => `Column ${i + 1}`), rows: (items as unknown[][]).map((r) => Array.from({ length: w }, (_, i) => cell(r[i]))) };
  }
  const flat = items.map((x) => (isObj(x) ? flatten(x, nested) : { value: x }));
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const f of flat) for (const k of Object.keys(f)) if (!seen.has(k)) (seen.add(k), headers.push(k));
  return { name, headers, rows: flat.map((f) => headers.map((h) => cell(f[h]))) };
}

/**
 * Finds the tables in any JSON: a list of records, an object whose values are lists
 * (one table each), a wrapper like {"data": [...]}, or a single record.
 */
export function jsonToTables(data: unknown, nested: Nested): Table[] {
  if (Array.isArray(data)) return [recordsToTable('Data', data, nested)];
  if (isObj(data)) {
    const lists = Object.entries(data).filter(([, v]) => Array.isArray(v) && v.length && v.some((x) => isObj(x) || Array.isArray(x)));
    if (lists.length) return lists.map(([k, v]) => recordsToTable(k, v as unknown[], nested));
    return [recordsToTable('Data', [data], nested)];
  }
  return [{ name: 'Data', headers: ['value'], rows: [[cell(data)]] }];
}

/** Where JSON text is broken: line, column and a plain message. */
export function jsonError(text: string, e: unknown): { line: number; col: number; message: string } {
  const msg = e instanceof Error ? e.message : String(e);
  let pos = Number(/position (\d+)/.exec(msg)?.[1] ?? NaN);
  const lc = /line (\d+) column (\d+)/.exec(msg);
  let line = 1;
  let col = 1;
  if (lc) [line, col] = [Number(lc[1]), Number(lc[2])];
  else if (Number.isFinite(pos)) {
    pos = Math.min(pos, text.length);
    const before = text.slice(0, pos);
    line = before.split('\n').length;
    col = pos - before.lastIndexOf('\n');
  }
  const plain = msg.replace(/^JSON\.parse: /, '').replace(/ in JSON at position \d+.*$/, '').replace(/ \(line \d+ column \d+\)/, '');
  return { line, col, message: plain };
}
