import { useEffect, useRef, useState } from 'react';
import { takeHandoff } from '../../lib/handoff.ts';
import { closeDecoded, decodeImage } from '../../lib/image/decode.ts';
import { isAnimated } from '../../lib/image/convert.ts';
import { sniff, type InFormat } from '../../lib/image/formats.ts';

export interface ImageItem {
  id: string;
  file: File;
  format: InFormat;
  /** Small preview picture (data URL). */
  thumb: string;
  width: number;
  height: number;
  animated: boolean;
  state: 'reading' | 'ready' | 'error';
  error?: string;
}

let n = 0;

async function read(file: File): Promise<Partial<ImageItem>> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const format = sniff(head, file.name);
  if (format === 'unknown') return { format, state: 'error', error: 'Not an image Sarva can read.' };
  try {
    const d = await decodeImage(file);
    const b = d.frames[0].bitmap;
    const s = Math.min(1, 160 / Math.max(b.width, b.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * s));
    c.height = Math.max(1, Math.round(b.height * s));
    c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
    const out = { format, thumb: c.toDataURL('image/png'), width: d.width, height: d.height, animated: await isAnimated(file), state: 'ready' as const };
    closeDecoded(d);
    return out;
  } catch (err) {
    return { format, state: 'error', error: err instanceof Error ? err.message : 'Could not be read.' };
  }
}

/** A list of image files with their size and a thumbnail, read one after another. */
export function useImages(opts: { single?: boolean } = {}) {
  const [items, setItems] = useState<ImageItem[]>([]);
  const ref = useRef(items);
  ref.current = items;
  const update = (id: string, patch: Partial<ImageItem>) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  async function add(files: File[]) {
    const list = opts.single ? files.slice(0, 1) : files;
    if (!list.length) return;
    const fresh: ImageItem[] = list.map((file) => ({ id: `im${(n += 1)}`, file, format: 'unknown', thumb: '', width: 0, height: 0, animated: false, state: 'reading' }));
    setItems((prev) => (opts.single ? fresh : [...prev, ...fresh]));
    for (const it of fresh) update(it.id, await read(it.file));
  }

  useEffect(() => {
    takeHandoff().then((f) => { if (f.length) add(f); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    items,
    ready: items.filter((i) => i.state === 'ready'),
    reading: items.some((i) => i.state === 'reading'),
    add,
    remove: (id: string) => setItems((prev) => prev.filter((i) => i.id !== id)),
    move: (from: number, to: number) =>
      setItems((prev) => {
        if (to < 0 || to >= prev.length) return prev;
        const next = [...prev];
        const [x] = next.splice(from, 1);
        next.splice(to, 0, x);
        return next;
      }),
    clear: () => setItems([]),
    current: () => ref.current,
  };
}
