// Fair random numbers. By default from the browser's crypto source; with a seed, a repeatable sequence instead.

export interface Rng {
  /** A float in [0, 1). */
  next(): number;
  /** A whole number from min to max, both included, with no bias. */
  int(min: number, max: number): number;
}

function u32Secure(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

/** Text → four 32-bit numbers (cyrb128), to start a seeded generator. */
function hashSeed(s: string): [number, number, number, number] {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < s.length; i++) {
    const k = s.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

/** sfc32: small, fast and good enough for games and draws (not for secrets). */
function sfc32(a: number, b: number, c: number, d: number): () => number {
  return () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
}

export function makeRng(seed?: string): Rng {
  let u32: () => number = u32Secure;
  if (seed && seed.trim()) {
    const g = sfc32(...hashSeed(seed.trim()));
    for (let i = 0; i < 15; i++) g();
    u32 = g;
  }
  // 53 random bits for floats and wide ranges.
  const u53 = () => (u32() >>> 5) * 67108864 + (u32() >>> 6);
  return {
    next: () => u53() / 9007199254740992,
    int(min, max) {
      const span = max - min + 1;
      if (span <= 0 || !Number.isFinite(span)) return min;
      if (span <= 2 ** 32) {
        // Rejection sampling: drop the top slice that would make some results likelier.
        const limit = 2 ** 32 - (2 ** 32 % span);
        let x = u32();
        while (x >= limit) x = u32();
        return min + (x % span);
      }
      const limit = 2 ** 53 - (2 ** 53 % span);
      let x = u53();
      while (x >= limit) x = u53();
      return min + (x % span);
    },
  };
}

/** Fisher–Yates shuffle (a copy). */
export function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** n different whole numbers from min to max (n must fit). Uses a sparse shuffle so huge ranges stay quick. */
export function uniqueInts(min: number, max: number, n: number, rng: Rng): number[] {
  const swaps = new Map<number, number>();
  const out: number[] = [];
  const span = max - min + 1;
  for (let i = 0; i < n; i++) {
    const j = rng.int(i, span - 1);
    const vi = swaps.get(i) ?? i;
    const vj = swaps.get(j) ?? j;
    swaps.set(j, vi);
    out.push(min + vj);
  }
  return out;
}
