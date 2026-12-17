// Page ranges as people type them: "1-3, 5, 8-", "odd", "even", "last".
// Page numbers in the text are 1-based; the returned indexes are 0-based.

export interface RangeResult {
  pages: number[];
  error?: string;
}

export function parseRanges(input: string, total: number, opts: { unique?: boolean } = {}): RangeResult {
  const unique = opts.unique ?? true;
  const text = input.trim().toLowerCase();
  if (!text || text === 'all') return { pages: [...Array(total).keys()] };
  const out: number[] = [];
  const num = (s: string): number => {
    const t = s.trim();
    if (t === 'last' || t === 'end' || t === 'n') return total;
    if (!/^\d+$/.test(t)) return NaN;
    return Number(t);
  };
  for (const raw of text.split(/[,;]+/)) {
    const part = raw.trim();
    if (!part) continue;
    if (part === 'odd' || part === 'even') {
      for (let p = part === 'odd' ? 1 : 2; p <= total; p += 2) out.push(p - 1);
      continue;
    }
    const m = part.match(/^([^-–]*)[-–]([^-–]*)$/);
    if (m) {
      const a = m[1].trim() === '' ? 1 : num(m[1]);
      const b = m[2].trim() === '' ? total : num(m[2]);
      if (Number.isNaN(a) || Number.isNaN(b)) return { pages: [], error: `“${part}” is not a page range.` };
      if (a < 1 || b < 1 || a > total || b > total) return { pages: [], error: `“${part}” is outside pages 1–${total}.` };
      const step = a <= b ? 1 : -1;
      for (let p = a; step > 0 ? p <= b : p >= b; p += step) out.push(p - 1);
      continue;
    }
    const n = num(part);
    if (Number.isNaN(n)) return { pages: [], error: `“${part}” is not a page number.` };
    if (n < 1 || n > total) return { pages: [], error: `Page ${n} does not exist. This PDF has ${total} page${total === 1 ? '' : 's'}.` };
    out.push(n - 1);
  }
  const pages = unique ? [...new Set(out)] : out;
  if (!pages.length) return { pages, error: 'No pages chosen.' };
  return { pages };
}

/** Splits text like "1-3, 4-6; 7" into separate groups, one per comma. */
export function parseRangeGroups(input: string, total: number): { groups: number[][]; error?: string } {
  const groups: number[][] = [];
  for (const part of input.split(/[,;\n]+/)) {
    if (!part.trim()) continue;
    const r = parseRanges(part, total, { unique: false });
    if (r.error) return { groups: [], error: r.error };
    groups.push(r.pages);
  }
  if (!groups.length) return { groups, error: 'Type at least one range, like 1-3.' };
  return { groups };
}

/** [0,1,2,4,6,7] → "1-3, 5, 7-8" */
export function formatRanges(pages: number[]): string {
  const s = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < s.length; i += 1) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j += 1;
    parts.push(i === j ? `${s[i] + 1}` : `${s[i] + 1}-${s[j] + 1}`);
    i = j;
  }
  return parts.join(', ');
}
