// Whole-number maths on BigInt: primes, factors, GCD and LCM, big factorials and powers.

export const abs = (a: bigint) => (a < 0n ? -a : a);

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export const lcm = (a: bigint, b: bigint) => (a === 0n || b === 0n ? 0n : abs(a / gcd(a, b)) * abs(b));

export function modPow(b: bigint, e: bigint, m: bigint): bigint {
  if (m === 1n) return 0n;
  let r = 1n;
  b = ((b % m) + m) % m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    e >>= 1n;
    b = (b * b) % m;
  }
  return r;
}

const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

/**
 * Miller–Rabin with the first 12 primes as bases: proven correct for every n below 3.3 × 10²⁴,
 * and wrong for larger n with odds far below one in a trillion.
 */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  let d = n - 1n;
  let s = 0;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  outer: for (const a of SMALL) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 1; i < s; i++) {
      x = (x * x) % n;
      if (x === n - 1n) continue outer;
    }
    return false;
  }
  return true;
}

export const PROVEN_LIMIT = 3317044064679887385961981n;

function rho(n: bigint): bigint {
  if (n % 2n === 0n) return 2n;
  for (let c = 1n; ; c++) {
    let x = 2n;
    let y = 2n;
    let d = 1n;
    const f = (v: bigint) => (v * v + c) % n;
    while (d === 1n) {
      x = f(x);
      y = f(f(y));
      d = gcd(x > y ? x - y : y - x, n);
    }
    if (d !== n) return d;
  }
}

/** Prime factors with powers, smallest first. Gives up (returns null) if it takes too long. */
export function factorize(n: bigint, budgetMs = 1500): [bigint, number][] | null {
  n = abs(n);
  if (n < 2n) return [];
  const t0 = Date.now();
  const found = new Map<bigint, number>();
  const add = (p: bigint) => found.set(p, (found.get(p) ?? 0) + 1);
  for (let p = 2n; p < 1000n && p * p <= n; p += p === 2n ? 1n : 2n) {
    while (n % p === 0n) {
      add(p);
      n /= p;
    }
  }
  const stack = n > 1n ? [n] : [];
  while (stack.length) {
    if (Date.now() - t0 > budgetMs) return null;
    const m = stack.pop()!;
    if (m === 1n) continue;
    if (isPrime(m)) {
      add(m);
      continue;
    }
    const d = rho(m);
    stack.push(d, m / d);
  }
  return [...found.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export function divisors(f: [bigint, number][], limit = 2000): bigint[] | null {
  let count = 1;
  for (const [, e] of f) count *= e + 1;
  if (count > limit) return null;
  let out = [1n];
  for (const [p, e] of f) {
    const next: bigint[] = [];
    for (const d of out) {
      let pk = 1n;
      for (let i = 0; i <= e; i++) {
        next.push(d * pk);
        pk *= p;
      }
    }
    out = next;
  }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export const divisorCount = (f: [bigint, number][]) => f.reduce((a, [, e]) => a * (e + 1), 1);

export function nextPrime(n: bigint): bigint {
  let c = n < 2n ? 2n : n + 1n;
  if (c > 2n && c % 2n === 0n) c++;
  while (!isPrime(c)) c += c === 2n ? 1n : 2n;
  return c;
}

export function prevPrime(n: bigint): bigint | null {
  if (n <= 2n) return null;
  let c = n - 1n;
  if (c > 2n && c % 2n === 0n) c--;
  while (c >= 2n && !isPrime(c)) c -= c === 3n ? 1n : 2n;
  return c >= 2n ? c : null;
}

/** n! exactly, by splitting the product (fast enough for n in the tens of thousands). */
export function factorial(n: number): bigint {
  const prod = (a: number, b: number): bigint => {
    if (b - a < 16) {
      let r = 1n;
      for (let i = a; i <= b; i++) r *= BigInt(i);
      return r;
    }
    const m = (a + b) >> 1;
    return prod(a, m) * prod(m + 1, b);
  };
  return n < 2 ? 1n : prod(2, n);
}

export function doubleFactorial(n: number): bigint {
  let r = 1n;
  for (let i = n; i > 1; i -= 2) r *= BigInt(i);
  return r;
}

/** Trailing zeros of n! (Legendre). */
export function factorialZeros(n: number): number {
  let z = 0;
  for (let p = 5; p <= n; p *= 5) z += Math.floor(n / p);
  return z;
}

/** "1.2345 × 10^678" for a huge integer. */
export function bigSci(v: bigint, digits = 6): { mant: string; exp: number } {
  const s = abs(v).toString();
  const m = `${s[0]}${s.length > 1 ? '.' : ''}${s.slice(1, digits)}`.replace(/\.?0+$/, '') || '0';
  return { mant: (v < 0n ? '−' : '') + m, exp: s.length - 1 };
}

export function readBig(text: string): bigint | undefined {
  const s = text.trim().replace(/[,\s_]/g, '').replace(/^−/, '-');
  if (!/^[-+]?\d+$/.test(s)) {
    const e = /^([-+]?\d+)e(\d+)$/i.exec(s);
    if (e && Number(e[2]) < 5000) return BigInt(e[1]) * 10n ** BigInt(e[2]);
    return undefined;
  }
  return BigInt(s);
}

export const groupBig = (v: bigint) => v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',').replace('-', '−');
