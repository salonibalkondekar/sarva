// Finders for the extract tools. Each returns matches in the order they appear.

const TRAIL = /[.,;:!?'"’”»>]+$/;

/** Drops a closing bracket that belongs to the sentence, not the address: "(see https://a.b/c)". */
function balance(u: string): string {
  let x = u.replace(TRAIL, '');
  for (const [o, c] of [['(', ')'], ['[', ']'], ['{', '}']]) {
    while (x.endsWith(c) && x.split(o).length < x.split(c).length) x = x.slice(0, -1).replace(TRAIL, '');
  }
  return x;
}

export function findUrls(text: string, o: { bare: boolean; domainOnly: boolean; http: boolean }): string[] {
  const re = o.bare
    ? /\b(?:(?:https?|ftp):\/\/|www\.)[^\s<>"'`]+|\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|io|dev|app|co|uk|in|de|fr|edu|gov|info|biz|me|ai|xyz|site|tech|ca|au|us|nl|es|it|jp|br|ru|ch|se|no|eu)\b(?:\/[^\s<>"'`]*)?/gi
    : /\b(?:(?:https?|ftp):\/\/|www\.)[^\s<>"'`]+/gi;
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    const prev = text[(m.index ?? 0) - 1];
    if (prev === '@') continue;
    let u = balance(m[0]);
    if (!u.includes('.')) continue;
    if (o.http && !/^[a-z]+:\/\//i.test(u)) u = `https://${u}`;
    if (o.domainOnly) {
      try {
        u = new URL(/^[a-z]+:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, '');
      } catch {
        continue;
      }
    }
    out.push(u);
  }
  return out;
}

export function findEmails(text: string, o: { lower: boolean; byDomain: boolean }): string[] {
  const re = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu;
  // Also catch addresses written with mailto:
  let list = [...text.matchAll(re)].map((m) => m[0].replace(/^\.+|\.+$/g, '')).filter((e) => !e.startsWith('.') && !e.includes('..'));
  if (o.lower) list = list.map((e) => e.toLowerCase());
  if (o.byDomain) list = list.sort((a, b) => a.split('@')[1].localeCompare(b.split('@')[1]) || a.localeCompare(b));
  return list;
}

export function findHashtags(text: string, o: { keepMark: boolean; lower: boolean }): string[] {
  const re = /(?<![\p{L}\p{N}_&/#])[#＃]([\p{L}\p{M}\p{N}_]*[\p{L}\p{M}][\p{L}\p{M}\p{N}_]*)/gu;
  return [...text.matchAll(re)].map((m) => {
    const t = o.lower ? m[1].toLowerCase() : m[1];
    return o.keepMark ? `#${t}` : t;
  });
}

export function findMentions(text: string, o: { keepMark: boolean; lower: boolean }): string[] {
  const re = /(?<![\p{L}\p{N}_.@/])@([A-Za-z0-9_](?:[A-Za-z0-9_.]*[A-Za-z0-9_])?)(?![A-Za-z0-9_]*@)/gu;
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    const after = text.slice((m.index ?? 0) + m[0].length);
    // "@name.com" is a domain in an address, not a handle.
    if (/^\.[a-z]{2,}\b/i.test(after) && /\.(?:com|org|net|io)$/i.test(m[1] + after.slice(0, 4))) continue;
    const h = o.lower ? m[1].toLowerCase() : m[1];
    out.push(o.keepMark ? `@${h}` : h);
  }
  return out;
}

export interface NumOpts {
  decimal: 'dot' | 'comma';
  percent: boolean;
  negatives: boolean;
  integersOnly: boolean;
}

/** Numbers as written, with their value: "1,234.5" → 1234.5 (or "1.234,5" with comma decimals). */
export function findNumbers(text: string, o: NumOpts): { raw: string; value: number }[] {
  const re = o.decimal === 'dot' ? /(?<![\p{L}\d.,])([-−–]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:[eE][-+]?\d+)?(%?)/gu : /(?<![\p{L}\d.,])([-−–]?)(\d{1,3}(?:[.\s]\d{3})+|\d+)(,\d+)?(%?)/gu;
  const out: { raw: string; value: number }[] = [];
  for (const m of text.matchAll(re)) {
    const neg = !!m[1] && o.negatives && (m.index === 0 || /[\s(:=]/.test(text[(m.index ?? 1) - 1] ?? ' '));
    const pct = m[0].endsWith('%');
    if (pct && !o.percent) continue;
    const frac = m[3] ?? '';
    if (o.integersOnly && frac && !/^[eE]/.test(frac)) continue;
    let num = m[0].replace(/^[-−–]/, '').replace(/%$/, '');
    num = o.decimal === 'dot' ? num.replace(/,/g, '') : num.replace(/[.\s]/g, '').replace(',', '.');
    let value = parseFloat(num);
    if (Number.isNaN(value)) continue;
    if (neg) value = -value;
    const raw = (neg ? '-' : '') + m[0].replace(/^[-−–]/, '');
    out.push({ raw, value });
  }
  return out;
}
