import { parseCsv } from './csv.ts';
import { cellNumber } from './types.ts';

export interface Numbers {
  values: number[];
  /** Entries that are not numbers, as typed. */
  skipped: string[];
  /** When the text is a table: its column names, and which one was read. */
  columns: string[] | null;
  column: number;
}

/**
 * Finds the numbers in pasted text: one per line, or separated by commas, spaces,
 * tabs or semicolons. A table (CSV, or cells copied from a spreadsheet) gives a
 * choice of column.
 */
export function readNumbers(text: string, column = -1): Numbers {
  const t = text.replace(/^﻿/, '').trim();
  if (!t) return { values: [], skipped: [], columns: null, column: -1 };
  const lines = t.split(/\r?\n/).filter((l) => l.trim());
  // A table: several lines with the same number (2+) of tab, semicolon or comma separated cells, and a text heading.
  if (lines.length > 1) {
    const p = parseCsv(t);
    const w = p.rows[0]?.length ?? 0;
    if (w > 1 && p.rows.every((r) => r.length === w || (r.length === 1 && !r[0]))) {
      const head = p.rows[0].some((v) => v.trim() && cellNumber(v) === null);
      const body = head ? p.rows.slice(1) : p.rows;
      const names = head ? p.rows[0].map((h, i) => h.trim() || `Column ${i + 1}`) : p.rows[0].map((_, i) => `Column ${i + 1}`);
      const numeric = names.map((_, c) => body.filter((r) => cellNumber(r[c] ?? '') !== null).length);
      const looksTable = head ? numeric.some((n) => n > 0) : p.delimiter !== ',' || !lines.every((l) => /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(l.trim()));
      if (looksTable) {
        const c = column >= 0 && column < w ? column : numeric.indexOf(Math.max(...numeric));
        const values: number[] = [];
        const skipped: string[] = [];
        for (const r of body) {
          const v = (r[c] ?? '').trim();
          if (!v) continue;
          const n = cellNumber(v);
          if (n === null) skipped.push(v);
          else values.push(n);
        }
        return { values, skipped, columns: names, column: c };
      }
    }
  }
  // One number per line keeps thousands commas ("1,234.50"); otherwise commas separate.
  const perLine = lines.length > 1 && lines.every((l) => !/[\s;\t]/.test(l.trim()) && cellNumber(l) !== null);
  const tokens = perLine ? lines.map((l) => l.trim()) : t.split(/[\s,;|]+/).filter(Boolean);
  const values: number[] = [];
  const skipped: string[] = [];
  for (const tok of tokens) {
    const n = cellNumber(tok);
    if (n === null) skipped.push(tok);
    else values.push(n);
  }
  return { values, skipped, columns: null, column: -1 };
}

export type Method = 'inclusive' | 'exclusive' | 'nearest';

/** The p-th percentile (0–100) of sorted values. Inclusive and exclusive match Excel. */
export function percentile(sorted: number[], p: number, method: Method = 'inclusive'): number | null {
  const n = sorted.length;
  if (!n || p < 0 || p > 100) return null;
  const f = p / 100;
  if (method === 'nearest') return sorted[Math.max(0, Math.ceil(f * n) - 1)];
  const h = method === 'inclusive' ? (n - 1) * f : (n + 1) * f - 1;
  if (method === 'exclusive' && (h < 0 || h > n - 1)) return null;
  const lo = Math.floor(h);
  const hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/** Where a value sits: the share of values below it, counting ties as half (0–100). */
export function percentRank(sorted: number[], x: number): number | null {
  if (!sorted.length) return null;
  let below = 0;
  let equal = 0;
  for (const v of sorted) {
    if (v < x) below++;
    else if (v === x) equal++;
  }
  return ((below + equal / 2) / sorted.length) * 100;
}

/** Sum without the rounding drift of adding many floats one by one (Neumaier). */
export function exactSum(xs: number[]): number {
  let s = 0;
  let c = 0;
  for (const x of xs) {
    const t = s + x;
    c += Math.abs(s) >= Math.abs(x) ? s - t + x : x - t + s;
    s = t;
  }
  return s + c;
}

export interface Summary {
  n: number;
  sum: number;
  mean: number;
  median: number;
  modes: number[];
  modeCount: number;
  min: number;
  max: number;
  range: number;
  varSample: number | null;
  varPop: number;
  sdSample: number | null;
  sdPop: number;
  se: number | null;
  cv: number | null;
  q1: number;
  q3: number;
  iqr: number;
  outliers: number[];
  skew: number | null;
  kurt: number | null;
  geo: number | null;
  harm: number | null;
  mad: number;
}

export function summarize(values: number[]): Summary | null {
  const n = values.length;
  if (!n) return null;
  const s = [...values].sort((a, b) => a - b);
  const sum = exactSum(s);
  const mean = sum / n;
  const dev = s.map((x) => x - mean);
  const m2 = exactSum(dev.map((d) => d * d));
  const varPop = m2 / n;
  const varSample = n > 1 ? m2 / (n - 1) : null;
  const sdSample = varSample === null ? null : Math.sqrt(varSample);
  const counts = new Map<number, number>();
  for (const x of s) counts.set(x, (counts.get(x) ?? 0) + 1);
  const top = Math.max(...counts.values());
  const modes = top > 1 ? [...counts].filter(([, c]) => c === top).map(([v]) => v) : [];
  const q1 = percentile(s, 25)!;
  const q3 = percentile(s, 75)!;
  const iqr = q3 - q1;
  // Sample skewness and excess kurtosis, adjusted as in Excel's SKEW and KURT.
  const sd = sdSample ?? 0;
  const skew = n > 2 && sd > 0 ? (n / ((n - 1) * (n - 2))) * exactSum(dev.map((d) => (d / sd) ** 3)) : null;
  const kurt = n > 3 && sd > 0 ? ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * exactSum(dev.map((d) => (d / sd) ** 4)) - (3 * (n - 1) ** 2) / ((n - 2) * (n - 3)) : null;
  const pos = s[0] > 0;
  return {
    n,
    sum,
    mean,
    median: percentile(s, 50)!,
    modes,
    modeCount: top,
    min: s[0],
    max: s[n - 1],
    range: s[n - 1] - s[0],
    varSample,
    varPop,
    sdSample,
    sdPop: Math.sqrt(varPop),
    se: sdSample === null ? null : sdSample / Math.sqrt(n),
    cv: sdSample === null || mean === 0 ? null : (sdSample / Math.abs(mean)) * 100,
    q1,
    q3,
    iqr,
    outliers: s.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr),
    skew,
    kurt,
    geo: pos ? Math.exp(exactSum(s.map(Math.log)) / n) : null,
    harm: pos ? n / exactSum(s.map((x) => 1 / x)) : null,
    mad: exactSum(dev.map(Math.abs)) / n,
  };
}

/** Bins for a histogram (Freedman–Diaconis width, between 5 and 40 bins). */
export function histogram(values: number[], iqr: number): { from: number; to: number; count: number }[] {
  const s = [...values].sort((a, b) => a - b);
  const lo = s[0];
  const hi = s[s.length - 1];
  if (lo === hi) return [{ from: lo, to: hi, count: s.length }];
  const fd = 2 * iqr * s.length ** (-1 / 3);
  let k = fd > 0 ? Math.ceil((hi - lo) / fd) : Math.ceil(Math.log2(s.length) + 1);
  k = Math.max(5, Math.min(40, k));
  // Round the bin width to a friendly step.
  const raw = (hi - lo) / k;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const bins: { from: number; to: number; count: number }[] = [];
  for (let a = start; a <= hi; a += step) bins.push({ from: +a.toPrecision(12), to: +(a + step).toPrecision(12), count: 0 });
  if (!bins.length || bins.length > 1000) return [{ from: lo, to: hi, count: s.length }];
  // Clamped: rounding can put the lowest or highest value a hair outside the edges.
  for (const x of s) bins[Math.max(0, Math.min(bins.length - 1, Math.floor((x - start) / step)))].count++;
  return bins;
}

/** A number for display: a sensible number of decimals, never scientific for everyday sizes. */
export function show(n: number | null | undefined, digits: number | 'all' = 4): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  if (digits === 'all') return String(+n.toPrecision(15));
  if (n !== 0 && (Math.abs(n) >= 1e15 || Math.abs(n) < 10 ** -digits)) return n.toExponential(Math.max(2, digits - 1));
  return n.toLocaleString('en', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
