// Roman numerals: standard form up to 3,999, and with a bar over a letter (×1,000) up to 3,999,999.

const TABLE: [number, string][] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];
const BAR = '̅'; // combining overline

export interface RomanPart {
  value: number;
  letters: string;
}

function plain(n: number): RomanPart[] {
  const out: RomanPart[] = [];
  for (const [v, l] of TABLE) {
    const count = Math.floor(n / v);
    if (count) out.push({ value: v * count, letters: l.repeat(count) });
    n -= v * count;
  }
  return out;
}

const barred = (s: string) => [...s].map((c) => c + BAR).join('');

/** Number → numeral with the parts that make it up (MCM → M 1000, CM 900). */
export function toRoman(n: number): { text: string; parts: RomanPart[] } {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('Roman numerals start at 1 and have no fractions.');
  if (n > 3_999_999) throw new RangeError('The largest is 3,999,999 (with bars).');
  const parts: RomanPart[] = [];
  if (n >= 4000) {
    const thousands = Math.floor(n / 1000);
    for (const p of plain(thousands)) parts.push({ value: p.value * 1000, letters: barred(p.letters) });
    n %= 1000;
  }
  parts.push(...plain(n));
  return { text: parts.map((p) => p.letters).join(''), parts: parts };
}

const VAL: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

/** Numeral → number. Strict: says what's wrong with forms like IIII, VX or IC. */
export function fromRoman(raw: string): { value: number; parts: RomanPart[] } {
  const s = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!s) throw new RangeError('Type a numeral like MMXXVI.');
  // Split into barred (×1000) and plain parts. Accept "(X)" and "_X" as bar forms too.
  let hi = '';
  let lo = '';
  const chars = [...s.replace(/\(([IVXLCDM]+)\)/g, (_, g: string) => barred(g)).replace(/_([IVXLCDM])/g, `$1${BAR}`)];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (!(c in VAL)) {
      if (c === BAR) continue;
      throw new RangeError(`“${c}” isn’t a Roman numeral letter. Use I, V, X, L, C, D and M.`);
    }
    if (chars[i + 1] === BAR) {
      if (lo) throw new RangeError('Barred letters (thousands) must come first.');
      hi += c;
    } else lo += c;
  }
  const read = (t: string, scale: number): { value: number; parts: RomanPart[] } => {
    if (!t) return { value: 0, parts: [] };
    let value = 0;
    for (let i = 0; i < t.length; i++) {
      const v = VAL[t[i]];
      const next = VAL[t[i + 1]] ?? 0;
      value += v < next ? -v : v;
    }
    const canonical = value >= 1 && value <= 3999 ? toRoman(value).text : '';
    if (canonical !== t) {
      const hint = canonical ? ` The usual way to write ${(value * scale).toLocaleString()} is ${scale > 1 ? barred(canonical) : canonical}.` : '';
      throw new RangeError(`${scale > 1 ? barred(t) : t} isn’t written the standard way.${hint}`);
    }
    return { value, parts: toRoman(value).parts.map((p) => ({ value: p.value * scale, letters: scale > 1 ? barred(p.letters) : p.letters })) };
  };
  const a = read(hi, 1000);
  const b = read(lo, 1);
  return { value: a.value * 1000 + b.value, parts: [...a.parts, ...b.parts] };
}
