// Finding copies. Files are first grouped by size (different sizes can't be
// copies), then by a fingerprint of their start and end, and only then
// fingerprinted in full, so big folders are checked quickly.
import { sha256 } from './hash.ts';

export interface DupeGroup {
  key: string;
  size: number;
  ids: number[];
}

const EDGE = 64 * 1024;

async function edges(f: Blob): Promise<string> {
  if (f.size <= EDGE * 2) return sha256(f);
  return sha256(new Blob([f.slice(0, EDGE), f.slice(f.size - EDGE)]));
}

export async function findCopies(items: { id: number; file: Blob }[], progress: (done: number, total: number) => void, signal: { cancelled: boolean }): Promise<DupeGroup[]> {
  const bySize = new Map<number, { id: number; file: Blob }[]>();
  for (const it of items) {
    if (!it.file.size) continue;
    const g = bySize.get(it.file.size) ?? [];
    g.push(it);
    bySize.set(it.file.size, g);
  }
  const maybe = [...bySize.values()].filter((g) => g.length > 1);
  const total = maybe.reduce((n, g) => n + g.length, 0);
  let done = 0;
  progress(0, total);
  const out: DupeGroup[] = [];
  for (const g of maybe) {
    const byEdge = new Map<string, { id: number; file: Blob }[]>();
    for (const it of g) {
      if (signal.cancelled) return out;
      const k = await edges(it.file);
      const e = byEdge.get(k) ?? [];
      e.push(it);
      byEdge.set(k, e);
      done += 1;
      progress(done, total);
    }
    for (const [k, e] of byEdge) {
      if (e.length < 2) continue;
      if (e[0].file.size <= EDGE * 2) {
        out.push({ key: k, size: e[0].file.size, ids: e.map((x) => x.id) });
        continue;
      }
      const full = new Map<string, number[]>();
      for (const it of e) {
        if (signal.cancelled) return out;
        const h = await sha256(it.file);
        full.set(h, [...(full.get(h) ?? []), it.id]);
      }
      for (const [h, ids] of full) if (ids.length > 1) out.push({ key: h, size: e[0].file.size, ids });
    }
  }
  return out.sort((a, b) => b.size * (b.ids.length - 1) - a.size * (a.ids.length - 1));
}

/** A 64-bit picture fingerprint: how brightness changes across a 9×8 thumbnail. */
export async function pictureHash(file: Blob): Promise<bigint | null> {
  try {
    const bmp = await createImageBitmap(file, { resizeWidth: 9, resizeHeight: 8, resizeQuality: 'medium' });
    const c = new OffscreenCanvas(9, 8);
    const g = c.getContext('2d')!;
    g.drawImage(bmp, 0, 0);
    bmp.close();
    const d = g.getImageData(0, 0, 9, 8).data;
    let h = 0n;
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const i = (y * 9 + x) * 4;
        const a = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        const b = d[i + 4] * 0.299 + d[i + 5] * 0.587 + d[i + 6] * 0.114;
        h = (h << 1n) | (a > b ? 1n : 0n);
      }
    }
    return h;
  } catch {
    return null;
  }
}

export function hamming(a: bigint, b: bigint): number {
  let x = a ^ b;
  let n = 0;
  while (x) {
    x &= x - 1n;
    n += 1;
  }
  return n;
}

/** Groups pictures whose fingerprints differ by at most `limit` bits. */
export function lookAlikes(hashes: { id: number; h: bigint }[], limit: number, skip: (a: number, b: number) => boolean): number[][] {
  const parent = new Map(hashes.map((x) => [x.id, x.id]));
  const find = (x: number): number => {
    let p = parent.get(x)!;
    while (p !== parent.get(p)) p = parent.get(p)!;
    parent.set(x, p);
    return p;
  };
  for (let i = 0; i < hashes.length; i += 1) {
    for (let j = i + 1; j < hashes.length; j += 1) {
      if (skip(hashes[i].id, hashes[j].id)) continue;
      if (hamming(hashes[i].h, hashes[j].h) <= limit) parent.set(find(hashes[i].id), find(hashes[j].id));
    }
  }
  const groups = new Map<number, number[]>();
  for (const x of hashes) {
    const r = find(x.id);
    groups.set(r, [...(groups.get(r) ?? []), x.id]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}
