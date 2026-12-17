// Hashing text or bytes with many algorithms at once, with optional HMAC keys.
import { md5, sha1, ripemd160 } from '@noble/hashes/legacy.js';
import { sha224, sha256, sha384, sha512, sha512_256 } from '@noble/hashes/sha2.js';
import { sha3_224, sha3_256, sha3_384, sha3_512, keccak_256 } from '@noble/hashes/sha3.js';
import { blake2b, blake2s } from '@noble/hashes/blake2.js';
import { blake3 } from '@noble/hashes/blake3.js';
import { hmac } from '@noble/hashes/hmac.js';
import type { CHash } from '@noble/hashes/utils.js';
import xxhash from 'xxhash-wasm';

type Noble = CHash;

export interface HashAlgo {
  id: string;
  name: string;
  family: 'Common' | 'SHA-2' | 'SHA-3' | 'BLAKE' | 'Other' | 'Checksums';
  bits: number;
  /** Not meant for security any more. */
  weak?: boolean;
  /** Takes an HMAC key. */
  keyed: boolean;
  fn?: Noble;
}

export const HASHES: HashAlgo[] = [
  { id: 'md5', name: 'MD5', family: 'Common', bits: 128, weak: true, keyed: true, fn: md5 },
  { id: 'sha1', name: 'SHA-1', family: 'Common', bits: 160, weak: true, keyed: true, fn: sha1 },
  { id: 'sha256', name: 'SHA-256', family: 'Common', bits: 256, keyed: true, fn: sha256 },
  { id: 'sha512', name: 'SHA-512', family: 'Common', bits: 512, keyed: true, fn: sha512 },
  { id: 'sha224', name: 'SHA-224', family: 'SHA-2', bits: 224, keyed: true, fn: sha224 },
  { id: 'sha384', name: 'SHA-384', family: 'SHA-2', bits: 384, keyed: true, fn: sha384 },
  { id: 'sha512_256', name: 'SHA-512/256', family: 'SHA-2', bits: 256, keyed: true, fn: sha512_256 },
  { id: 'sha3_224', name: 'SHA3-224', family: 'SHA-3', bits: 224, keyed: true, fn: sha3_224 },
  { id: 'sha3_256', name: 'SHA3-256', family: 'SHA-3', bits: 256, keyed: true, fn: sha3_256 },
  { id: 'sha3_384', name: 'SHA3-384', family: 'SHA-3', bits: 384, keyed: true, fn: sha3_384 },
  { id: 'sha3_512', name: 'SHA3-512', family: 'SHA-3', bits: 512, keyed: true, fn: sha3_512 },
  { id: 'keccak256', name: 'Keccak-256', family: 'SHA-3', bits: 256, keyed: true, fn: keccak_256 },
  { id: 'blake2b', name: 'BLAKE2b-512', family: 'BLAKE', bits: 512, keyed: true, fn: blake2b },
  { id: 'blake2s', name: 'BLAKE2s-256', family: 'BLAKE', bits: 256, keyed: true, fn: blake2s },
  { id: 'blake3', name: 'BLAKE3', family: 'BLAKE', bits: 256, keyed: false, fn: blake3 },
  { id: 'ripemd160', name: 'RIPEMD-160', family: 'Other', bits: 160, keyed: true, fn: ripemd160 },
  { id: 'crc32', name: 'CRC-32', family: 'Checksums', bits: 32, weak: true, keyed: false },
  { id: 'crc32c', name: 'CRC-32C', family: 'Checksums', bits: 32, weak: true, keyed: false },
  { id: 'adler32', name: 'Adler-32', family: 'Checksums', bits: 32, weak: true, keyed: false },
  { id: 'xxh32', name: 'xxHash32', family: 'Checksums', bits: 32, weak: true, keyed: false },
  { id: 'xxh64', name: 'xxHash64', family: 'Checksums', bits: 64, weak: true, keyed: false },
];

const table = (poly: number) =>
  new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? poly ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
const CRC32 = table(0xedb88320);
const CRC32C = table(0x82f63b78);
function crc(t: Uint32Array, b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function adler32(b: Uint8Array): number {
  let a = 1;
  let s = 0;
  for (let i = 0; i < b.length; i += 3800) {
    const end = Math.min(b.length, i + 3800);
    for (let j = i; j < end; j++) {
      a += b[j];
      s += a;
    }
    a %= 65521;
    s %= 65521;
  }
  return ((s << 16) | a) >>> 0;
}
const be32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const be64 = (n: bigint) => Uint8Array.from({ length: 8 }, (_, i) => Number((n >> BigInt((7 - i) * 8)) & 0xffn));

let xx: Awaited<ReturnType<typeof xxhash>> | undefined;
export async function ready(): Promise<void> {
  xx ??= await xxhash();
}

/** The digest bytes. HMAC when a key is given and the algorithm takes one. Call ready() once first for xxHash. */
export function digest(a: HashAlgo, data: Uint8Array, key?: Uint8Array): Uint8Array {
  if (a.fn) return key && a.keyed ? hmac(a.fn, key, data) : a.fn(data);
  switch (a.id) {
    case 'crc32':
      return be32(crc(CRC32, data));
    case 'crc32c':
      return be32(crc(CRC32C, data));
    case 'adler32':
      return be32(adler32(data));
    case 'xxh32':
      return be32(xx!.h32Raw(data, 0));
    case 'xxh64':
      return be64(xx!.h64Raw(data, 0n));
  }
  throw new Error(`Unknown hash ${a.id}`);
}

export type Out = 'hex' | 'HEX' | 'base64' | 'base64url';
export function show(b: Uint8Array, out: Out): string {
  if (out === 'hex' || out === 'HEX') {
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return out === 'HEX' ? h.toUpperCase() : h;
  }
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  const b64 = btoa(s);
  return out === 'base64url' ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

/** Bytes from text typed as UTF-8, hex or Base64. */
export function bytesOf(text: string, as: 'text' | 'hex' | 'base64'): Uint8Array {
  if (as === 'text') return new TextEncoder().encode(text);
  if (as === 'hex') {
    const h = text.replace(/^0x/i, '').replace(/[\s:,-]/g, '');
    if (h.length % 2 || /[^0-9a-f]/i.test(h)) throw new Error('That isn’t hex: use pairs of 0–9 and a–f.');
    return Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
  }
  try {
    const t = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
  } catch {
    throw new Error('That isn’t valid Base64.');
  }
}

/** Normalises a pasted digest so it can be compared with ours. */
export function sameDigest(pasted: string, b: Uint8Array): boolean {
  const p = pasted.trim().replace(/^0x/i, '').replace(/[\s:]/g, '');
  if (!p) return false;
  if (/^[0-9a-f]+$/i.test(p) && p.length === b.length * 2) return p.toLowerCase() === show(b, 'hex');
  const std = show(b, 'base64');
  return p.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '') === std.replace(/=+$/, '');
}
