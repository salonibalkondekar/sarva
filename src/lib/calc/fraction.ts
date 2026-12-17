// Exact fractions on BigInt, read from "3/4", "1 1/2", "-2 3/8", "0.125" or "0.(3)" (repeating).
import { abs, gcd } from './numtheory.ts';

export interface Frac {
  n: bigint;
  d: bigint;
}

export function frac(n: bigint, d: bigint): Frac {
  if (d === 0n) throw new RangeError('A fraction can’t have 0 at the bottom.');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}

export function readFrac(text: string): Frac | undefined {
  const s = text.trim().replace(/\s+/g, ' ').replace(/^−/, '-');
  if (!s) return undefined;
  let m = /^([-+]?)(\d+) (\d+)\/(\d+)$/.exec(s);
  if (m) {
    const whole = BigInt(m[2]);
    const f = frac(whole * BigInt(m[4]) + BigInt(m[3]), BigInt(m[4]));
    return m[1] === '-' ? { n: -f.n, d: f.d } : f;
  }
  m = /^([-+]?\d+)\s*\/\s*([-+]?\d+)$/.exec(s);
  if (m) return frac(BigInt(m[1]), BigInt(m[2]));
  m = /^([-+]?)(\d*)\.(\d*)\((\d+)\)$/.exec(s);
  if (m) {
    // 0.1(6): non-repeating part a, repeating part r
    const a = m[3];
    const r = m[4];
    const whole = BigInt(m[2] || '0');
    const num = BigInt(a + r) - BigInt(a || '0');
    const den = BigInt('9'.repeat(r.length) + '0'.repeat(a.length));
    const f = frac(whole * den + num, den);
    return m[1] === '-' ? { n: -f.n, d: f.d } : f;
  }
  m = /^([-+]?)(\d*)(?:\.(\d+))?$/.exec(s);
  if (m && (m[2] || m[3])) {
    const dec = m[3] ?? '';
    const f = frac(BigInt((m[2] || '0') + dec), 10n ** BigInt(dec.length));
    return m[1] === '-' ? { n: -f.n, d: f.d } : f;
  }
  return undefined;
}

export const add = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d);
export const div = (a: Frac, b: Frac) => {
  if (b.n === 0n) throw new RangeError('Can’t divide by zero.');
  return frac(a.n * b.d, a.d * b.n);
};

export const show = (f: Frac) => (f.d === 1n ? `${f.n}` : `${f.n}/${f.d}`).replace('-', '−');

export function mixed(f: Frac): string {
  if (f.d === 1n || abs(f.n) < f.d) return show(f);
  const w = abs(f.n) / f.d;
  const r = abs(f.n) % f.d;
  return `${f.n < 0n ? '−' : ''}${w}${r ? ` ${r}/${f.d}` : ''}`;
}

/** Decimal, marking a repeating part with brackets: 1/6 → 0.1(6). */
export function decimal(f: Frac, max = 60): string {
  const neg = f.n < 0n;
  let r = abs(f.n) % f.d;
  const whole = abs(f.n) / f.d;
  if (!r) return `${neg ? '−' : ''}${whole}`;
  const seen = new Map<bigint, number>();
  let digits = '';
  while (r && !seen.has(r) && digits.length < max) {
    seen.set(r, digits.length);
    r *= 10n;
    digits += (r / f.d).toString();
    r %= f.d;
  }
  if (r && seen.has(r)) {
    const at = seen.get(r)!;
    digits = `${digits.slice(0, at)}(${digits.slice(at)})`;
  } else if (r) digits += '…';
  return `${neg ? '−' : ''}${whole}.${digits}`;
}

/** Nearest simple fraction to a decimal (continued fractions), for "≈ 22/7" hints. */
export function approx(x: number, maxDen = 1000): Frac | undefined {
  if (!Number.isFinite(x)) return undefined;
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1;
  let v = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(v);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    if (Math.abs(x - h1 / k1) < 1e-12 * Math.max(1, Math.abs(x))) return frac(BigInt(h1), BigInt(k1));
    v = 1 / (v - a);
    if (!Number.isFinite(v)) break;
  }
  return Math.abs(x - h1 / k1) < 1e-12 * Math.max(1, Math.abs(x)) ? frac(BigInt(h1), BigInt(k1)) : undefined;
}
