// CSV and TSV reading and writing, following RFC 4180 with the usual real-world allowances:
// any of , ; tab | as the separator, CR, LF or CRLF line ends, a byte-order mark, and quoted
// fields that contain separators, quotes ("") and line breaks.

export type Delimiter = ',' | ';' | '\t' | '|';
export const DELIMITERS: { value: Delimiter; label: string }[] = [
  { value: ',', label: 'Comma' },
  { value: ';', label: 'Semicolon' },
  { value: '\t', label: 'Tab' },
  { value: '|', label: 'Pipe' },
];
export const delimiterName = (d: string) => DELIMITERS.find((x) => x.value === d)?.label ?? `"${d}"`;

export interface Problem {
  row: number; // 1-based line in the file
  text: string;
}
export interface Parsed {
  rows: string[][];
  delimiter: Delimiter;
  problems: Problem[];
}

/** Turns file bytes into text: UTF-8 (with or without BOM), UTF-16 by BOM, else Windows-1252 (old Excel exports). */
export function decodeText(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'UTF-8 with BOM' };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'UTF-16' };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'UTF-16' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'Windows-1252' };
  }
}

/** Guesses the separator: the one that splits the first lines into the same number of fields, most often. */
export function sniffDelimiter(text: string): Delimiter {
  const sample = text.slice(0, 64 * 1024);
  let best: Delimiter = ',';
  let bestScore = -1;
  for (const { value: d } of DELIMITERS) {
    const counts: number[] = [];
    let n = 0;
    let q = false;
    for (let i = 0; i < sample.length && counts.length < 50; i++) {
      const c = sample[i];
      if (c === '"') q = !q;
      else if (!q && c === d) n++;
      else if (!q && (c === '\n' || c === '\r')) {
        if (c === '\r' && sample[i + 1] === '\n') i++;
        counts.push(n);
        n = 0;
      }
    }
    if (n) counts.push(n);
    if (!counts.length || !counts[0]) continue;
    const same = counts.filter((x) => x === counts[0]).length / counts.length;
    const score = same * 100 + Math.min(counts[0], 50);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

export function parseCsv(input: string, delimiter?: Delimiter): Parsed {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const d = delimiter ?? sniffDelimiter(text);
  const rows: string[][] = [];
  const problems: Problem[] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let wasQuoted = false;
  let line = 1;
  let rowLine = 1;
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else {
        if (c === '\n') line++;
        field += c;
      }
      continue;
    }
    if (c === '"') {
      if (field === '' && !wasQuoted) {
        quoted = true;
        wasQuoted = true;
      } else {
        // A stray quote inside an unquoted field: keep it, but say so.
        field += c;
        if (problems.length < 200) problems.push({ row: line, text: 'A quote mark in the middle of a field' });
      }
    } else if (c === d) {
      row.push(field);
      field = '';
      wasQuoted = false;
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      wasQuoted = false;
      line++;
      rowLine = line;
    } else {
      if (wasQuoted && problems.length < 200) problems.push({ row: line, text: 'Text after a closing quote' });
      field += c;
    }
  }
  if (quoted) problems.push({ row: rowLine, text: 'A quote is opened and never closed' });
  if (field !== '' || row.length || wasQuoted) {
    row.push(field);
    rows.push(row);
  }
  return { rows, delimiter: d, problems };
}

export interface CsvOut {
  delimiter?: string;
  quote?: 'needed' | 'all' | 'text';
  eol?: '\n' | '\r\n';
  bom?: boolean;
}

/** Writes rows as CSV. Fields are quoted when they contain the separator, quotes or line breaks. */
export function toCsv(rows: readonly (readonly unknown[])[], o: CsvOut = {}): string {
  const d = o.delimiter ?? ',';
  const eol = o.eol ?? '\n';
  const mode = o.quote ?? 'needed';
  const special = new RegExp(`["\\r\\n${d === '\t' ? '\\t' : d.replace(/[|\\^$*+?.()[\]{}]/g, '\\$&')}]|^\\s|\\s$`);
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
    const q = mode === 'all' || (mode === 'text' && typeof v !== 'number' && s !== '' && Number.isNaN(Number(s))) || special.test(s);
    return q ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (o.bom ? '﻿' : '') + rows.map((r) => r.map(cell).join(d)).join(eol) + (rows.length ? eol : '');
}

/** Pads short rows so every row has the same number of columns. */
export function square(rows: string[][]): string[][] {
  const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
  return rows.map((r) => (r.length < w ? [...r, ...Array(w - r.length).fill('')] : r));
}
