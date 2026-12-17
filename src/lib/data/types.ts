// Working out what text in a CSV really is, without the classic spreadsheet mistakes:
// IDs with leading zeros, long card or phone numbers, and ambiguous dates stay as text.
import type { Value } from './sheets.ts';

export type DateOrder = 'dmy' | 'mdy' | 'text';
const NUM = /^[-+]?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?([eE][-+]?\d+)?$/;
const NUM_DOT_FIRST = /^[-+]?\.\d+$/;

/** A number written plainly ("1234.5", "-1,234.5", "1e3"), else null. */
export function asNumber(s: string): number | null {
  const t = s.trim();
  if (!t || t.length > 40) return null;
  if (!NUM.test(t) && !NUM_DOT_FIRST.test(t)) return null;
  const digits = t.replace(/[^0-9]/g, '');
  // Leading zeros ("007", "0123") are codes, not numbers. "0" and "0.5" are fine.
  if (/^[-+]?0\d/.test(t.replace(/,/g, ''))) return null;
  // Beyond 15 digits a spreadsheet would round it (card numbers, long IDs).
  if (digits.replace(/^0+/, '').length > 15 && !/[eE]/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;
const SLASH = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/** A date as ISO text ("2026-01-02" or "2026-01-02T10:30:00"), else null. */
export function asDate(s: string, order: DateOrder): string | null {
  const t = s.trim();
  let y: number, m: number, d: number, hh = 0, mm = 0, ss = 0, time = false;
  let g = ISO.exec(t);
  if (g) {
    [y, m, d] = [Number(g[1]), Number(g[2]), Number(g[3])];
    if (g[4]) [hh, mm, ss, time] = [Number(g[4]), Number(g[5]), Number(g[6] ?? 0), true];
  } else if (order !== 'text' && (g = SLASH.exec(t))) {
    const a = Number(g[1]);
    const b = Number(g[2]);
    [d, m] = order === 'dmy' ? [a, b] : [b, a];
    y = Number(g[3]);
    if (g[4]) [hh, mm, ss, time] = [Number(g[4]), Number(g[5]), Number(g[6] ?? 0), true];
  } else return null;
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm, ss));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || hh > 23 || mm > 59 || ss > 59) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${y}-${p(m)}-${p(d)}${time ? `T${p(hh)}:${p(mm)}:${p(ss)}` : ''}`;
}

export interface Typed {
  rows: Value[][];
  dates: boolean[][];
}

/** Text rows to typed values. The header row (if any) stays text. */
export function typeRows(rows: string[][], o: { numbers: boolean; dates: DateOrder; header: boolean; booleans?: boolean }): Typed {
  const dates: boolean[][] = [];
  const out = rows.map((r, ri) => {
    const d: boolean[] = new Array(r.length).fill(false);
    dates.push(d);
    if (o.header && ri === 0) return r;
    return r.map((s, ci) => {
      if (s === '') return null;
      if (o.numbers) {
        const n = asNumber(s);
        if (n !== null) return n;
      }
      const iso = asDate(s, o.dates);
      if (iso && (o.dates !== 'text' || ISO.test(s.trim()))) {
        d[ci] = true;
        return iso;
      }
      if (o.booleans !== false && /^(true|false)$/i.test(s.trim())) return s.trim().toLowerCase() === 'true';
      return s;
    });
  });
  return { rows: out, dates };
}

export type ColType = 'empty' | 'integer' | 'number' | 'date' | 'boolean' | 'text';
/** The kind of values a column holds (empty cells ignored); "text" if mixed. */
export function columnType(values: string[]): ColType {
  let kind: ColType = 'empty';
  for (const raw of values) {
    const s = raw.trim();
    if (!s) continue;
    const n = asNumber(s);
    const k: ColType = n !== null ? (Number.isInteger(n) ? 'integer' : 'number') : asDate(s, 'text') ? 'date' : /^(true|false|yes|no)$/i.test(s) ? 'boolean' : 'text';
    if (kind === 'empty') kind = k;
    else if (kind !== k) {
      if ((kind === 'integer' && k === 'number') || (kind === 'number' && k === 'integer')) kind = 'number';
      else return 'text';
    }
  }
  return kind;
}

/** A number from a cell, allowing currency signs, percent and (accounting) negatives. */
export function cellNumber(v: string): number | null {
  let s = v.trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) [s, neg] = [s.slice(1, -1), true];
  s = s.replace(/^[$€£¥₹]|[$€£¥₹%]$|\s/g, '').replace(/^([-+])[$€£¥₹]/, '$1');
  const n = asNumber(s) ?? (/^-?0\d*\.\d+$/.test(s) ? Number(s) : null);
  return n === null ? null : neg ? -n : n;
}
