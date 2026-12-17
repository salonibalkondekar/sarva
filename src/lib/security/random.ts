// Secure random values from the browser's crypto source.
// Every pick is unbiased: values that would favour some choices are thrown away
// and drawn again (rejection sampling), never folded in with a plain modulo.

const POOL = 1024;
let pool = new Uint32Array(0);
let at = 0;

function next32(): number {
  if (at >= pool.length) {
    pool = new Uint32Array(POOL);
    crypto.getRandomValues(pool);
    at = 0;
  }
  return pool[at++];
}

/** A whole number from 0 to n − 1, each equally likely. */
export function randBelow(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError('randBelow needs 1 to 2^32');
  if (n === 1) return 0;
  const limit = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const v = next32();
    if (v < limit) return v % n;
  }
}

export function pickFrom<T>(list: ArrayLike<T>): T {
  return list[randBelow(list.length)];
}

/** A string of `length` characters, each picked from `chars`. */
export function randomString(chars: string, length: number): string {
  const set = [...chars];
  let s = '';
  for (let i = 0; i < length; i++) s += set[randBelow(set.length)];
  return s;
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536)));
  return b;
}

/** Shuffles in place (Fisher–Yates). */
export function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randBelow(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Encodings ───────────────────────────────────────────────────────────

export function toHex(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += x.toString(16).padStart(2, '0');
  return s;
}

export function toBase64(b: Uint8Array, opts: { url?: boolean; pad?: boolean } = {}): string {
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  let s = btoa(bin);
  if (opts.url) s = s.replace(/\+/g, '-').replace(/\//g, '_');
  if (opts.pad === false || (opts.url && opts.pad !== true)) s = s.replace(/=+$/, '');
  return s;
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function toBase32(b: Uint8Array, pad = false): string {
  let bits = 0;
  let val = 0;
  let s = '';
  for (const x of b) {
    val = (val << 8) | x;
    bits += 8;
    while (bits >= 5) {
      s += B32[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) s += B32[(val << (5 - bits)) & 31];
  if (pad) while (s.length % 8) s += '=';
  return s;
}

export function fromBase32(s: string): Uint8Array<ArrayBuffer> {
  const clean = s.toUpperCase().replace(/[\s=-]/g, '');
  const out: number[] = [];
  let bits = 0;
  let val = 0;
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error(`"${c}" is not a base32 letter. Only A–Z and 2–7 are used.`);
    val = (val << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

// ── Strength ────────────────────────────────────────────────────────────

/** log2 of a positive BigInt, accurate to a tiny fraction of a bit. */
export function log2Big(n: bigint): number {
  if (n <= 0n) return 0;
  const len = n.toString(2).length;
  if (len <= 52) return Math.log2(Number(n));
  const top = Number(n >> BigInt(len - 52));
  return Math.log2(top) + (len - 52);
}

/**
 * Number of strings of `length` from the union of `sets` that use every set at least once
 * (inclusion–exclusion). Sets must not overlap.
 */
export function countWithEach(sizes: number[], length: number): bigint {
  const L = BigInt(length);
  let total = 0n;
  const k = sizes.length;
  for (let mask = 0; mask < 1 << k; mask++) {
    let left = 0;
    let off = 0;
    for (let i = 0; i < k; i++) {
      if (mask & (1 << i)) off++;
      else left += sizes[i];
    }
    const term = BigInt(left) ** L;
    total += off % 2 ? -term : term;
  }
  return total < 0n ? 0n : total;
}

export interface Strength {
  bits: number;
  /** 0 = very weak … 4 = very strong. */
  level: 0 | 1 | 2 | 3 | 4;
  word: string;
  /** Time to try half of all possibilities at the given guess rate, in words. */
  crack: string;
}

const YEAR = 365.25 * 24 * 3600;
function spanWords(sec: number): string {
  if (sec < 1) return 'less than a second';
  const units: [number, string][] = [
    [YEAR * 1e9, 'billion years'],
    [YEAR * 1e6, 'million years'],
    [YEAR * 1e3, 'thousand years'],
    [YEAR, 'year'],
    [YEAR / 12, 'month'],
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ];
  if (sec > YEAR * 1.4e10 * 1000) return 'far longer than the age of the universe';
  for (const [u, name] of units) {
    if (sec >= u) {
      const v = sec / u;
      const n = v >= 100 ? Math.round(v).toLocaleString('en') : v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
      const plural = !/years$/.test(name) && n !== '1' ? 's' : '';
      return `about ${n} ${name}${plural}`;
    }
  }
  return 'less than a second';
}

/** Guesses per second for an attacker with a fast offline setup (a rack of graphics cards against a fast hash). */
export const GUESS_RATE = 1e11;

export function strength(bits: number): Strength {
  const level = (bits < 36 ? 0 : bits < 50 ? 1 : bits < 64 ? 2 : bits < 80 ? 3 : 4) as Strength['level'];
  const word = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][level];
  const sec = 2 ** (bits - 1) / GUESS_RATE;
  return { bits, level, word, crack: spanWords(sec) };
}
