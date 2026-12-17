// Saving many files at once: into a folder the person picks (Chrome, Edge),
// keeping sub-folders, or as one ZIP everywhere else.
import { safePath } from './archive.ts';

type DirHandle = {
  getDirectoryHandle: (name: string, o?: { create?: boolean }) => Promise<DirHandle>;
  getFileHandle: (name: string, o?: { create?: boolean }) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }>;
};

export function canSaveToFolder(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window && window.self === window.top;
}

/** Asks for a folder. Null when the person cancels. */
export async function pickFolder(): Promise<DirHandle | null> {
  try {
    return await (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker({ mode: 'readwrite', id: 'sarva-save' });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return null;
    throw new Error('The browser did not allow saving into that folder.');
  }
}

/** Writes files into the folder, creating sub-folders. Returns how many were written. */
export async function writeToFolder(root: DirHandle, files: { path: string; blob: () => Promise<Blob> }[], progress?: (i: number, path: string) => void): Promise<number> {
  const dirs = new Map<string, DirHandle>([['', root]]);
  const dir = async (path: string): Promise<DirHandle> => {
    const have = dirs.get(path);
    if (have) return have;
    const i = path.lastIndexOf('/');
    const parent = await dir(i > 0 ? path.slice(0, i) : '');
    const d = await parent.getDirectoryHandle(path.slice(i + 1), { create: true });
    dirs.set(path, d);
    return d;
  };
  let n = 0;
  for (const [k, f] of files.entries()) {
    const p = safePath(f.path);
    if (!p) continue;
    progress?.(k, p);
    const i = p.lastIndexOf('/');
    const d = await dir(i > 0 ? p.slice(0, i) : '');
    const h = await d.getFileHandle(p.slice(i + 1), { create: true });
    const w = await h.createWritable();
    await w.write(await f.blob());
    await w.close();
    n += 1;
  }
  return n;
}
