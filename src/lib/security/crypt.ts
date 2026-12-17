// Locking and unlocking files and text.
// Sarva writes the open age format (https://age-encryption.org): a file locked here can be
// opened with the free age program on any computer, and the other way round.
// It can also open files locked with `openssl enc -aes-256-cbc`, which many guides use.
import { md5 } from '@noble/hashes/legacy.js';
import { sha256 } from '@noble/hashes/sha2.js';
import type { Job, Reply } from './age.worker.ts';

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { ok: (b: Blob) => void; fail: (e: CryptError) => void; progress?: (p: number) => void }>();

export class CryptError extends Error {
  /** A mistake the person can fix (wrong password, damaged file): shown on the page, not logged. */
  expected = true;
  constructor(
    message: string,
    public code: 'wrong' | 'damaged' | 'key' | 'other',
  ) {
    super(message);
  }
}

const PLAIN: Record<CryptError['code'], string> = {
  wrong: 'That password or key doesn’t open this file.',
  damaged: 'This file was changed or damaged after it was locked, so it can’t be opened safely.',
  key: 'That doesn’t look like an age key. Public keys start with age1, secret keys with AGE-SECRET-KEY-1.',
  other: 'Something went wrong.',
};

type JobIn = Job extends infer J ? (J extends { id: number } ? Omit<J, 'id'> : never) : never;

function run(job: JobIn, progress?: (p: number) => void): Promise<Blob> {
  if (!worker) {
    worker = new Worker(new URL('./age.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<Reply>) => {
      const r = ev.data;
      const w = waiting.get(r.id);
      if (!w) return;
      if ('progress' in r) w.progress?.(r.progress);
      else {
        waiting.delete(r.id);
        if ('blob' in r) w.ok(r.blob);
        else w.fail(new CryptError(r.code === 'other' ? `${PLAIN.other} ${r.error}` : PLAIN[r.code], r.code));
      }
    };
  }
  const id = nextId++;
  return new Promise((ok, fail) => {
    waiting.set(id, { ok, fail, progress });
    worker!.postMessage({ ...job, id } as Job);
  });
}

export interface LockWith {
  passphrase?: string;
  recipients?: string[];
}

export function lock(blob: Blob, w: LockWith, opts: { armor?: boolean; progress?: (p: number) => void; workFactor?: number } = {}): Promise<Blob> {
  return run({ op: 'encrypt', blob, passphrase: w.passphrase, recipients: w.recipients, armor: opts.armor, workFactor: opts.workFactor }, opts.progress);
}

export function unlockAge(blob: Blob, w: { passphrase?: string; identities?: string[] }, progress?: (p: number) => void): Promise<Blob> {
  return run({ op: 'decrypt', blob, passphrase: w.passphrase, identities: w.identities }, progress);
}

// ── What a locked file needs ───────────────────────────────────────────

export interface Locked {
  format: 'age' | 'age-text' | 'openssl';
  /** Opens with a password. */
  password: boolean;
  /** Opens with an age secret key; the kinds of key it was locked for. */
  keys: string[];
  /** For age files locked for keys: how many people can open it. */
  people: number;
}

const KEY_KINDS: Record<string, string> = { X25519: 'age key', mlkem768x25519: 'post-quantum age key', 'piv-p256': 'YubiKey', tag: 'hardware key', tagpq: 'hardware key' };

function readAgeHeader(text: string): Locked | null {
  if (!text.startsWith('age-encryption.org/v1\n')) return null;
  const stanzas = [...text.matchAll(/^-> (\S+)/gm)].map((m) => m[1]).filter((t) => !/^[^a-zA-Z]/.test(t) && t !== '---');
  const password = stanzas.includes('scrypt');
  const keys = [...new Set(stanzas.filter((t) => t !== 'scrypt').map((t) => KEY_KINDS[t] ?? t))];
  return { format: 'age', password, keys, people: stanzas.filter((t) => t !== 'scrypt').length };
}

function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Looks at the start of a file and says how it was locked, or null if it isn't a locked file Sarva knows. */
export async function inspectLocked(file: Blob): Promise<Locked | null> {
  const start = new Uint8Array(await file.slice(0, 8192).arrayBuffer());
  const asText = new TextDecoder('latin1').decode(start);
  if (asText.startsWith('Salted__')) return { format: 'openssl', password: true, keys: [], people: 0 };
  const age = readAgeHeader(asText);
  if (age) return age;
  const trimmed = asText.trimStart();
  if (trimmed.startsWith('-----BEGIN AGE ENCRYPTED FILE-----')) {
    try {
      const body = trimmed.split('\n').slice(1).filter((l) => l && !l.startsWith('-----')).join('').slice(0, 8000);
      const head = new TextDecoder('latin1').decode(b64ToBytes(body.slice(0, body.length - (body.length % 4))));
      const r = readAgeHeader(head);
      if (r) return { ...r, format: 'age-text' };
    } catch {
      /* fall through */
    }
    return { format: 'age-text', password: true, keys: [], people: 0 };
  }
  // A bare Base64 age file, e.g. pasted from a chat.
  if (/^YWdlLWVuY3J5cHRpb24ub3JnL3Yx/.test(trimmed)) return { format: 'age-text', password: true, keys: [], people: 0 };
  return null;
}

// ── Text ───────────────────────────────────────────────────────────────

/** Locks text and returns it as an age text block (the standard "armor"), or as one line of Base64. */
export async function lockText(text: string, w: LockWith, compact: boolean, workFactor?: number): Promise<string> {
  const blob = await lock(new Blob([text]), w, { armor: !compact, workFactor });
  if (!compact) return (await blob.text()).trim();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Unlocks an age text block or a line of Base64 made by lockText. */
export async function unlockText(locked: string, w: { passphrase?: string; identities?: string[] }): Promise<string> {
  const t = locked.trim();
  let blob: Blob;
  if (t.startsWith('-----BEGIN AGE ENCRYPTED FILE-----')) {
    // Tolerate text that lost its line breaks or picked up spaces in a chat or email.
    const body = t.replace(/-----(BEGIN|END) AGE ENCRYPTED FILE-----/g, '').replace(/\s+/g, '');
    const lines = body.match(/.{1,64}/g) ?? [];
    blob = new Blob([`-----BEGIN AGE ENCRYPTED FILE-----\n${lines.join('\n')}\n-----END AGE ENCRYPTED FILE-----\n`]);
  } else {
    const clean = t.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]+=*$/.test(clean)) throw new CryptError('This isn’t locked text. Paste the whole block, from -----BEGIN to END-----, or the whole line.', 'damaged');
    let bytes: Uint8Array;
    try {
      bytes = b64ToBytes(clean);
    } catch {
      throw new CryptError('Part of the locked text is missing or changed.', 'damaged');
    }
    blob = new Blob([bytes as Uint8Array<ArrayBuffer>]);
  }
  return (await unlockAge(blob, w)).text();
}

// ── OpenSSL ─────────────────────────────────────────────────────────────

function evpBytesToKey(pass: Uint8Array, salt: Uint8Array, hash: (d: Uint8Array) => Uint8Array): Uint8Array {
  const out = new Uint8Array(48);
  let have = 0;
  let prev: Uint8Array = new Uint8Array(0);
  while (have < 48) {
    const d = new Uint8Array(prev.length + pass.length + salt.length);
    d.set(prev);
    d.set(pass, prev.length);
    d.set(salt, prev.length + pass.length);
    prev = hash(d);
    out.set(prev.subarray(0, Math.min(prev.length, 48 - have)), have);
    have += prev.length;
  }
  return out;
}

async function pbkdf2(pass: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, rounds: number, hash: 'SHA-256' | 'SHA-1' | 'SHA-512'): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', pass, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: rounds, hash }, k, 48 * 8));
}

/**
 * Opens a file made with `openssl enc -aes-256-cbc` (with or without -pbkdf2).
 * The ways OpenSSL turns a password into a key are tried in turn: PBKDF2 with SHA-256 at the
 * given rounds (10,000 is OpenSSL's default), then the older one-step method with SHA-256 and MD5.
 */
export async function unlockOpenSSL(file: Blob, password: string, rounds = 10000): Promise<{ blob: Blob; method: string }> {
  const all = new Uint8Array(await file.arrayBuffer());
  const salt = all.slice(8, 16) as Uint8Array<ArrayBuffer>;
  const body = all.slice(16);
  if (body.length === 0 || body.length % 16) throw new CryptError('This OpenSSL file is cut short or damaged.', 'damaged');
  const pass = new TextEncoder().encode(password) as Uint8Array<ArrayBuffer>;
  const ways: [string, () => Promise<Uint8Array> | Uint8Array][] = [
    [`PBKDF2, SHA-256, ${rounds.toLocaleString('en')} rounds`, () => pbkdf2(pass, salt, rounds, 'SHA-256')],
    ...(rounds !== 10000 ? ([['PBKDF2, SHA-256, 10,000 rounds', () => pbkdf2(pass, salt, 10000, 'SHA-256')]] as [string, () => Promise<Uint8Array>][]) : []),
    ['older method, SHA-256', () => evpBytesToKey(pass, salt, sha256)],
    ['older method, MD5', () => evpBytesToKey(pass, salt, md5)],
  ];
  for (const [method, derive] of ways) {
    const km = await derive();
    try {
      const key = await crypto.subtle.importKey('raw', km.slice(0, 32), 'AES-CBC', false, ['decrypt']);
      const plain = await crypto.subtle.decrypt({ name: 'AES-CBC', iv: km.slice(32, 48) }, key, body);
      return { blob: new Blob([plain]), method };
    } catch {
      /* wrong key for this method: the padding check fails; try the next */
    }
  }
  throw new CryptError('That password doesn’t open this file. If it was made with -iter, set the same number of rounds.', 'wrong');
}

/** A rough, honest word for a password someone typed (not one Sarva made). */
export function typedStrength(p: string): { word: string; level: 0 | 1 | 2 | 3 } {
  const words = p.trim().split(/[\s\-_.]+/).filter((w) => w.length >= 3);
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(p)).length;
  const unique = new Set(p).size;
  if (p.length < 8 || unique < 5) return { word: 'Too short', level: 0 };
  if (words.length >= 5 || (p.length >= 16 && kinds >= 3 && unique >= 10)) return { word: 'Strong', level: 3 };
  if (words.length >= 4 || (p.length >= 12 && kinds >= 2 && unique >= 8)) return { word: 'Good', level: 2 };
  return { word: 'Weak', level: 1 };
}
