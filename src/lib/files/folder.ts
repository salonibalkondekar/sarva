// Files keep the folder path they came from, whether picked with a folder
// picker (webkitRelativePath) or dragged in as a folder (walked here).

const paths = new WeakMap<File, string>();
const JUNK = /^(\.DS_Store|Thumbs\.db|desktop\.ini|\._.*)$/i;

/** The file's path inside the folder it came from, or just its name. */
export function relPath(f: File): string {
  return paths.get(f) || (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
}

export function setRelPath(f: File, p: string): File {
  paths.set(f, p);
  return f;
}

/** The folder part of a path ("" for a loose file). */
export function dirOf(p: string): string {
  const i = p.lastIndexOf('/');
  return i > 0 ? p.slice(0, i) : '';
}

export function isJunk(name: string): boolean {
  return JUNK.test(name);
}

type Entry = FileSystemEntry;

function readAll(dir: FileSystemDirectoryEntry): Promise<Entry[]> {
  const reader = dir.createReader();
  const all: Entry[] = [];
  return new Promise((resolve, reject) => {
    const next = () =>
      reader.readEntries((batch) => {
        if (!batch.length) return resolve(all);
        all.push(...batch);
        next();
      }, reject);
    next();
  });
}

async function walk(entry: Entry, prefix: string, out: File[]): Promise<void> {
  if (entry.isFile) {
    if (isJunk(entry.name)) return;
    const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
    out.push(setRelPath(file, prefix + entry.name));
  } else if (entry.isDirectory) {
    for (const child of await readAll(entry as FileSystemDirectoryEntry)) await walk(child, `${prefix}${entry.name}/`, out);
  }
}

/**
 * Reads what was dropped. Must be called during the drop event: folders are
 * walked, and every file inside keeps its path.
 */
export function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const plain = Array.from(dt.files);
  const entries = Array.from(dt.items ?? [])
    .filter((i) => i.kind === 'file')
    .map((i) => (typeof i.webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null));
  if (!entries.some((e) => e?.isDirectory)) return Promise.resolve(plain);
  return (async () => {
    const out: File[] = [];
    for (const [k, e] of entries.entries()) {
      if (e) await walk(e, '', out);
      else if (plain[k]) out.push(plain[k]);
    }
    return out;
  })();
}

/** Files from a folder picker, without system clutter. */
export function filesFromPicker(list: FileList | null): File[] {
  return Array.from(list ?? []).filter((f) => !isJunk(f.name));
}
