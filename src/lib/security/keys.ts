// Key pairs made on this device: Ed25519, X25519, ECDSA and RSA, written as PEM, JWK and OpenSSH.
// RSA and ECDSA come from the browser's WebCrypto; Ed25519 and X25519 from @noble/curves (audited).
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { sha512 } from '@noble/hashes/sha2.js';
import { PI_HEX } from './blowfish-pi.ts';
import { randomBytes, toBase64 } from './random.ts';

// ── Bytes ────────────────────────────────────────────────────────────────

const enc = new TextEncoder();
function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const b64 = (b: Uint8Array) => toBase64(b);

export function pem(label: string, der: Uint8Array): string {
  return `-----BEGIN ${label}-----\n${b64(der).match(/.{1,64}/g)!.join('\n')}\n-----END ${label}-----\n`;
}

// ── DER (just what keys need) ─────────────────────────────────────────────

function derLen(n: number): Uint8Array {
  if (n < 128) return new Uint8Array([n]);
  const bytes: number[] = [];
  while (n > 0) {
    bytes.unshift(n & 255);
    n = Math.floor(n / 256);
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}
const tlv = (tag: number, body: Uint8Array) => concat(new Uint8Array([tag]), derLen(body.length), body);
const seq = (...items: Uint8Array[]) => tlv(0x30, concat(...items));
function derInt(b: Uint8Array): Uint8Array {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  const v = b.subarray(i);
  return tlv(0x02, v[0] & 0x80 ? concat(new Uint8Array([0]), v) : v);
}

interface Node {
  tag: number;
  body: Uint8Array;
}
function derRead(b: Uint8Array, at = 0): { node: Node; next: number } {
  const tag = b[at];
  let len = b[at + 1];
  let off = at + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[off + i];
    off += n;
  }
  return { node: { tag, body: b.subarray(off, off + len) }, next: off + len };
}
function derChildren(body: Uint8Array): Node[] {
  const out: Node[] = [];
  for (let at = 0; at < body.length; ) {
    const r = derRead(body, at);
    out.push(r.node);
    at = r.next;
  }
  return out;
}

/** The PKCS#1 RSAPrivateKey inside a PKCS#8 wrapper ("BEGIN RSA PRIVATE KEY"). */
export function pkcs8ToPkcs1(pkcs8: Uint8Array): Uint8Array {
  const [, , octets] = derChildren(derRead(pkcs8).node.body);
  return octets.body;
}
/** The PKCS#1 RSAPublicKey inside an SPKI wrapper ("BEGIN RSA PUBLIC KEY"). */
export function spkiToPkcs1(spki: Uint8Array): Uint8Array {
  const [, bits] = derChildren(derRead(spki).node.body);
  return bits.body.subarray(1);
}

// Fixed wrappers for the 32-byte Edwards/Montgomery keys (RFC 8410).
const ED_PKCS8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);
const ED_SPKI = new Uint8Array([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00]);
const X_PKCS8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20]);
const X_SPKI = new Uint8Array([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x03, 0x21, 0x00]);

// ── Key pairs ─────────────────────────────────────────────────────────────

export type KeyType = 'ed25519' | 'x25519' | 'p256' | 'p384' | 'p521' | 'rsa2048' | 'rsa3072' | 'rsa4096';

export interface KeyPair {
  type: KeyType;
  /** PKCS#8 private key and SPKI public key, DER. */
  pkcs8: Uint8Array;
  spki: Uint8Array;
  jwkPrivate: JsonWebKey;
  jwkPublic: JsonWebKey;
  /** Raw fields for OpenSSH. */
  raw: { seed?: Uint8Array; pub?: Uint8Array; point?: Uint8Array; d?: Uint8Array; n?: Uint8Array; e?: Uint8Array; pd?: Uint8Array; p?: Uint8Array; q?: Uint8Array; qi?: Uint8Array };
}

const CURVE: Record<'p256' | 'p384' | 'p521', { name: string; ssh: string; hash: string; bits: number }> = {
  p256: { name: 'P-256', ssh: 'nistp256', hash: 'SHA-256', bits: 256 },
  p384: { name: 'P-384', ssh: 'nistp384', hash: 'SHA-384', bits: 384 },
  p521: { name: 'P-521', ssh: 'nistp521', hash: 'SHA-512', bits: 521 },
};

export function keyBits(t: KeyType): number {
  return t === 'ed25519' || t === 'x25519' ? 256 : t.startsWith('rsa') ? Number(t.slice(3)) : CURVE[t as 'p256'].bits;
}

export async function makeKeyPair(type: KeyType, usage: 'sign' | 'encrypt' = 'sign'): Promise<KeyPair> {
  if (type === 'ed25519' || type === 'x25519') {
    const lib = type === 'ed25519' ? ed25519 : x25519;
    const seed = lib.utils.randomSecretKey();
    const pub = lib.getPublicKey(seed);
    const crv = type === 'ed25519' ? 'Ed25519' : 'X25519';
    const x = toBase64(pub, { url: true });
    return {
      type,
      pkcs8: concat(type === 'ed25519' ? ED_PKCS8 : X_PKCS8, seed),
      spki: concat(type === 'ed25519' ? ED_SPKI : X_SPKI, pub),
      jwkPrivate: { kty: 'OKP', crv, x, d: toBase64(seed, { url: true }) },
      jwkPublic: { kty: 'OKP', crv, x },
      raw: { seed, pub },
    };
  }
  let alg: RsaHashedKeyGenParams | EcKeyGenParams;
  let uses: KeyUsage[];
  if (type.startsWith('rsa')) {
    alg = { name: usage === 'encrypt' ? 'RSA-OAEP' : 'RSASSA-PKCS1-v1_5', modulusLength: Number(type.slice(3)), publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
    uses = usage === 'encrypt' ? ['encrypt', 'decrypt'] : ['sign', 'verify'];
  } else {
    const c = CURVE[type as 'p256'];
    alg = usage === 'encrypt' ? { name: 'ECDH', namedCurve: c.name } : { name: 'ECDSA', namedCurve: c.name };
    uses = usage === 'encrypt' ? ['deriveBits'] : ['sign', 'verify'];
  }
  const kp = (await crypto.subtle.generateKey(alg, true, uses)) as CryptoKeyPair;
  const [pkcs8, spki, jwkPrivate, jwkPublic] = await Promise.all([
    crypto.subtle.exportKey('pkcs8', kp.privateKey).then((b) => new Uint8Array(b)),
    crypto.subtle.exportKey('spki', kp.publicKey).then((b) => new Uint8Array(b)),
    crypto.subtle.exportKey('jwk', kp.privateKey),
    crypto.subtle.exportKey('jwk', kp.publicKey),
  ]);
  delete jwkPrivate.key_ops;
  delete jwkPublic.key_ops;
  delete jwkPrivate.ext;
  delete jwkPublic.ext;
  const raw: KeyPair['raw'] = {};
  if (type.startsWith('rsa')) {
    for (const k of ['n', 'e', 'd', 'p', 'q', 'qi'] as const) raw[k === 'd' ? 'pd' : k] = fromB64url(jwkPrivate[k]!);
  } else {
    raw.point = concat(new Uint8Array([4]), fromB64url(jwkPublic.x!), fromB64url(jwkPublic.y!));
    raw.d = fromB64url(jwkPrivate.d!);
  }
  return { type, pkcs8, spki, jwkPrivate, jwkPublic, raw };
}

export function pemPrivate(k: KeyPair, pkcs1 = false): string {
  return pkcs1 && k.type.startsWith('rsa') ? pem('RSA PRIVATE KEY', pkcs8ToPkcs1(k.pkcs8)) : pem('PRIVATE KEY', k.pkcs8);
}
export function pemPublic(k: KeyPair, pkcs1 = false): string {
  return pkcs1 && k.type.startsWith('rsa') ? pem('RSA PUBLIC KEY', spkiToPkcs1(k.spki)) : pem('PUBLIC KEY', k.spki);
}

// ── OpenSSH ───────────────────────────────────────────────────────────────

const u32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const sshStr = (b: Uint8Array | string) => {
  const v = typeof b === 'string' ? enc.encode(b) : b;
  return concat(u32(v.length), v);
};
function mpint(b: Uint8Array): Uint8Array {
  let i = 0;
  while (i < b.length && b[i] === 0) i++;
  const v = b.subarray(i);
  return sshStr(v.length && v[0] & 0x80 ? concat(new Uint8Array([0]), v) : v);
}

export function sshTypeName(t: KeyType): string {
  return t === 'ed25519' ? 'ssh-ed25519' : t.startsWith('rsa') ? 'ssh-rsa' : `ecdsa-sha2-${CURVE[t as 'p256'].ssh}`;
}

function sshPublicBlob(k: KeyPair): Uint8Array {
  if (k.type === 'ed25519') return concat(sshStr('ssh-ed25519'), sshStr(k.raw.pub!));
  if (k.type.startsWith('rsa')) return concat(sshStr('ssh-rsa'), mpint(k.raw.e!), mpint(k.raw.n!));
  if (k.type === 'x25519') throw new Error('X25519 keys are for agreeing on secrets, not for SSH.');
  const c = CURVE[k.type as 'p256'];
  return concat(sshStr(`ecdsa-sha2-${c.ssh}`), sshStr(c.ssh), sshStr(k.raw.point!));
}

export function sshPublic(k: KeyPair, comment = ''): string {
  return `${sshTypeName(k.type)} ${b64(sshPublicBlob(k))}${comment ? ` ${comment}` : ''}`;
}

export async function sshFingerprint(k: KeyPair): Promise<{ text: string; digest: Uint8Array }> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', sshPublicBlob(k) as Uint8Array<ArrayBuffer>));
  return { text: `SHA256:${toBase64(digest, { pad: false })}`, digest };
}

/** The "randomart" picture ssh-keygen draws for a fingerprint (OpenSSH's drunken-bishop walk). */
export function randomart(digest: Uint8Array, k: KeyType): string {
  const W = 17;
  const H = 9;
  const aug = ' .o+=*BOX@%&#/^SE';
  const len = aug.length - 1;
  const field = Array.from({ length: W }, () => new Array<number>(H).fill(0));
  let x = W >> 1;
  let y = H >> 1;
  for (const byte of digest) {
    let input = byte;
    for (let b = 0; b < 4; b++) {
      x += input & 1 ? 1 : -1;
      y += input & 2 ? 1 : -1;
      x = Math.min(Math.max(x, 0), W - 1);
      y = Math.min(Math.max(y, 0), H - 1);
      if (field[x][y] < len - 2) field[x][y]++;
      input >>= 2;
    }
  }
  field[W >> 1][H >> 1] = len - 1;
  field[x][y] = len;
  const border = (label: string) => {
    const left = (W - label.length) >> 1;
    return `+${'-'.repeat(left)}${label}${'-'.repeat(W - left - label.length)}+`;
  };
  const kind = k === 'ed25519' ? 'ED25519' : k.startsWith('rsa') ? 'RSA' : 'ECDSA';
  const rows: string[] = [border(`[${kind} ${keyBits(k)}]`)];
  for (let r = 0; r < H; r++) {
    let line = '|';
    for (let c = 0; c < W; c++) line += aug[Math.min(field[c][r], len)];
    rows.push(`${line}|`);
  }
  rows.push(border('[SHA256]'));
  return rows.join('\n');
}

// bcrypt_pbkdf (as in OpenBSD and OpenSSH), for passphrase-protected OpenSSH keys.
class Blowfish {
  P = new Uint32Array(18);
  S = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  constructor() {
    for (let i = 0; i < 18; i++) this.P[i] = parseInt(PI_HEX.slice(i * 8, i * 8 + 8), 16);
    for (let s = 0; s < 4; s++) for (let i = 0; i < 256; i++) this.S[s][i] = parseInt(PI_HEX.slice((18 + s * 256 + i) * 8, (18 + s * 256 + i) * 8 + 8), 16);
  }
  private f(x: number) {
    const S = this.S;
    return (((S[0][x >>> 24] + S[1][(x >>> 16) & 255]) ^ S[2][(x >>> 8) & 255]) + S[3][x & 255]) >>> 0;
  }
  encipher(lr: Uint32Array, i = 0) {
    let l = lr[i];
    let r = lr[i + 1];
    const P = this.P;
    l ^= P[0];
    for (let k = 1; k <= 16; k += 2) {
      r ^= this.f(l) ^ P[k];
      l ^= this.f(r) ^ P[k + 1];
    }
    r ^= P[17];
    lr[i] = r >>> 0;
    lr[i + 1] = l >>> 0;
  }
  private static word(data: Uint8Array, pos: { j: number }) {
    let w = 0;
    for (let i = 0; i < 4; i++) {
      w = ((w << 8) | data[pos.j]) >>> 0;
      pos.j = (pos.j + 1) % data.length;
    }
    return w;
  }
  expand(data: Uint8Array | null, key: Uint8Array) {
    const pk = { j: 0 };
    for (let i = 0; i < 18; i++) this.P[i] ^= Blowfish.word(key, pk);
    const lr = new Uint32Array(2);
    const pd = { j: 0 };
    const step = () => {
      if (data) {
        lr[0] ^= Blowfish.word(data, pd);
        lr[1] ^= Blowfish.word(data, pd);
      }
      this.encipher(lr);
    };
    for (let i = 0; i < 18; i += 2) {
      step();
      this.P[i] = lr[0];
      this.P[i + 1] = lr[1];
    }
    for (let s = 0; s < 4; s++)
      for (let i = 0; i < 256; i += 2) {
        step();
        this.S[s][i] = lr[0];
        this.S[s][i + 1] = lr[1];
      }
  }
}

function bcryptHash(sha2pass: Uint8Array, sha2salt: Uint8Array): Uint8Array {
  const bf = new Blowfish();
  bf.expand(sha2salt, sha2pass);
  for (let i = 0; i < 64; i++) {
    bf.expand(null, sha2salt);
    bf.expand(null, sha2pass);
  }
  const magic = enc.encode('OxychromaticBlowfishSwatDynamite');
  const cdata = new Uint32Array(8);
  for (let i = 0; i < 8; i++) cdata[i] = ((magic[i * 4] << 24) | (magic[i * 4 + 1] << 16) | (magic[i * 4 + 2] << 8) | magic[i * 4 + 3]) >>> 0;
  for (let i = 0; i < 64; i++) for (let j = 0; j < 8; j += 2) bf.encipher(cdata, j);
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    out[i * 4 + 3] = cdata[i] >>> 24;
    out[i * 4 + 2] = (cdata[i] >>> 16) & 255;
    out[i * 4 + 1] = (cdata[i] >>> 8) & 255;
    out[i * 4] = cdata[i] & 255;
  }
  return out;
}

export function bcryptPbkdf(pass: Uint8Array, salt: Uint8Array, keylen: number, rounds: number): Uint8Array {
  const out = new Uint8Array(keylen);
  const sha2pass = sha512(pass);
  const stride = Math.ceil(keylen / 32);
  let amt = Math.ceil(keylen / stride);
  let left = keylen;
  for (let count = 1; left > 0; count++) {
    let sha2salt = sha512(concat(salt, u32(count)));
    let tmp = bcryptHash(sha2pass, sha2salt);
    const acc = tmp.slice();
    for (let i = 1; i < rounds; i++) {
      sha2salt = sha512(tmp);
      tmp = bcryptHash(sha2pass, sha2salt);
      for (let j = 0; j < 32; j++) acc[j] ^= tmp[j];
    }
    amt = Math.min(amt, left);
    let i = 0;
    for (; i < amt; i++) {
      const dest = i * stride + (count - 1);
      if (dest >= keylen) break;
      out[dest] = acc[i];
    }
    left -= i;
  }
  return out;
}

/** The private key in OpenSSH's own format, optionally locked with a passphrase (bcrypt + AES-256-CTR, as ssh-keygen does). */
export async function sshPrivate(k: KeyPair, comment = '', passphrase = '', rounds = 16): Promise<string> {
  const pubBlob = sshPublicBlob(k);
  let body: Uint8Array;
  if (k.type === 'ed25519') body = concat(sshStr('ssh-ed25519'), sshStr(k.raw.pub!), sshStr(concat(k.raw.seed!, k.raw.pub!)));
  else if (k.type.startsWith('rsa')) body = concat(sshStr('ssh-rsa'), mpint(k.raw.n!), mpint(k.raw.e!), mpint(k.raw.pd!), mpint(k.raw.qi!), mpint(k.raw.p!), mpint(k.raw.q!));
  else {
    const c = CURVE[k.type as 'p256'];
    body = concat(sshStr(`ecdsa-sha2-${c.ssh}`), sshStr(c.ssh), sshStr(k.raw.point!), mpint(k.raw.d!));
  }
  const check = randomBytes(4);
  const block = passphrase ? 16 : 8;
  let priv = concat(check, check, body, sshStr(comment));
  const pad = (block - (priv.length % block)) % block;
  priv = concat(priv, Uint8Array.from({ length: pad }, (_, i) => i + 1));
  let cipher = 'none';
  let kdf = 'none';
  let kdfOpts: Uint8Array = new Uint8Array(0);
  if (passphrase) {
    const salt = randomBytes(16);
    const km = bcryptPbkdf(enc.encode(passphrase), salt, 48, rounds);
    const key = await crypto.subtle.importKey('raw', km.slice(0, 32), 'AES-CTR', false, ['encrypt']);
    priv = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CTR', counter: km.slice(32, 48), length: 128 }, key, priv));
    cipher = 'aes256-ctr';
    kdf = 'bcrypt';
    kdfOpts = concat(sshStr(salt), u32(rounds));
  }
  const all = concat(enc.encode('openssh-key-v1\0'), sshStr(cipher), sshStr(kdf), sshStr(kdfOpts), u32(1), sshStr(pubBlob), sshStr(priv));
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${b64(all).match(/.{1,70}/g)!.join('\n')}\n-----END OPENSSH PRIVATE KEY-----\n`;
}

export function jwkText(j: JsonWebKey): string {
  return JSON.stringify(j, null, 2);
}

// ── Locked PEM (PKCS#8 with PBES2: PBKDF2-SHA256 + AES-256-CBC, as `openssl pkcs8 -topk8 -v2 aes-256-cbc` makes) ──

function oid(dotted: string): Uint8Array {
  const parts = dotted.split('.').map(Number);
  const out = [40 * parts[0] + parts[1]];
  for (const p of parts.slice(2)) {
    const bytes = [p & 0x7f];
    let v = Math.floor(p / 128);
    while (v > 0) {
      bytes.unshift((v & 0x7f) | 0x80);
      v = Math.floor(v / 128);
    }
    out.push(...bytes);
  }
  return tlv(0x06, new Uint8Array(out));
}
const NULL = new Uint8Array([0x05, 0x00]);
const intOf = (n: number) => {
  const b: number[] = [];
  do {
    b.unshift(n & 255);
    n = Math.floor(n / 256);
  } while (n > 0);
  return derInt(new Uint8Array(b));
};

export async function lockedPkcs8(pkcs8: Uint8Array, passphrase: string, iterations = 600_000): Promise<string> {
  const salt = randomBytes(16);
  const iv = randomBytes(16);
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-CBC', length: 256 }, false, ['encrypt']);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, pkcs8 as Uint8Array<ArrayBuffer>));
  const pbkdf2 = seq(oid('1.2.840.113549.1.5.12'), seq(tlv(0x04, salt), intOf(iterations), seq(oid('1.2.840.113549.2.9'), NULL)));
  const aes = seq(oid('2.16.840.1.101.3.4.1.42'), tlv(0x04, iv));
  const der = seq(seq(oid('1.2.840.113549.1.5.13'), seq(pbkdf2, aes)), tlv(0x04, data));
  return pem('ENCRYPTED PRIVATE KEY', der);
}

/** RFC 7638 thumbprint: a short, stable ID for a public key (used as "kid"). */
export async function jwkThumbprint(j: JsonWebKey): Promise<string> {
  const req = j.kty === 'RSA' ? { e: j.e, kty: j.kty, n: j.n } : j.kty === 'EC' ? { crv: j.crv, kty: j.kty, x: j.x, y: j.y } : { crv: j.crv, kty: j.kty, x: j.x };
  const d = await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify(req)));
  return toBase64(new Uint8Array(d), { url: true });
}

/** The JWS/JWE algorithm name that suits a key. */
export function jwkAlg(t: KeyType, usage: 'sign' | 'encrypt'): string {
  if (t === 'ed25519') return 'EdDSA';
  if (t === 'x25519') return 'ECDH-ES';
  if (t.startsWith('rsa')) return usage === 'encrypt' ? 'RSA-OAEP-256' : 'RS256';
  if (usage === 'encrypt') return 'ECDH-ES';
  return t === 'p256' ? 'ES256' : t === 'p384' ? 'ES384' : 'ES512';
}

/** SHA-256 of the public key (SPKI), as colon-separated hex. */
export async function spkiFingerprint(k: KeyPair): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', k.spki as Uint8Array<ArrayBuffer>));
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join(':');
}

export { derChildren, derRead, fromB64url };
