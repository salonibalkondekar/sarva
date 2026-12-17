// Table operations used by the CSV tools. Plain functions over rows of text.
import { asDate, asNumber, cellNumber, columnType, type ColType, type DateOrder } from './types.ts';

export interface Table {
  headers: string[];
  rows: string[][];
}

// ---------- Missing values

/** Text people use to mean "no value". */
export const MISSING_MARKERS = ['', 'na', 'n/a', 'n.a.', 'null', 'nil', 'none', 'nan', '-', '--', '?', '#n/a', 'undefined', 'missing'];
export const isMissing = (v: string | undefined, markers = true) => {
  const t = (v ?? '').trim();
  return t === '' || (markers && MISSING_MARKERS.includes(t.toLowerCase()));
};

// ---------- Cleaning

export interface CleanOpts {
  trim: boolean;
  spaces: boolean;
  emptyRows: boolean;
  emptyCols: boolean;
  dupes: boolean;
  markers: boolean;
  invisible: boolean;
  numbers: boolean;
  dates: DateOrder | 'off';
  headers: 'keep' | 'title' | 'snake' | 'lower';
}
export interface CleanReport {
  trimmed: number;
  spaces: number;
  invisible: number;
  markers: number;
  numbers: number;
  dates: number;
  emptyRows: number;
  emptyCols: number;
  dupes: number;
  headers: number;
  changed: Set<string>;
}

const INVISIBLE = /[​-‍﻿­\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s_-])(\p{L})/gu, (_m, a, b) => `${a === '_' || a === '-' ? ' ' : a}${b.toUpperCase()}`).replace(/[_-]+/g, ' ');
const snake = (s: string) => s.trim().replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');

export function clean(t: Table, o: CleanOpts): { table: Table; report: CleanReport } {
  const rep: CleanReport = { trimmed: 0, spaces: 0, invisible: 0, markers: 0, numbers: 0, dates: 0, emptyRows: 0, emptyCols: 0, dupes: 0, headers: 0, changed: new Set() };
  let rows = t.rows.map((r, ri) =>
    r.map((v0, ci) => {
      let v = v0;
      if (o.invisible && INVISIBLE.test(v)) {
        v = v.replace(INVISIBLE, '');
        rep.invisible++;
      }
      INVISIBLE.lastIndex = 0;
      if (o.trim && v !== v.trim()) {
        v = v.trim();
        rep.trimmed++;
      }
      if (o.spaces && /\s{2,}|[\t ]/.test(v)) {
        const n = v.replace(/[\s ]+/g, ' ');
        if (n !== v) {
          v = n;
          rep.spaces++;
        }
      }
      if (o.markers && v !== '' && isMissing(v)) {
        v = '';
        rep.markers++;
      }
      if (o.numbers && /[\d]/.test(v)) {
        // "1,234.50" → "1234.5", "$12" stays.
        const n = asNumber(v);
        if (n !== null && String(n) !== v.trim()) {
          v = String(n);
          rep.numbers++;
        }
      }
      if (o.dates !== 'off' && /\d/.test(v)) {
        const d = asDate(v, o.dates);
        if (d && d !== v) {
          v = d;
          rep.dates++;
        }
      }
      if (v !== v0) rep.changed.add(`${ri}:${ci}`);
      return v;
    }),
  );
  let headers = t.headers.map((h) => {
    const n = o.headers === 'title' ? titleCase(h.trim()) : o.headers === 'snake' ? snake(h) : o.headers === 'lower' ? h.trim().toLowerCase() : h;
    if (n !== h) rep.headers++;
    return n;
  });
  if (o.emptyCols) {
    const keep = headers.map((_, c) => rows.some((r) => (r[c] ?? '').trim() !== ''));
    rep.emptyCols = keep.filter((k) => !k).length;
    if (rep.emptyCols) {
      headers = headers.filter((_, c) => keep[c]);
      rows = rows.map((r) => r.filter((_, c) => keep[c]));
      rep.changed.clear();
    }
  }
  if (o.emptyRows) {
    const before = rows.length;
    rows = rows.filter((r) => r.some((v) => v.trim() !== ''));
    rep.emptyRows = before - rows.length;
    if (rep.emptyRows) rep.changed.clear();
  }
  if (o.dupes) {
    const seen = new Set<string>();
    const before = rows.length;
    rows = rows.filter((r) => {
      const k = r.join('\u0001');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    rep.dupes = before - rows.length;
    if (rep.dupes) rep.changed.clear();
  }
  return { table: { headers, rows }, report: rep };
}

// ---------- Duplicates

export interface DupeOpts {
  cols: number[]; // empty = all columns
  ignoreCase: boolean;
  ignoreSpace: boolean;
}
/** Groups of row indexes that are the same on the chosen columns (only groups of 2+). */
export function findDuplicates(t: Table, o: DupeOpts): number[][] {
  const cols = o.cols.length ? o.cols : t.headers.map((_, i) => i);
  const norm = (v: string) => {
    let s = v ?? '';
    if (o.ignoreSpace) s = s.trim().replace(/\s+/g, ' ');
    if (o.ignoreCase) s = s.toLowerCase();
    return s;
  };
  const map = new Map<string, number[]>();
  t.rows.forEach((r, i) => {
    const k = cols.map((c) => norm(r[c])).join('\u0001');
    const g = map.get(k);
    if (g) g.push(i);
    else map.set(k, [i]);
  });
  return [...map.values()].filter((g) => g.length > 1);
}

// ---------- Split and merge

export type SplitBy = 'comma' | 'space' | 'semicolon' | 'pipe' | 'custom' | 'width';
export interface SplitOpts {
  col: number;
  by: SplitBy;
  custom: string;
  width: number;
  max: number; // 0 = as many as needed
  keep: boolean;
  trim: boolean;
}
export function splitColumn(t: Table, o: SplitOpts): Table {
  const sep = { comma: ',', space: /\s+/, semicolon: ';', pipe: '|', custom: o.custom || ',', width: '' }[o.by];
  const parts = t.rows.map((r) => {
    const v = r[o.col] ?? '';
    let p: string[];
    if (o.by === 'width') {
      p = [];
      for (let i = 0; i < v.length; i += Math.max(1, o.width)) p.push(v.slice(i, i + Math.max(1, o.width)));
    } else p = o.by === 'space' ? v.trim().split(sep as RegExp).filter(Boolean) : v.split(sep as string);
    if (o.trim) p = p.map((x) => x.trim());
    if (o.max > 0 && p.length > o.max) p = [...p.slice(0, o.max - 1), p.slice(o.max - 1).join(o.by === 'space' ? ' ' : o.by === 'width' ? '' : (sep as string))];
    return p;
  });
  const n = Math.max(1, ...parts.map((p) => p.length));
  const base = t.headers[o.col] ?? 'Column';
  const names = Array.from({ length: n }, (_, i) => `${base} ${i + 1}`);
  const at = o.col + (o.keep ? 1 : 0);
  const headers = [...t.headers.slice(0, at), ...names, ...t.headers.slice(o.col + 1)];
  const rows = t.rows.map((r, ri) => [...r.slice(0, at), ...Array.from({ length: n }, (_, i) => parts[ri][i] ?? ''), ...r.slice(o.col + 1)]);
  return { headers, rows };
}

export interface MergeOpts {
  cols: number[];
  sep: string;
  name: string;
  keep: boolean;
  skipEmpty: boolean;
}
export function mergeColumns(t: Table, o: MergeOpts): Table {
  if (o.cols.length < 1) return t;
  const first = Math.min(...o.cols);
  const join = (r: string[]) => o.cols.map((c) => r[c] ?? '').filter((v) => !o.skipEmpty || v.trim() !== '').join(o.sep);
  const drop = new Set(o.keep ? [] : o.cols);
  const headers: string[] = [];
  const idx: (number | 'merged')[] = [];
  t.headers.forEach((h, c) => {
    if (c === first && !o.keep) {
      headers.push(o.name);
      idx.push('merged');
    }
    if (!drop.has(c)) {
      headers.push(h);
      idx.push(c);
    }
    if (c === Math.max(...o.cols) && o.keep) {
      headers.push(o.name);
      idx.push('merged');
    }
  });
  return { headers, rows: t.rows.map((r) => idx.map((i) => (i === 'merged' ? join(r) : r[i] ?? ''))) };
}

// ---------- Sort and filter

export interface SortKey {
  col: number;
  desc: boolean;
}
export type Op = 'contains' | 'not-contains' | 'equals' | 'not-equals' | 'starts' | 'ends' | 'gt' | 'gte' | 'lt' | 'lte' | 'empty' | 'filled' | 'regex';
export interface Rule {
  col: number;
  op: Op;
  value: string;
}
const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Compares cell text: numbers by value, dates by date, else natural text order ("item 2" before "item 10"). */
export function compareCells(a: string, b: string): number {
  const ea = a.trim() === '';
  const eb = b.trim() === '';
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1; // empty cells last
  const na = asNumber(a);
  const nb = asNumber(b);
  if (na !== null && nb !== null) return na - nb;
  const da = asDate(a, 'text');
  const db = asDate(b, 'text');
  if (da && db) return da < db ? -1 : da > db ? 1 : 0;
  return coll.compare(a, b);
}

export function matches(v: string, r: Rule): boolean {
  const s = v ?? '';
  const lo = s.toLowerCase();
  const q = r.value.toLowerCase();
  switch (r.op) {
    case 'contains': return lo.includes(q);
    case 'not-contains': return !lo.includes(q);
    case 'equals': return asNumber(s) !== null && asNumber(r.value) !== null ? asNumber(s) === asNumber(r.value) : lo.trim() === q.trim();
    case 'not-equals': return !matches(v, { ...r, op: 'equals' });
    case 'starts': return lo.startsWith(q);
    case 'ends': return lo.endsWith(q);
    case 'empty': return s.trim() === '';
    case 'filled': return s.trim() !== '';
    case 'regex':
      try {
        return new RegExp(r.value, 'i').test(s);
      } catch {
        return false;
      }
    default: {
      if (s.trim() === '') return false;
      const c = compareCells(s, r.value);
      return r.op === 'gt' ? c > 0 : r.op === 'gte' ? c >= 0 : r.op === 'lt' ? c < 0 : c <= 0;
    }
  }
}

export function sortFilter(t: Table, keys: SortKey[], rules: Rule[], any: boolean): { table: Table; kept: number[] } {
  let idx = t.rows.map((_, i) => i);
  const live = rules.filter((r) => r.op === 'empty' || r.op === 'filled' || r.value !== '');
  if (live.length) idx = idx.filter((i) => (any ? live.some((r) => matches(t.rows[i][r.col], r)) : live.every((r) => matches(t.rows[i][r.col], r))));
  if (keys.length) {
    idx.sort((a, b) => {
      for (const k of keys) {
        const c = compareCells(t.rows[a][k.col] ?? '', t.rows[b][k.col] ?? '');
        if (c) {
          const ea = (t.rows[a][k.col] ?? '').trim() === '' || (t.rows[b][k.col] ?? '').trim() === '';
          return k.desc && !ea ? -c : c;
        }
      }
      return a - b;
    });
  }
  return { table: { headers: t.headers, rows: idx.map((i) => t.rows[i]) }, kept: idx };
}

// ---------- Profile

export interface ColumnProfile {
  name: string;
  type: ColType;
  filled: number;
  missing: number;
  unique: number;
  top: [string, number][];
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  sum?: number;
  sd?: number;
  minLen: number;
  maxLen: number;
  first?: string;
  last?: string;
}

export function profile(t: Table): ColumnProfile[] {
  return t.headers.map((name, c) => {
    const vals = t.rows.map((r) => r[c] ?? '');
    const present = vals.filter((v) => !isMissing(v));
    const counts = new Map<string, number>();
    for (const v of present) counts.set(v, (counts.get(v) ?? 0) + 1);
    let type = columnType(present.slice(0, 5000));
    // Money like "$1,200.00" counts as numbers here.
    if (type === 'text' && present.length && present.every((v) => cellNumber(v) !== null)) type = present.every((v) => Number.isInteger(cellNumber(v))) ? 'integer' : 'number';
    const p: ColumnProfile = {
      name,
      type,
      filled: present.length,
      missing: vals.length - present.length,
      unique: counts.size,
      top: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
      minLen: present.length ? Math.min(...present.map((v) => v.length)) : 0,
      maxLen: present.reduce((m, v) => Math.max(m, v.length), 0),
    };
    if (type === 'integer' || type === 'number') {
      const nums = present.map((v) => cellNumber(v)).filter((n): n is number => n !== null).sort((a, b) => a - b);
      if (nums.length) {
        p.sum = nums.reduce((a, b) => a + b, 0);
        p.mean = p.sum / nums.length;
        p.min = nums[0];
        p.max = nums[nums.length - 1];
        p.median = nums.length % 2 ? nums[(nums.length - 1) / 2] : (nums[nums.length / 2 - 1] + nums[nums.length / 2]) / 2;
        p.sd = nums.length > 1 ? Math.sqrt(nums.reduce((a, b) => a + (b - p.mean!) ** 2, 0) / (nums.length - 1)) : 0;
      }
    }
    if (type === 'date') {
      const ds = present.map((v) => asDate(v, 'text')).filter((d): d is string => !!d).sort();
      p.first = ds[0];
      p.last = ds[ds.length - 1];
    }
    return p;
  });
}

// ---------- Validation

export type Severity = 'error' | 'warning';
export interface Issue {
  severity: Severity;
  row?: number; // 0-based data row
  col?: number;
  text: string;
}
export interface ColumnRule {
  required: boolean;
  unique: boolean;
  type: 'any' | 'number' | 'integer' | 'date' | 'email' | 'url';
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URLX = /^https?:\/\/[^\s]+$/i;

export function validate(t: Table, rawWidths: number[], header: boolean, rules: ColumnRule[]): Issue[] {
  const out: Issue[] = [];
  const push = (i: Issue) => out.length < 5000 && out.push(i);
  const w = t.headers.length;
  if (header) {
    const seen = new Map<string, number>();
    t.headers.forEach((h, c) => {
      if (/^Column \d+$/.test(h)) push({ severity: 'warning', col: c, text: `Column ${c + 1} has no heading` });
      const k = h.trim().toLowerCase();
      if (seen.has(k)) push({ severity: 'warning', col: c, text: `Heading "${h.replace(/ \d+$/, '')}" is used twice` });
      seen.set(k, c);
    });
  }
  // Rows are measured against the usual width, not the widest row.
  const tally = new Map<number, number>();
  for (const n of rawWidths) if (n > 0) tally.set(n, (tally.get(n) ?? 0) + 1);
  const usual = [...tally.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? w;
  rawWidths.forEach((n, i) => {
    if (n !== usual && n > 0) push({ severity: 'error', row: i, text: `Has ${n} field${n === 1 ? '' : 's'}, most rows have ${usual}` });
  });
  const rowsSeen = new Map<string, number>();
  t.rows.forEach((r, i) => {
    if (r.every((v) => v.trim() === '')) return push({ severity: 'warning', row: i, text: 'Empty row' });
    const k = r.join('\u0001');
    const first = rowsSeen.get(k);
    if (first !== undefined) push({ severity: 'warning', row: i, text: `Repeats line ${first + (header ? 2 : 1)}` });
    else rowsSeen.set(k, i);
  });
  t.headers.forEach((_, c) => {
    const rule = rules[c];
    const seen = new Map<string, number>();
    let lead = 0;
    t.rows.forEach((r, i) => {
      const v = r[c] ?? '';
      if (v !== v.trim() && v.trim()) lead++;
      if (!rule) return;
      if (rule.required && v.trim() === '') push({ severity: 'error', row: i, col: c, text: 'Empty, but this column is required' });
      if (rule.unique && v.trim()) {
        const k = v.trim().toLowerCase();
        if (seen.has(k)) push({ severity: 'error', row: i, col: c, text: `Same as row ${seen.get(k)! + (header ? 2 : 1)}, but this column must be unique` });
        else seen.set(k, i);
      }
      if (v.trim() && rule.type !== 'any') {
        const ok = rule.type === 'number' ? asNumber(v) !== null : rule.type === 'integer' ? Number.isInteger(asNumber(v) ?? NaN) : rule.type === 'date' ? !!asDate(v, 'dmy') || !!asDate(v, 'mdy') : rule.type === 'email' ? EMAIL.test(v.trim()) : URLX.test(v.trim());
        if (!ok) push({ severity: 'error', row: i, col: c, text: `"${v.length > 30 ? `${v.slice(0, 30)}…` : v}" is not ${rule.type === 'integer' ? 'a whole number' : rule.type === 'email' ? 'an email address' : rule.type === 'url' ? 'a web address' : `a ${rule.type}`}` });
      }
    });
    if (lead) push({ severity: 'warning', col: c, text: `${lead} value${lead === 1 ? ' has' : 's have'} spaces at the start or end` });
    const kinds = new Set(t.rows.slice(0, 5000).map((r) => r[c] ?? '').filter((v) => v.trim()).map((v) => (asNumber(v) !== null ? 'n' : asDate(v, 'text') ? 'd' : 't')));
    if (kinds.size > 1 && kinds.has('n') && t.rows.length > 3) {
      const nums = t.rows.filter((r) => asNumber(r[c] ?? '') !== null).length;
      const filled = t.rows.filter((r) => (r[c] ?? '').trim()).length;
      if (nums / filled > 0.8 && nums < filled) push({ severity: 'warning', col: c, text: `Mostly numbers, but ${filled - nums} value${filled - nums === 1 ? ' is' : 's are'} not` });
    }
  });
  return out;
}
