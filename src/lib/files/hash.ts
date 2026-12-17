// File fingerprints that read the file in pieces, so even very large files
// never have to fit in memory at once. MD5 and SHA-1 are here for matching
// published checksums; SHA-256 is the one to trust. MD5, SHA-1, SHA-256 and CRC-32
// are written here; the longer and newer ones come from @noble/hashes (audited, MIT).
import { sha384 as nSha384, sha512 as nSha512 } from '@noble/hashes/sha2.js';
import { sha3_256 } from '@noble/hashes/sha3.js';
import { blake2b } from '@noble/hashes/blake2.js';
import { blake3 } from '@noble/hashes/blake3.js';

export type Algo = 'md5' | 'sha1' | 'sha256' | 'crc32' | 'sha384' | 'sha512' | 'sha3_256' | 'blake2b' | 'blake3';

interface Hasher {
  update(d: Uint8Array): void;
  digest(): string;
}

const hex = (words: number[], little = false) =>
  words
    .map((w) => {
      const v = little ? ((w & 0xff) << 24) | ((w & 0xff00) << 8) | ((w >>> 8) & 0xff00) | (w >>> 24) : w;
      return (v >>> 0).toString(16).padStart(8, '0');
    })
    .join('');

/** Shared 64-byte block buffering for MD5, SHA-1 and SHA-256. */
abstract class Block implements Hasher {
  private buf = new Uint8Array(64);
  private fill = 0;
  private len = 0;
  protected view = new DataView(this.buf.buffer);
  protected abstract block(v: DataView, off: number): void;
  protected abstract out(): string;
  protected little = false;

  update(d: Uint8Array) {
    this.len += d.length;
    let i = 0;
    if (this.fill) {
      const n = Math.min(64 - this.fill, d.length);
      this.buf.set(d.subarray(0, n), this.fill);
      this.fill += n;
      i = n;
      if (this.fill < 64) return;
      this.block(this.view, 0);
      this.fill = 0;
    }
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    for (; i + 64 <= d.length; i += 64) this.block(dv, i);
    if (i < d.length) {
      this.buf.set(d.subarray(i), 0);
      this.fill = d.length - i;
    }
  }

  digest() {
    const bits = this.len * 8;
    const pad = new Uint8Array(((this.fill < 56 ? 56 : 120) - this.fill) + 8);
    pad[0] = 0x80;
    const pv = new DataView(pad.buffer);
    const hi = Math.floor(bits / 2 ** 32);
    const lo = bits >>> 0;
    if (this.little) {
      pv.setUint32(pad.length - 8, lo, true);
      pv.setUint32(pad.length - 4, hi, true);
    } else {
      pv.setUint32(pad.length - 8, hi);
      pv.setUint32(pad.length - 4, lo);
    }
    this.len -= pad.length; // padding doesn't count towards the length
    this.update(pad);
    return this.out();
  }
}

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

class Sha256 extends Block {
  private h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  private w = new Uint32Array(64);
  protected block(v: DataView, off: number) {
    const w = this.w;
    for (let i = 0; i < 16; i += 1) w[i] = v.getUint32(off + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const a = w[i - 15];
      const b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = this.h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    const H = this.h;
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  protected out() {
    return hex(Array.from(this.h));
  }
}

class Sha1 extends Block {
  private h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]);
  private w = new Uint32Array(80);
  protected block(v: DataView, off: number) {
    const w = this.w;
    for (let i = 0; i < 16; i += 1) w[i] = v.getUint32(off + i * 4);
    for (let i = 16; i < 80; i += 1) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    let [a, b, c, d, e] = this.h;
    for (let i = 0; i < 80; i += 1) {
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
    }
    const H = this.h;
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e;
  }
  protected out() {
    return hex(Array.from(this.h));
  }
}

const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const KMD5 = new Uint32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));

class Md5 extends Block {
  protected little = true;
  private h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]);
  private m = new Uint32Array(16);
  protected block(v: DataView, off: number) {
    const m = this.m;
    for (let i = 0; i < 16; i += 1) m[i] = v.getUint32(off + i * 4, true);
    let [a, b, c, d] = this.h;
    for (let i = 0; i < 64; i += 1) {
      let f: number;
      let g: number;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) & 15; }
      else { f = c ^ (b | ~d); g = (7 * i) & 15; }
      const t = d;
      d = c;
      c = b;
      const x = (a + f + KMD5[i] + m[g]) | 0;
      b = (b + ((x << S[i]) | (x >>> (32 - S[i])))) | 0;
      a = t;
    }
    const H = this.h;
    H[0] += a; H[1] += b; H[2] += c; H[3] += d;
  }
  protected out() {
    return hex(Array.from(this.h), true);
  }
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

class Crc32 implements Hasher {
  private c = 0xffffffff;
  update(d: Uint8Array) {
    let c = this.c;
    for (let i = 0; i < d.length; i += 1) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
    this.c = c;
  }
  digest() {
    return ((this.c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
  }
}

interface NobleHash {
  update(d: Uint8Array): unknown;
  digest(): Uint8Array;
}
function noble(h: NobleHash): Hasher {
  return {
    update: (d) => void h.update(d),
    digest: () => Array.from(h.digest(), (x) => x.toString(16).padStart(2, '0')).join(''),
  };
}

const make = (a: Algo): Hasher => {
  switch (a) {
    case 'md5':
      return new Md5();
    case 'sha1':
      return new Sha1();
    case 'sha256':
      return new Sha256();
    case 'crc32':
      return new Crc32();
    case 'sha384':
      return noble(nSha384.create());
    case 'sha512':
      return noble(nSha512.create());
    case 'sha3_256':
      return noble(sha3_256.create());
    case 'blake2b':
      return noble(blake2b.create({ dkLen: 64 }));
    case 'blake3':
      return noble(blake3.create({}));
  }
};

export const ALGO_LABEL: Record<Algo, string> = { md5: 'MD5', sha1: 'SHA-1', sha256: 'SHA-256', crc32: 'CRC-32', sha384: 'SHA-384', sha512: 'SHA-512', sha3_256: 'SHA3-256', blake2b: 'BLAKE2b-512', blake3: 'BLAKE3' };

const CHUNK = 4 * 1024 * 1024;

/** Fingerprints of a file (or a part of one), read in 4 MB pieces. */
export async function hashBlob(blob: Blob, algos: Algo[], progress?: (done: number) => void, signal?: { cancelled: boolean }): Promise<Record<Algo, string>> {
  const hs = algos.map(make);
  for (let off = 0; off < blob.size; off += CHUNK) {
    if (signal?.cancelled) throw new Error('Stopped.');
    const piece = new Uint8Array(await blob.slice(off, off + CHUNK).arrayBuffer());
    for (const h of hs) h.update(piece);
    progress?.(Math.min(1, (off + piece.length) / blob.size));
  }
  return Object.fromEntries(algos.map((a, i) => [a, hs[i].digest()])) as Record<Algo, string>;
}

/** SHA-256 of a whole file, using the browser's fast built-in code when the file is small enough to hold. */
export async function sha256(blob: Blob, progress?: (done: number) => void): Promise<string> {
  if (blob.size <= 256 * 1024 * 1024 && globalThis.crypto?.subtle) {
    const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    progress?.(1);
    return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
  }
  return (await hashBlob(blob, ['sha256'], progress)).sha256;
}

/** Shannon entropy of a sample in bits per byte (0 = all the same, 8 = looks random). */
export function entropy(buf: Uint8Array): number {
  if (!buf.length) return 0;
  const counts = new Uint32Array(256);
  for (let i = 0; i < buf.length; i += 1) counts[buf[i]] += 1;
  let e = 0;
  for (const c of counts) if (c) {
    const p = c / buf.length;
    e -= p * Math.log2(p);
  }
  return e;
}
