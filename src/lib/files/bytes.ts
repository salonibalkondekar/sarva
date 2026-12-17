// Reads a big file a piece at a time, for the hex viewer and file compare.

const PAGE = 64 * 1024;

export class ByteSource {
  private pages = new Map<number, Uint8Array>();
  private pending = new Map<number, Promise<void>>();
  constructor(readonly blob: Blob, private onLoad?: () => void) {}

  get size() {
    return this.blob.size;
  }

  /** The byte at an offset, or undefined while its page is still loading. */
  at(off: number): number | undefined {
    const p = this.pages.get(Math.floor(off / PAGE));
    if (!p) {
      void this.load(Math.floor(off / PAGE));
      return undefined;
    }
    return p[off % PAGE];
  }

  private load(page: number): Promise<void> {
    if (this.pages.has(page)) return Promise.resolve();
    let job = this.pending.get(page);
    if (!job) {
      job = this.blob
        .slice(page * PAGE, (page + 1) * PAGE)
        .arrayBuffer()
        .then((b) => {
          this.pages.set(page, new Uint8Array(b));
          this.pending.delete(page);
          // Keep memory in check: forget far-away pages.
          if (this.pages.size > 256) {
            for (const k of this.pages.keys()) {
              if (Math.abs(k - page) > 64) this.pages.delete(k);
              if (this.pages.size <= 192) break;
            }
          }
          this.onLoad?.();
        });
      this.pending.set(page, job);
    }
    return job;
  }

  /** Bytes from start to end, read from the file. */
  async read(start: number, end: number): Promise<Uint8Array> {
    return new Uint8Array(await this.blob.slice(start, Math.min(end, this.size)).arrayBuffer());
  }
}

/** Parses "0x1F4", "1f4h", "$1F4", "500" or "50%" into an offset. */
export function parseOffset(s: string, size: number): number | null {
  const t = s.trim().toLowerCase().replace(/[\s_,]/g, '');
  if (!t) return null;
  let n: number;
  if (/^\d+(\.\d+)?%$/.test(t)) n = Math.floor((parseFloat(t) / 100) * size);
  else if (/^(0x|\$)[0-9a-f]+$/.test(t)) n = parseInt(t.replace(/^(0x|\$)/, ''), 16);
  else if (/^[0-9a-f]+h$/.test(t)) n = parseInt(t.slice(0, -1), 16);
  else if (/^\d+$/.test(t)) n = parseInt(t, 10);
  else if (/^[0-9a-f]+$/.test(t)) n = parseInt(t, 16);
  else return null;
  return Number.isFinite(n) ? Math.max(0, Math.min(size - 1, n)) : null;
}

/** "DE AD be ef", "deadbeef" or "0xDE,0xAD" into bytes. Null when it isn't hex. */
export function parseHex(s: string): Uint8Array | null {
  const t = s.replace(/0x/gi, '').replace(/[\s,;:-]/g, '');
  if (!t || t.length % 2 || !/^[0-9a-f]+$/i.test(t)) return null;
  return Uint8Array.from(t.match(/../g)!, (h) => parseInt(h, 16));
}

/**
 * Finds the next (or previous) place where the needle appears, reading the
 * file in 1 MB pieces. Returns -1 when there is none.
 */
export async function findBytes(blob: Blob, needle: Uint8Array, from: number, back: boolean, caseless = false, signal?: { cancelled: boolean }): Promise<number> {
  const n = needle.length;
  if (!n || n > blob.size) return -1;
  const fold = (b: number) => (caseless && b >= 65 && b <= 90 ? b + 32 : b);
  const nd = needle.map(fold);
  const CH = 1024 * 1024;
  const scan = (buf: Uint8Array, base: number, lo: number, hi: number): number => {
    if (!back) {
      for (let i = lo; i <= hi; i += 1) {
        if (fold(buf[i]) !== nd[0]) continue;
        let k = 1;
        while (k < n && fold(buf[i + k]) === nd[k]) k += 1;
        if (k === n) return base + i;
      }
    } else {
      for (let i = hi; i >= lo; i -= 1) {
        if (fold(buf[i]) !== nd[0]) continue;
        let k = 1;
        while (k < n && fold(buf[i + k]) === nd[k]) k += 1;
        if (k === n) return base + i;
      }
    }
    return -1;
  };
  if (!back) {
    for (let start = Math.max(0, from); start < blob.size; start += CH) {
      if (signal?.cancelled) return -1;
      const buf = new Uint8Array(await blob.slice(start, Math.min(blob.size, start + CH + n - 1)).arrayBuffer());
      const hit = scan(buf, start, 0, buf.length - n);
      if (hit >= 0) return hit;
      await new Promise((r) => setTimeout(r, 0));
    }
  } else {
    for (let end = Math.min(blob.size, from + n); end > 0; end -= CH) {
      if (signal?.cancelled) return -1;
      const start = Math.max(0, end - CH - n + 1);
      const buf = new Uint8Array(await blob.slice(start, end).arrayBuffer());
      const hi = Math.min(buf.length - n, from - start);
      const hit = scan(buf, start, 0, hi);
      if (hit >= 0) return hit;
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return -1;
}

export const hex2 = (b: number) => b.toString(16).padStart(2, '0');
