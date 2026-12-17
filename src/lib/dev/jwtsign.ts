// Signing JSON Web Tokens on this device: HS*, RS*, PS*, ES* and EdDSA.
import { ed25519 } from '@noble/curves/ed25519.js';
import { fromB64url, makeKeyPair, pemPrivate, pemPublic, jwkThumbprint, type KeyType } from '../security/keys.ts';

export const JWT_ALGS = ['HS256', 'HS384', 'HS512', 'RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512', 'EdDSA'] as const;
export type JwtAlg = (typeof JWT_ALGS)[number];

const enc = new TextEncoder();
export function b64url(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const part = (v: unknown) => b64url(enc.encode(JSON.stringify(v)));

const HASH = { '256': 'SHA-256', '384': 'SHA-384', '512': 'SHA-512' } as const;
const CURVE = { ES256: 'P-256', ES384: 'P-384', ES512: 'P-521' } as const;
const CURVE_OID: Record<string, number[]> = {
  'P-256': [0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07],
  'P-384': [0x06, 0x05, 0x2b, 0x81, 0x04, 0x00, 0x22],
  'P-521': [0x06, 0x05, 0x2b, 0x81, 0x04, 0x00, 0x23],
};

// ---- A little DER, to wrap older PEM private keys as PKCS#8

const len = (n: number) => (n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255]);
const tlv = (tag: number, body: number[] | Uint8Array) => [tag, ...len(body.length), ...body];
const RSA_ALG = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
const EC_OID = [0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01];
function pkcs8(alg: number[], key: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(tlv(0x30, [0x02, 0x01, 0x00, ...alg, ...tlv(0x04, key)]));
}

function pemBlock(text: string): { label: string; der: Uint8Array<ArrayBuffer> } | undefined {
  const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(text);
  if (!m) return undefined;
  return { label: m[1], der: Uint8Array.from(atob(m[2].replace(/\s+/g, '')), (c) => c.charCodeAt(0)) };
}

export class SignError extends Error {}

type Signer = (data: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>;

async function signer(alg: JwtAlg, key: string, secretBase64: boolean): Promise<Signer> {
  const fam = alg.slice(0, 2);
  if (fam === 'HS') {
    let secret: Uint8Array<ArrayBuffer>;
    try {
      secret = secretBase64 ? (fromB64url(key.trim().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) as Uint8Array<ArrayBuffer>) : enc.encode(key);
    } catch {
      throw new SignError('That secret isn’t valid Base64.');
    }
    if (!secret.length) throw new SignError('Type a secret to sign with.');
    const k = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: HASH[alg.slice(2) as '256'] }, false, ['sign']);
    return async (d) => new Uint8Array(await crypto.subtle.sign('HMAC', k, d));
  }
  const t = key.trim();
  if (!t) throw new SignError(`Paste a private key for ${alg}, or make a new pair.`);
  let jwk: JsonWebKey | undefined;
  let der: Uint8Array<ArrayBuffer> | undefined;
  if (t.startsWith('{')) {
    try {
      jwk = JSON.parse(t);
    } catch {
      throw new SignError('That key looks like JSON but doesn’t parse.');
    }
    if (!jwk!.d) throw new SignError('That JWK is a public key. Signing needs the private one (with "d").');
    jwk = { ...jwk, alg: undefined, use: undefined, key_ops: undefined } as JsonWebKey;
  } else {
    const b = pemBlock(t);
    if (!b) throw new SignError('Paste the private key as PEM (-----BEGIN PRIVATE KEY-----) or as a JWK.');
    if (b.label === 'ENCRYPTED PRIVATE KEY') throw new SignError('That key is locked with a passphrase. Unlock it first (openssl pkcs8 -in key.pem).');
    if (/PUBLIC KEY|CERTIFICATE/.test(b.label)) throw new SignError('That’s a public key. Signing needs the private key.');
    if (b.label === 'RSA PRIVATE KEY') der = pkcs8(RSA_ALG, b.der);
    else if (b.label === 'EC PRIVATE KEY') {
      const curve = CURVE[alg as keyof typeof CURVE];
      if (!curve) throw new SignError(`An EC key can’t sign ${alg}. Pick ES256, ES384 or ES512.`);
      der = pkcs8([...tlv(0x30, [...EC_OID, ...CURVE_OID[curve]])], b.der);
    } else if (b.label === 'PRIVATE KEY') der = b.der;
    else throw new SignError(`Sarva can’t sign with a “${b.label}”.`);
  }
  if (alg === 'EdDSA') {
    const seed = jwk ? (jwk.crv === 'Ed25519' && jwk.d ? fromB64url(jwk.d) : undefined) : der!.length === 48 ? der!.slice(16) : undefined;
    if (!seed || seed.length !== 32) throw new SignError('EdDSA needs an Ed25519 private key.');
    return async (d) => ed25519.sign(d, seed);
  }
  const hash = HASH[alg.slice(2) as '256'];
  let params: RsaHashedImportParams | EcKeyImportParams;
  let how: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
  if (fam === 'RS') {
    params = { name: 'RSASSA-PKCS1-v1_5', hash };
    how = { name: 'RSASSA-PKCS1-v1_5' };
  } else if (fam === 'PS') {
    params = { name: 'RSA-PSS', hash };
    how = { name: 'RSA-PSS', saltLength: Number(alg.slice(2)) / 8 };
  } else {
    params = { name: 'ECDSA', namedCurve: CURVE[alg as keyof typeof CURVE] };
    how = { name: 'ECDSA', hash };
  }
  let k: CryptoKey;
  try {
    k = jwk ? await crypto.subtle.importKey('jwk', jwk, params, false, ['sign']) : await crypto.subtle.importKey('pkcs8', der!, params, false, ['sign']);
  } catch {
    throw new SignError(`This key doesn’t fit ${alg}. ${fam === 'ES' ? `${alg} needs a ${CURVE[alg as keyof typeof CURVE]} key.` : fam === 'RS' || fam === 'PS' ? `${alg} needs an RSA key.` : ''}`.trim());
  }
  return async (d) => new Uint8Array(await crypto.subtle.sign(how, k, d));
}

/** header.payload.signature, with alg (and typ) set in the header. */
export async function signJwt(alg: JwtAlg, header: Record<string, unknown>, payload: unknown, key: string, secretBase64 = false): Promise<string> {
  const sign = await signer(alg, key, secretBase64);
  const h = { alg, typ: 'JWT', ...header };
  h.alg = alg;
  const head = `${part(h)}.${part(payload)}`;
  return `${head}.${b64url(await sign(enc.encode(head)))}`;
}

const TYPE: Record<string, KeyType> = { RS: 'rsa2048', PS: 'rsa2048', ES256: 'p256', ES384: 'p384', ES512: 'p521', EdDSA: 'ed25519' };

/** A fresh key pair for an algorithm: private PEM to sign with, and the public key as PEM and as a JWKS to share. */
export async function makeJwtKeys(alg: JwtAlg): Promise<{ privatePem: string; publicPem: string; jwks: string; kid: string }> {
  const type = TYPE[alg] ?? TYPE[alg.slice(0, 2)];
  if (!type) throw new SignError(`${alg} uses a shared secret, not a key pair.`);
  const k = await makeKeyPair(type, 'sign');
  const kid = (await jwkThumbprint(k.jwkPublic)).slice(0, 16);
  const jwks = JSON.stringify({ keys: [{ ...k.jwkPublic, kid, alg, use: 'sig' }] }, null, 2);
  return { privatePem: pemPrivate(k), publicPem: pemPublic(k), jwks, kid };
}
