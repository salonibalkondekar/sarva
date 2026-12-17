// Locks and unlocks files in the age format (https://age-encryption.org), away from the page
// so the deliberate slowness of password stretching (scrypt) never freezes it.
// Files are read and written as streams, so their size doesn't matter.
import { Decrypter, Encrypter, armor } from 'age-encryption';

export type Job =
  | { id: number; op: 'encrypt'; blob: Blob; passphrase?: string; recipients?: string[]; armor?: boolean; workFactor?: number }
  | { id: number; op: 'decrypt'; blob: Blob; passphrase?: string; identities?: string[] };

export type Reply = { id: number; progress: number } | { id: number; blob: Blob } | { id: number; error: string; code: 'wrong' | 'damaged' | 'key' | 'other' };

function counted(blob: Blob, id: number): ReadableStream<Uint8Array> {
  let done = 0;
  let last = 0;
  return blob.stream().pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        done += chunk.length;
        const now = performance.now();
        if (now - last > 100) {
          last = now;
          postMessage({ id, progress: done / Math.max(1, blob.size) } satisfies Reply);
        }
        ctl.enqueue(chunk);
      },
    }),
  );
}

/** Reads a stream to the end. Unlike Response.blob(), a failure keeps its real reason (e.g. a failed integrity check). */
async function collect(stream: ReadableStream<Uint8Array>): Promise<Blob> {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const r = stream.getReader();
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Blob(parts);
}

function sorted(e: unknown): { error: string; code: 'wrong' | 'damaged' | 'key' | 'other' } {
  const m = e instanceof Error ? e.message : String(e);
  if (/no identity matched/.test(m)) return { code: 'wrong', error: m };
  if (/invalid tag|HMAC|ciphertext|final chunk|stream ended|invalid (header|stanza|version|footer|line length|base64)|cbor|non-ASCII/i.test(m)) return { code: 'damaged', error: m };
  if (/unrecognized (recipient|identity)|invalid (identity|recipient)|bech32|checksum|private key must be/i.test(m)) return { code: 'key', error: m };
  return { code: 'other', error: m };
}

self.onmessage = async (ev: MessageEvent<Job>) => {
  const job = ev.data;
  try {
    if (job.op === 'encrypt') {
      const e = new Encrypter();
      if (job.workFactor) e.setScryptWorkFactor(job.workFactor);
      if (job.passphrase !== undefined) e.setPassphrase(job.passphrase);
      for (const r of job.recipients ?? []) e.addRecipient(r);
      if (job.armor) {
        const bytes = await e.encrypt(new Uint8Array(await job.blob.arrayBuffer()));
        postMessage({ id: job.id, blob: new Blob([armor.encode(bytes)], { type: 'text/plain' }) } satisfies Reply);
      } else {
        const out = await e.encrypt(counted(job.blob, job.id));
        postMessage({ id: job.id, blob: await collect(out) } satisfies Reply);
      }
    } else {
      const d = new Decrypter();
      if (job.passphrase !== undefined) d.addPassphrase(job.passphrase);
      for (const k of job.identities ?? []) d.addIdentity(k);
      const head = await job.blob.slice(0, 40).text();
      let input: ReadableStream<Uint8Array>;
      if (head.trimStart().startsWith('-----BEGIN AGE ENCRYPTED FILE-----')) {
        const bytes = armor.decode((await job.blob.text()).trim());
        input = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream();
      } else input = counted(job.blob, job.id);
      const out = await d.decrypt(input);
      postMessage({ id: job.id, blob: await collect(out) } satisfies Reply);
    }
  } catch (e) {
    postMessage({ id: job.id, ...sorted(e) } satisfies Reply);
  }
};
