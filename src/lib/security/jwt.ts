// Reading JSON Web Tokens (JWT/JWS) and checking their signatures, on this device.
import { ed25519 } from '@noble/curves/ed25519.js';
import { fromB64url } from './keys.ts';

export interface Token {
  kind: 'jws' | 'jwe';
  parts: string[];
  header: Record<string, unknown>;
  /** The payload as JSON when it is JSON, else as text. */
  payload: Record<string, unknown> | string | null;
  signed: Uint8Array<ArrayBuffer>;
  signature: Uint8Array<ArrayBuffer>;
}

const dec = new TextDecoder();
const b64urlBytes = (s: string) => fromB64url(s) as Uint8Array<ArrayBuffer>;

export function parseToken(input: string): Token {
  const t = input.trim().replace(/^Bearer\s+/i, '').replace(/\s+/g, '');
  if (!t) throw new Error('Paste a token.');
  const parts = t.split('.');
  if (parts.length !== 3 && parts.length !== 5) throw new Error(`A token has 3 parts separated by dots (5 if it is encrypted). This one has ${parts.length}.`);
  if (parts.some((p, i) => !/^[A-Za-z0-9_-]*$/.test(p) && !(i === 2 && p === ''))) throw new Error('A token only uses letters, digits, - and _ between its dots.');
  let header: Record<string, unknown>;
  try {
    header = JSON.parse(dec.decode(b64urlBytes(parts[0])));
  } catch {
    throw new Error('The first part (the header) isn’t readable JSON.');
  }
  if (parts.length === 5) return { kind: 'jwe', parts, header, payload: null, signed: new Uint8Array(0), signature: new Uint8Array(0) };
  let payload: Token['payload'];
  const body = dec.decode(b64urlBytes(parts[1]));
  try {
    payload = JSON.parse(body);
  } catch {
    payload = body;
  }
  return { kind: 'jws', parts, header, payload, signed: new TextEncoder().encode(`${parts[0]}.${parts[1]}`), signature: b64urlBytes(parts[2]) };
}

export const CLAIM_NAMES: Record<string, string> = {
  iss: 'Issued by',
  sub: 'Subject',
  aud: 'Audience',
  exp: 'Expires',
  nbf: 'Not valid before',
  iat: 'Issued at',
  jti: 'Token ID',
  scope: 'Scope',
  scp: 'Scope',
  azp: 'Authorised party',
  name: 'Name',
  email: 'Email',
  email_verified: 'Email verified',
  nonce: 'Nonce',
  auth_time: 'Signed in at',
  sid: 'Session ID',
  roles: 'Roles',
  groups: 'Groups',
};
export const TIME_CLAIMS = new Set(['exp', 'nbf', 'iat', 'auth_time', 'updated_at']);

export function ago(sec: number, nowMs = Date.now()): string {
  const d = sec - nowMs / 1000;
  const a = Math.abs(d);
  const unit = a < 60 ? [a, 'second'] : a < 3600 ? [a / 60, 'minute'] : a < 86400 ? [a / 3600, 'hour'] : a < 86400 * 365 ? [a / 86400, 'day'] : [a / 86400 / 365.25, 'year'];
  const n = Math.round(unit[0] as number);
  const s = `${n} ${unit[1]}${n === 1 ? '' : 's'}`;
  return d >= 0 ? `in ${s}` : `${s} ago`;
}

/** Is the token in date? */
export function timeState(p: Token['payload'], nowMs = Date.now()): { state: 'ok' | 'expired' | 'early' | 'none'; text: string } {
  if (!p || typeof p !== 'object') return { state: 'none', text: '' };
  const now = nowMs / 1000;
  const exp = typeof p.exp === 'number' ? p.exp : null;
  const nbf = typeof p.nbf === 'number' ? p.nbf : null;
  if (exp !== null && now >= exp) return { state: 'expired', text: `Expired ${ago(exp, nowMs)}` };
  if (nbf !== null && now < nbf) return { state: 'early', text: `Not valid until ${ago(nbf, nowMs)}` };
  if (exp !== null) return { state: 'ok', text: `In date · expires ${ago(exp, nowMs)}` };
  return { state: 'none', text: 'No expiry date' };
}

// ── Keys for checking ───────────────────────────────────────────────────

interface Der {
  tag: number;
  start: number;
  bodyStart: number;
  end: number;
}
function readDer(b: Uint8Array, at: number): Der {
  let len = b[at + 1];
  let off = at + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[off + i];
    off += n;
  }
  return { tag: b[at], start: at, bodyStart: off, end: off + len };
}
function kids(b: Uint8Array, d: Der): Der[] {
  const out: Der[] = [];
  for (let at = d.bodyStart; at < d.end; ) {
    const c = readDer(b, at);
    out.push(c);
    at = c.end;
  }
  return out;
}
function pemBlocks(text: string): { label: string; der: Uint8Array<ArrayBuffer> }[] {
  return [...text.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g)].map((m) => ({ label: m[1], der: Uint8Array.from(atob(m[2].replace(/\s+/g, '')), (c) => c.charCodeAt(0)) }));
}
/** The public key (SPKI) inside an X.509 certificate. */
function certSpki(der: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const cert = readDer(der, 0);
  const tbs = kids(der, cert)[0];
  const fields = kids(der, tbs);
  const spki = fields[fields[0].tag === 0xa0 ? 6 : 5];
  return der.slice(spki.start, spki.end);
}
/** An SPKI wrapper around a PKCS#1 RSA public key. */
function rsaPkcs1ToSpki(pkcs1: Uint8Array): Uint8Array<ArrayBuffer> {
  const len = (n: number) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
  const bit = [0x03, ...len(pkcs1.length + 1), 0x00, ...pkcs1];
  const alg = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  return new Uint8Array([0x30, ...len(alg.length + bit.length), ...alg, ...bit]);
}

type KeyIn = { spki: Uint8Array<ArrayBuffer> } | { jwk: JsonWebKey };

/** Public keys found in what was pasted: PEM keys, certificates, a JWK or a JWKS. */
export function keysFrom(text: string, kid?: string): KeyIn[] {
  const t = text.trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    const j = JSON.parse(t);
    const list: JsonWebKey[] = Array.isArray(j) ? j : Array.isArray(j.keys) ? j.keys : [j];
    const pick = kid ? list.filter((k) => (k as { kid?: string }).kid === kid) : [];
    return (pick.length ? pick : list).map((jwk) => ({ jwk }));
  }
  const out: KeyIn[] = [];
  for (const b of pemBlocks(t)) {
    if (b.label === 'CERTIFICATE') out.push({ spki: certSpki(b.der) });
    else if (b.label === 'PUBLIC KEY') out.push({ spki: b.der });
    else if (b.label === 'RSA PUBLIC KEY') out.push({ spki: rsaPkcs1ToSpki(b.der) });
    else if (/PRIVATE KEY/.test(b.label)) throw new Error('That’s a private key. Paste the public key: it never needs the private one.');
  }
  return out;
}

const HASH: Record<string, string> = { '256': 'SHA-256', '384': 'SHA-384', '512': 'SHA-512' };

async function verifyOne(alg: string, key: KeyIn, data: Uint8Array<ArrayBuffer>, sig: Uint8Array<ArrayBuffer>): Promise<boolean> {
  if (alg === 'EdDSA' || alg === 'Ed25519') {
    const raw = 'jwk' in key ? fromB64url(key.jwk.x ?? '') : key.spki.slice(-32);
    return ed25519.verify(sig, data, raw);
  }
  const fam = alg.slice(0, 2);
  const hash = HASH[alg.slice(2)];
  if (!hash) throw new Error(`Sarva can’t check ${alg} signatures.`);
  let params: RsaHashedImportParams | EcKeyImportParams;
  let verify: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
  if (fam === 'RS') {
    params = { name: 'RSASSA-PKCS1-v1_5', hash };
    verify = { name: 'RSASSA-PKCS1-v1_5' };
  } else if (fam === 'PS') {
    params = { name: 'RSA-PSS', hash };
    verify = { name: 'RSA-PSS', saltLength: Number(alg.slice(2)) / 8 };
  } else if (fam === 'ES') {
    const namedCurve = alg === 'ES256' ? 'P-256' : alg === 'ES384' ? 'P-384' : 'P-521';
    params = { name: 'ECDSA', namedCurve };
    verify = { name: 'ECDSA', hash };
  } else throw new Error(`Sarva can’t check ${alg} signatures.`);
  const jwk = 'jwk' in key ? { ...key.jwk, alg: undefined, use: undefined, key_ops: undefined } : null;
  const k = jwk ? await crypto.subtle.importKey('jwk', jwk, params, false, ['verify']) : await crypto.subtle.importKey('spki', (key as { spki: Uint8Array<ArrayBuffer> }).spki, params, false, ['verify']);
  return crypto.subtle.verify(verify, k, sig, data);
}

export type Verdict = { ok: true; note: string } | { ok: false; note: string };

/** Checks the signature with a shared secret (HS…) or a public key (RS…, PS…, ES…, EdDSA). */
export async function verifyToken(tok: Token, keyText: string, secretIsBase64 = false): Promise<Verdict> {
  const alg = String(tok.header.alg ?? '');
  if (alg === 'none' || !tok.parts[2]) return { ok: false, note: 'This token isn’t signed (alg "none"), so anyone could have written it. Never trust it.' };
  if (alg.startsWith('HS')) {
    const hash = HASH[alg.slice(2)];
    if (!hash) return { ok: false, note: `Sarva can’t check ${alg} signatures.` };
    let secret: Uint8Array<ArrayBuffer>;
    try {
      secret = secretIsBase64 ? b64urlBytes(keyText.trim().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) : new TextEncoder().encode(keyText);
    } catch {
      return { ok: false, note: 'That secret isn’t valid Base64.' };
    }
    if (!secret.length) return { ok: false, note: 'Type the secret.' };
    const k = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash }, false, ['verify']);
    const ok = await crypto.subtle.verify('HMAC', k, tok.signature, tok.signed);
    return ok ? { ok, note: 'The signature checks out with this secret.' } : { ok, note: 'The signature doesn’t match this secret.' };
  }
  const keys = keysFrom(keyText, typeof tok.header.kid === 'string' ? tok.header.kid : undefined);
  if (!keys.length) return { ok: false, note: 'No public key found. Paste a PEM public key, a certificate, a JWK or a JWKS.' };
  for (const k of keys) {
    try {
      if (await verifyOne(alg, k, tok.signed, tok.signature)) return { ok: true, note: keys.length > 1 ? `The signature checks out with one of the ${keys.length} keys.` : 'The signature checks out with this key.' };
    } catch (e) {
      if (keys.length === 1) return { ok: false, note: e instanceof Error && /can’t check/.test(e.message) ? e.message : `This key doesn’t fit a ${alg} token.` };
    }
  }
  return { ok: false, note: 'The signature doesn’t match this key.' };
}
