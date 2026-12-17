// Time-based one-time codes (TOTP, RFC 6238), the six-digit codes of authenticator apps.
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { fromBase32, randomBytes, toBase32 } from './random.ts';

export type OtpAlgo = 'SHA1' | 'SHA256' | 'SHA512';

export interface OtpAccount {
  secret: string;
  issuer: string;
  account: string;
  digits: 6 | 7 | 8;
  period: number;
  algo: OtpAlgo;
}

const HASH = { SHA1: sha1, SHA256: sha256, SHA512: sha512 };

export function hotp(key: Uint8Array, counter: number, digits: number, algo: OtpAlgo): string {
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 255;
    c = Math.floor(c / 256);
  }
  const mac = hmac(HASH[algo], key, msg);
  const off = mac[mac.length - 1] & 15;
  const bin = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export function totp(a: Pick<OtpAccount, 'secret' | 'digits' | 'period' | 'algo'>, nowMs = Date.now(), step = 0): string {
  return hotp(fromBase32(a.secret), Math.floor(nowMs / 1000 / a.period) + step, a.digits, a.algo);
}

/** Checks a code against the current period and one either side (clocks drift). Returns the step it matched, or null. */
export function checkCode(a: OtpAccount, code: string, nowMs = Date.now()): number | null {
  const c = code.replace(/\s/g, '');
  for (const step of [0, -1, 1]) if (totp(a, nowMs, step) === c) return step;
  return null;
}

/** Reads an otpauth://totp/… link (what the QR code holds) or a bare secret key. */
export function parseOtp(input: string): OtpAccount {
  const t = input.trim();
  if (/^otpauth:\/\//i.test(t)) {
    const u = new URL(t);
    if (u.host.toLowerCase() === 'hotp') throw new Error('This is a counter-based (HOTP) link. Only time-based codes are supported.');
    if (u.host.toLowerCase() !== 'totp') throw new Error('This otpauth link isn’t for time-based codes.');
    const label = decodeURIComponent(u.pathname.replace(/^\//, ''));
    const [labelIssuer, labelAccount] = label.includes(':') ? [label.slice(0, label.indexOf(':')), label.slice(label.indexOf(':') + 1)] : ['', label];
    const p = u.searchParams;
    const secret = (p.get('secret') ?? '').replace(/[\s=]/g, '').toUpperCase();
    if (!secret) throw new Error('The link has no secret in it.');
    fromBase32(secret);
    const digits = Number(p.get('digits') ?? 6);
    const algo = (p.get('algorithm') ?? 'SHA1').toUpperCase().replace('-', '') as OtpAlgo;
    return {
      secret,
      issuer: p.get('issuer') ?? labelIssuer.trim(),
      account: labelAccount.trim(),
      digits: (digits === 8 ? 8 : digits === 7 ? 7 : 6) as 6 | 7 | 8,
      period: Number(p.get('period') ?? 30) || 30,
      algo: algo in HASH ? algo : 'SHA1',
    };
  }
  const secret = t.replace(/[\s=-]/g, '').toUpperCase();
  if (!secret) throw new Error('Paste a secret key or an otpauth:// link.');
  const bytes = fromBase32(secret);
  if (bytes.length < 10) throw new Error('This secret is too short. Most are 16 or 32 letters long.');
  return { secret, issuer: '', account: '', digits: 6, period: 30, algo: 'SHA1' };
}

export function otpUri(a: OtpAccount): string {
  const label = encodeURIComponent(a.issuer ? `${a.issuer}:${a.account || 'account'}` : a.account || 'account');
  const q = new URLSearchParams({ secret: a.secret });
  if (a.issuer) q.set('issuer', a.issuer);
  if (a.algo !== 'SHA1') q.set('algorithm', a.algo);
  if (a.digits !== 6) q.set('digits', String(a.digits));
  if (a.period !== 30) q.set('period', String(a.period));
  return `otpauth://totp/${label}?${q.toString()}`;
}

export function newSecret(bytes = 20): string {
  return toBase32(randomBytes(bytes));
}

/** 482193 → "482 193"; 8 digits → "4821 9302". */
export function groupCode(c: string): string {
  return c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c.length === 7 ? `${c.slice(0, 3)} ${c.slice(3)}` : `${c.slice(0, 3)} ${c.slice(3)}`;
}
