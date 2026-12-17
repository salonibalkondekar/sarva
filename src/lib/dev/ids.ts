// Making and reading IDs: UUIDs (v1, v3, v4, v5, v6, v7), ULIDs, MongoDB ObjectIds, Snowflakes, Nano IDs.
import { md5, sha1 } from '@noble/hashes/legacy.js';
import { randomBytes, randomString } from '../security/random.ts';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const dashed = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;

/** 100-nanosecond intervals between 1582-10-15 (the Gregorian reform, UUID's epoch) and 1970. */
const GREGORIAN = 122192928000000000n;

function stamp(b: Uint8Array, version: number): string {
  b[6] = (b[6] & 0x0f) | (version << 4);
  b[8] = (b[8] & 0x3f) | 0x80;
  return dashed(hex(b));
}

export function uuidV4(): string {
  return stamp(randomBytes(16), 4);
}

let lastV7 = 0;
let seqV7 = 0;
/** Time-ordered: 48 bits of Unix milliseconds, then random. IDs made in the same millisecond still sort in order. */
export function uuidV7(ms = Date.now()): string {
  const b = randomBytes(16);
  if (ms <= lastV7) {
    seqV7 = (seqV7 + 1) & 0xfff;
    if (seqV7 === 0) lastV7++;
    ms = lastV7;
  } else {
    lastV7 = ms;
    seqV7 = ((b[6] & 0x07) << 8) | b[7];
  }
  let t = ms;
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256;
    t = Math.floor(t / 256);
  }
  b[6] = (seqV7 >> 8) & 0x0f;
  b[7] = seqV7 & 0xff;
  return stamp(b, 7);
}

let lastTicks = 0n;
/** 60-bit count of 100 ns since 1582, a random clock sequence and a random node (with the multicast bit set, as RFC 9562 asks). */
function ticksNow(): bigint {
  let t = BigInt(Date.now()) * 10000n + GREGORIAN;
  if (t <= lastTicks) t = lastTicks + 1n;
  lastTicks = t;
  return t;
}
const clockNode = () => {
  const r = randomBytes(8);
  r[2] |= 0x01;
  return r;
};

export function uuidV1(): string {
  const t = ticksNow();
  const b = new Uint8Array(16);
  const low = Number(t & 0xffffffffn);
  const mid = Number((t >> 32n) & 0xffffn);
  const high = Number((t >> 48n) & 0x0fffn);
  b.set([low >>> 24, (low >>> 16) & 255, (low >>> 8) & 255, low & 255, mid >> 8, mid & 255, high >> 8, high & 255], 0);
  b.set(clockNode(), 8);
  return stamp(b, 1);
}

/** Like v1 but with the time's high bits first, so it sorts by time. */
export function uuidV6(): string {
  const t = ticksNow();
  const b = new Uint8Array(16);
  const top = t >> 12n;
  for (let i = 5; i >= 0; i--) b[5 - i] = Number((top >> BigInt(i * 8)) & 0xffn);
  const low = Number(t & 0xfffn);
  b[6] = low >> 8;
  b[7] = low & 255;
  b.set(clockNode(), 8);
  return stamp(b, 6);
}

export const NAMESPACES = {
  dns: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  url: '6ba7b811-9dad-11d1-80b4-00c04fd430c8',
  oid: '6ba7b812-9dad-11d1-80b4-00c04fd430c8',
  x500: '6ba7b814-9dad-11d1-80b4-00c04fd430c8',
} as const;

export function uuidBytes(u: string): Uint8Array | undefined {
  const h = u.trim().replace(/^urn:uuid:/i, '').replace(/^\{|\}$/g, '').replace(/-/g, '');
  if (!/^[0-9a-f]{32}$/i.test(h)) return undefined;
  return Uint8Array.from(h.match(/../g)!, (x) => parseInt(x, 16));
}

/** Name-based: the same namespace and name always give the same UUID. v5 uses SHA-1, v3 MD5. */
export function uuidNamed(version: 3 | 5, namespace: string, name: string): string {
  const ns = uuidBytes(namespace);
  if (!ns) throw new Error('The namespace must be a UUID.');
  const data = new Uint8Array([...ns, ...new TextEncoder().encode(name)]);
  const h = version === 5 ? sha1(data) : md5(data);
  return stamp(h.slice(0, 16), version);
}

export type UuidStyle = { upper: boolean; hyphens: boolean; wrap: 'none' | 'braces' | 'urn' | 'quotes' };
export function styleUuid(u: string, s: UuidStyle): string {
  let t = s.hyphens ? u : u.replace(/-/g, '');
  if (s.upper) t = t.toUpperCase();
  return s.wrap === 'braces' ? `{${t}}` : s.wrap === 'urn' ? `urn:uuid:${t}` : s.wrap === 'quotes' ? `"${t}"` : t;
}

export interface UuidInfo {
  canonical: string;
  version: number;
  variant: string;
  kind: string;
  ms?: number;
  /** Extra time precision past the millisecond, for v1/v6. */
  sub?: string;
  clockSeq?: number;
  node?: string;
  nodeRandom?: boolean;
  /** Bits of randomness the version carries. */
  randomBits?: number;
}

const KIND: Record<number, string> = {
  1: 'time and node (v1)',
  2: 'DCE security (v2)',
  3: 'name-based, MD5 (v3)',
  4: 'random (v4)',
  5: 'name-based, SHA-1 (v5)',
  6: 'reordered time (v6)',
  7: 'Unix time, sortable (v7)',
  8: 'custom (v8)',
};

export function inspectUuid(text: string): UuidInfo | undefined {
  const b = uuidBytes(text);
  if (!b) return undefined;
  const h = hex(b);
  const canonical = dashed(h);
  if (/^0+$/.test(h)) return { canonical, version: 0, variant: '—', kind: 'the nil UUID (all zeros)' };
  if (/^f+$/i.test(h)) return { canonical, version: 15, variant: '—', kind: 'the max UUID (all ones)' };
  const version = b[6] >> 4;
  const v = b[8] >> 4;
  const variant = v < 8 ? 'NCS (old)' : v < 12 ? 'RFC 9562' : v < 14 ? 'Microsoft (old)' : 'reserved';
  const info: UuidInfo = { canonical, version, variant, kind: variant === 'RFC 9562' ? (KIND[version] ?? `unknown version ${version}`) : `${variant} variant` };
  if (variant !== 'RFC 9562') return info;
  const big = (s: string) => BigInt(`0x${s}`);
  if (version === 1 || version === 6) {
    const ticks = version === 1 ? (big(h.slice(13, 16)) << 48n) | (big(h.slice(8, 12)) << 32n) | big(h.slice(0, 8)) : (big(h.slice(0, 12)) << 12n) | big(h.slice(13, 16));
    const since = ticks - GREGORIAN;
    info.ms = Number(since / 10000n);
    info.sub = String(((since % 10000n) + 10000n) % 10000n).padStart(4, '0');
    info.clockSeq = ((b[8] & 0x3f) << 8) | b[9];
    info.node = h.slice(20).match(/../g)!.join(':');
    info.nodeRandom = (b[10] & 1) === 1;
  } else if (version === 7) {
    info.ms = Number(big(h.slice(0, 12)));
    info.randomBits = 74;
  } else if (version === 4) info.randomBits = 122;
  return info;
}

// ---- ULID: 48-bit milliseconds + 80 random bits, in Crockford base32 (26 characters)

const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function ulid(ms = Date.now()): string {
  let t = '';
  let n = ms;
  for (let i = 0; i < 10; i++) {
    t = CROCK[n % 32] + t;
    n = Math.floor(n / 32);
  }
  return t + randomString(CROCK, 16);
}
export function ulidTime(s: string): number | undefined {
  const t = s.trim().toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(t)) return undefined;
  let ms = 0;
  for (const c of t.slice(0, 10)) ms = ms * 32 + CROCK.indexOf(c);
  return ms;
}

// ---- MongoDB ObjectId: 4 bytes of Unix seconds, then 5 random and a 3-byte counter
export function objectIdTime(s: string): number | undefined {
  const t = s.trim().replace(/^ObjectId\(["']?|["']?\)$/g, '');
  return /^[0-9a-f]{24}$/i.test(t) ? parseInt(t.slice(0, 8), 16) * 1000 : undefined;
}

// ---- Snowflakes: 64-bit IDs whose top 42 bits are milliseconds since a service's own epoch
export const SNOWFLAKE_EPOCHS = { twitter: 1288834974657, discord: 1420070400000 } as const;
export function snowflake(s: string, epoch: number): { ms: number; worker: number; process: number; seq: number } | undefined {
  const t = s.trim();
  if (!/^\d{15,20}$/.test(t)) return undefined;
  const n = BigInt(t);
  if (n >= 1n << 64n) return undefined;
  return { ms: Number(n >> 22n) + epoch, worker: Number((n >> 17n) & 31n), process: Number((n >> 12n) & 31n), seq: Number(n & 4095n) };
}

// ---- Nano ID

export const NANO_ALPHABETS = {
  url: { name: 'URL-safe', chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-' },
  alnum: { name: 'Letters + digits', chars: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' },
  lower: { name: 'a–z + digits', chars: '0123456789abcdefghijklmnopqrstuvwxyz' },
  clear: { name: 'No look-alikes', chars: '346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz' },
  hex: { name: 'Hex', chars: '0123456789abcdef' },
  digits: { name: 'Digits', chars: '0123456789' },
} as const;

export function nanoId(chars: string, size: number): string {
  return randomString(chars, size);
}

/**
 * How long, making `perHour` IDs an hour, until there is a 1% chance two have been the same.
 * Birthday bound: n ≈ √(2·N·ln(1/(1−p))) for N possible IDs.
 */
export function collisionHours(alphabet: number, size: number, perHour: number): { ids: number; hours: number } {
  const lnN = size * Math.log(alphabet);
  const ids = Math.exp(0.5 * (Math.log(2) + lnN + Math.log(-Math.log(0.99))));
  return { ids, hours: ids / perHour };
}

/** Bits of randomness in one ID. */
export const idBits = (alphabet: number, size: number) => size * Math.log2(alphabet);
