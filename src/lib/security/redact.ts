// Finding personal and secret details in text, and hiding them.
// Numbers with a built-in check (cards, IBANs, Aadhaar) are only hidden when the check passes,
// so ordinary numbers in the text are left alone.

export type Kind = 'email' | 'phone' | 'card' | 'iban' | 'ip' | 'url' | 'id' | 'secret' | 'custom';

export const KINDS: { key: Kind; label: string; tag: string }[] = [
  { key: 'email', label: 'Emails', tag: 'EMAIL' },
  { key: 'phone', label: 'Phones', tag: 'PHONE' },
  { key: 'card', label: 'Cards', tag: 'CARD' },
  { key: 'iban', label: 'IBANs', tag: 'IBAN' },
  { key: 'ip', label: 'IP addresses', tag: 'IP' },
  { key: 'url', label: 'Links', tag: 'LINK' },
  { key: 'id', label: 'ID numbers', tag: 'ID' },
  { key: 'secret', label: 'Keys & passwords', tag: 'SECRET' },
];
export const TAG: Record<Kind, string> = { ...Object.fromEntries(KINDS.map((k) => [k.key, k.tag])), custom: 'REDACTED' } as Record<Kind, string>;

export interface Hit {
  kind: Kind;
  start: number;
  end: number;
  text: string;
}

const digits = (s: string) => s.replace(/\D/g, '');

export function luhn(num: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = num.charCodeAt(i) - 48;
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function ibanOk(raw: string): boolean {
  const s = raw.replace(/\s/g, '').toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const c of moved) {
    const v = c >= 'A' ? String(c.charCodeAt(0) - 55) : c;
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

// Verhoeff check digit, used by India's Aadhaar numbers.
const VD = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]];
const VP = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]];
export function verhoeff(num: string): boolean {
  let c = 0;
  const d = [...num].reverse().map(Number);
  for (let i = 0; i < d.length; i++) c = VD[c][VP[i % 8][d[i]]];
  return c === 0;
}

interface Rule {
  kind: Kind;
  re: RegExp;
  /** Which capture group to hide (default: the whole match). */
  group?: number;
  ok?: (m: string) => boolean;
}

const B = '(?<![\\p{L}\\p{N}_])';
const E = '(?![\\p{L}\\p{N}_])';
const RULES: Rule[] = [
  // Secrets first: they often contain things that look like other kinds.
  { kind: 'secret', re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g },
  { kind: 'secret', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g },
  { kind: 'secret', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: 'secret', re: /\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/g },
  { kind: 'secret', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { kind: 'secret', re: /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/g },
  { kind: 'secret', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: 'secret', re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/g },
  { kind: 'secret', re: /\b(?:pass(?:word)?|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|client[_-]?secret)\b\s*[:=]\s*["']?([^\s"',;]{3,}[^\s"',;.:!?)\]}])/gi, group: 1 },
  { kind: 'email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  { kind: 'url', re: /\b(?:https?:\/\/|www\.)[^\s<>"'`]+[^\s<>"'`.,;:!?)\]}]/gi },
  { kind: 'iban', re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, ok: ibanOk },
  { kind: 'card', re: /\b\d(?:[ -]?\d){12,18}\b/g, ok: (m) => luhn(digits(m)) && /^(?:4|5[1-5]|2[2-7]|3[47]|6|3[05689])/.test(digits(m)) },
  { kind: 'ip', re: /\b(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}\b/g },
  { kind: 'ip', re: /(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])|(?<![\w:])(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?(?![\w:])/gi, ok: (m) => m.replace(/:/g, '').length >= 4 },
  { kind: 'id', re: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g },
  { kind: 'id', re: /\b[ABCEGHJ-PR-TW-Z][ABCEGHJ-NPQRSTW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D]\b/g },
  { kind: 'id', re: /\b[A-Z]{3}[PCHABGJLFT][A-Z]\d{4}[A-Z]\b/g },
  { kind: 'id', re: /\b[2-9]\d{3} ?\d{4} ?\d{4}\b/g, ok: (m) => verhoeff(digits(m)) },
  { kind: 'phone', re: new RegExp(`${B}(?:\\+|00)?\\(?\\d{1,4}\\)?(?:[ .-]?\\(?\\d{1,5}\\)?){1,5}${E}`, 'gu'), ok: (m) => { const n = digits(m).length; return n >= 8 && n <= 15 && !/^\d{4}-\d{2}-\d{2}$/.test(m.trim()) && !/^\d+$/.test(m.trim()) || (n >= 10 && n <= 13 && /^(?:\+|00)/.test(m)); } },
];

// Whole links and emails win over anything inside them (a word, a token=… value), so no part is left showing.
const PRIORITY: Record<Kind, number> = { url: 0, email: 1, secret: 2, custom: 3, iban: 4, card: 5, ip: 6, id: 7, phone: 8 };

export function findAll(text: string, kinds: Set<Kind>, custom: string[] = [], caseSensitive = false): Hit[] {
  const raw: Hit[] = [];
  for (const r of RULES) {
    if (!kinds.has(r.kind)) continue;
    r.re.lastIndex = 0;
    for (const m of text.matchAll(r.re)) {
      const t = r.group ? m[r.group] : m[0];
      if (!t || (r.ok && !r.ok(t))) continue;
      const start = r.group ? m.index! + m[0].lastIndexOf(t) : m.index!;
      raw.push({ kind: r.kind, start, end: start + t.length, text: t });
    }
  }
  const words = custom.map((w) => w.trim()).filter(Boolean);
  if (words.length) {
    const esc = words.sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`${B}(?:${esc.join('|')})${E}`, caseSensitive ? 'gu' : 'giu');
    for (const m of text.matchAll(re)) raw.push({ kind: 'custom', start: m.index!, end: m.index! + m[0].length, text: m[0] });
  }
  // Keep the most important, then the longest, where finds overlap.
  raw.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || b.end - b.start - (a.end - a.start) || a.start - b.start);
  const taken: Hit[] = [];
  for (const h of raw) if (!taken.some((t) => h.start < t.end && t.start < h.end)) taken.push(h);
  return taken.sort((a, b) => a.start - b.start);
}

export type Style = 'block' | 'label' | 'partial';

function partial(h: Hit): string {
  const t = h.text;
  if (h.kind === 'email') {
    const at = t.indexOf('@');
    return `${t[0]}${'•'.repeat(Math.max(2, at - 1))}${t.slice(at)}`;
  }
  if (h.kind === 'card' || h.kind === 'iban' || h.kind === 'phone' || h.kind === 'id') {
    const keep = h.kind === 'phone' ? 2 : 4;
    let seen = 0;
    const total = digits(t).length || t.replace(/\s/g, '').length;
    return [...t]
      .map((c) => {
        if (!/[A-Za-z0-9]/.test(c)) return c;
        seen++;
        return seen > total - keep ? c : '•';
      })
      .join('');
  }
  if (h.kind === 'ip' && t.includes('.')) return t.replace(/\d+$/, '•••').replace(/^\d+\.\d+\.\d+/, (m) => m.replace(/\d/g, '•'));
  return '█'.repeat(Math.min(t.length, 24));
}

/** Replaces every find not in `keep`. With `numbered`, the same text always gets the same number ([EMAIL 2]). */
export function redact(text: string, hits: Hit[], style: Style, numbered: boolean, keep: Set<string>): string {
  const nums = new Map<string, number>();
  const per: Partial<Record<Kind, number>> = {};
  let out = '';
  let at = 0;
  for (const h of hits) {
    if (keep.has(h.text)) continue;
    out += text.slice(at, h.start);
    if (style === 'block') out += h.text.replace(/[^\s]/g, '█');
    else if (style === 'partial') out += partial(h);
    else {
      let label = TAG[h.kind];
      if (numbered) {
        const key = `${h.kind}:${h.kind === 'custom' || h.kind === 'email' ? h.text.toLowerCase() : h.text.replace(/\s/g, '')}`;
        if (!nums.has(key)) nums.set(key, (per[h.kind] = (per[h.kind] ?? 0) + 1));
        label += ` ${nums.get(key)}`;
      }
      out += `[${label}]`;
    }
    at = h.end;
  }
  return out + text.slice(at);
}
