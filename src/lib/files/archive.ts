// Opens archives of every common kind. ZIP goes through zip.js (it handles
// passwords, both old ZipCrypto and AES, and very large files); RAR, 7z, TAR,
// ISO, CAB and the rest go through libarchive compiled to WebAssembly.
// A single gzip file (not a TAR inside) is unpacked by the browser itself.

import { href } from '../paths.ts';

export interface ArcEntry {
  /** Full path inside the archive, with "/" between folders. */
  path: string;
  name: string;
  dir: boolean;
  size: number;
  /** Size inside the archive, when the format says. */
  packed?: number;
  date?: Date;
  encrypted?: boolean;
  /** The path exactly as stored, when it had to be made safe (e.g. "../../evil.txt"). */
  raw?: string;
  /** The file's bytes. Asks for the password again if it's wrong. */
  read: (onProgress?: (p: number) => void) => Promise<Blob>;
}

export interface Opened {
  /** Plain name of the format, e.g. "ZIP" or "7-Zip". */
  format: string;
  entries: ArcEntry[];
  /** True when some files are locked with a password. */
  locked: boolean;
  /** True when the files are locked in a way the browser can't unlock (RAR and 7z passwords). */
  cantUnlock?: boolean;
  comment?: string;
  /** Checks a password against one locked file. */
  tryPassword: (pw: string) => Promise<boolean>;
  setPassword: (pw: string) => void;
  close: () => void;
}

export class PasswordError extends Error {
  constructor(msg = 'That password is not right.') {
    super(msg);
    this.name = 'PasswordError';
  }
}

export const ARCHIVE_ACCEPT = '.zip,.rar,.7z,.tar,.gz,.tgz,.bz2,.tbz2,.xz,.txz,.iso,.cab,.xar,.cpio,.deb,.rpm,.lzh,.lha,.jar,.apk,.cbz,.cbr,.cb7,.zst,.lz4,.ar,application/zip,application/x-7z-compressed,application/vnd.rar,application/x-tar,application/gzip';
export const ZIP_ACCEPT = '.zip,.jar,.apk,.cbz,.xpi,.docx,.xlsx,.pptx,.epub,.odt,.ods,.odp,application/zip';

/** Skips paths that would escape the folder they are saved into. */
export function safePath(p: string): string {
  return p
    .replace(/\\/g, '/')
    .split('/')
    .filter((s) => s && s !== '.' && s !== '..')
    .map((s) => s.replace(/[:*?"<>|\u0000-\u001f]/g, '_'))
    .join('/');
}

/** True when an entry's path tries to escape (zip-slip) or is absolute. */
export function unsafePath(p: string): boolean {
  return /(^|[\\/])\.\.([\\/]|$)/.test(p) || /^([\\/]|[a-z]:)/i.test(p);
}

const byHead = (h: Uint8Array) => {
  const s = (o: number, n: number) => String.fromCharCode(...h.subarray(o, o + n));
  if (h[0] === 0x50 && h[1] === 0x4b && (h[2] === 3 || h[2] === 5 || h[2] === 7)) return 'zip';
  if (s(0, 6) === 'Rar!\x1a\x07') return h[6] === 1 ? 'RAR 5' : 'RAR';
  if (h[0] === 0x37 && h[1] === 0x7a && h[2] === 0xbc && h[3] === 0xaf) return '7-Zip';
  if (s(257, 5) === 'ustar') return 'TAR';
  if (h[0] === 0x1f && h[1] === 0x8b) return 'gzip';
  if (s(0, 3) === 'BZh') return 'bzip2';
  if (h[0] === 0xfd && s(1, 4) === '7zXZ') return 'xz';
  if (s(0, 4) === 'MSCF') return 'CAB';
  if (s(0, 4) === 'xar!') return 'XAR';
  if (s(0, 7) === '!<arch>') return 'AR';
  if (s(0, 5) === '07070') return 'CPIO';
  if (h[0] === 0xed && h[1] === 0xab && h[2] === 0xee && h[3] === 0xdb) return 'RPM';
  if (s(2, 3) === '-lh') return 'LHA';
  if (h[0] === 0x28 && h[1] === 0xb5 && h[2] === 0x2f && h[3] === 0xfd) return 'Zstandard';
  return null;
};

const baseOf = (p: string) => p.replace(/\/+$/, '').split('/').pop() ?? p;

/** Adds folder entries the archive leaves out, so every file has its parents. */
function withFolders(list: ArcEntry[]): ArcEntry[] {
  const have = new Set(list.filter((e) => e.dir).map((e) => e.path));
  const extra: ArcEntry[] = [];
  for (const e of list) {
    const parts = e.path.split('/');
    for (let i = 1; i < parts.length; i += 1) {
      const p = parts.slice(0, i).join('/');
      if (!have.has(p)) {
        have.add(p);
        extra.push({ path: p, name: parts[i - 1], dir: true, size: 0, read: async () => new Blob([]) });
      }
    }
  }
  return [...list, ...extra];
}

async function openZip(file: Blob): Promise<Opened> {
  const zipjs = await import('@zip.js/zip.js');
  zipjs.configure({ useWebWorkers: false });
  const reader = new zipjs.ZipReader(new zipjs.BlobReader(file));
  let entries;
  try {
    entries = await reader.getEntries({ filenameValidation: 'tolerant', strictness: 'tolerant' } as Parameters<typeof reader.getEntries>[0]);
  } catch (e) {
    throw new Error(/end of central directory|zip file/i.test(String(e)) ? 'This ZIP is damaged or not finished downloading.' : 'This ZIP could not be opened.');
  }
  let password = '';
  let comment = '';
  try {
    comment = new TextDecoder().decode((reader as unknown as { comment?: Uint8Array }).comment ?? new Uint8Array());
  } catch {
    /* no comment */
  }
  const list: ArcEntry[] = entries.map((e) => {
    const stored = e.filename.replace(/\\/g, '/').replace(/\/+$/, '');
    const path = unsafePath(e.filename) ? safePath(stored) || 'unnamed' : stored;
    return {
      path,
      raw: path !== stored ? e.filename : undefined,
      name: baseOf(path),
      dir: e.directory,
      size: e.uncompressedSize,
      packed: e.compressedSize,
      date: e.lastModDate,
      encrypted: e.encrypted,
      read: async (onProgress) => {
        if (e.directory || !('getData' in e)) return new Blob([]);
        try {
          return await (e as { getData: (w: unknown, o: unknown) => Promise<Blob> }).getData(new zipjs.BlobWriter(), {
            password: e.encrypted ? password : undefined,
            onprogress: onProgress ? async (done: number, total: number) => onProgress(total ? done / total : 0) : undefined,
          });
        } catch (err) {
          const m = String((err as Error)?.message ?? err);
          if (/password/i.test(m)) throw new PasswordError(password ? 'That password is not right.' : 'This file is locked. Type the password first.');
          if (/encryption method|not supported/i.test(m)) throw new Error('This file is packed in a way the browser cannot open.');
          if (/signature|crc|invalid|corrupt/i.test(m)) throw new Error(`"${baseOf(path)}" is damaged inside the ZIP.`);
          throw err;
        }
      },
    };
  });
  const locked = list.some((e) => e.encrypted && !e.dir);
  return {
    format: 'ZIP',
    entries: withFolders(list),
    locked,
    comment: comment || undefined,
    setPassword: (pw) => (password = pw),
    tryPassword: async (pw) => {
      const probe = entries.filter((e) => e.encrypted && !e.directory).sort((a, b) => a.uncompressedSize - b.uncompressedSize)[0];
      if (!probe || !('getData' in probe)) return true;
      try {
        await (probe as { getData: (w: unknown, o: unknown) => Promise<unknown> }).getData(new zipjs.Uint8ArrayWriter(), { password: pw, checkPasswordOnly: true });
        password = pw;
        return true;
      } catch {
        return false;
      }
    },
    close: () => void reader.close().catch(() => {}),
  };
}

let inited = false;
async function libarchive() {
  const mod = await import('libarchive.js');
  if (!inited) {
    mod.Archive.init({ workerUrl: href('/vendor/libarchive/worker-bundle.js') });
    inited = true;
  }
  return mod;
}

interface LaFile {
  file: { name: string; size: number; lastModified: number; extract: () => Promise<File> };
  path: string;
}

async function openOther(file: File, format: string): Promise<Opened> {
  const { Archive } = await libarchive();
  let password = '';
  const arc = await Archive.open(file);
  let encrypted: boolean | null = null;
  try {
    encrypted = await arc.hasEncryptedData();
  } catch {
    encrypted = null;
  }
  let raw: LaFile[];
  try {
    raw = (await arc.getFilesArray()) as LaFile[];
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    // 7z and RAR files that hide even their file names need the password up front.
    if (/passphrase|password|encrypt/i.test(m)) {
      encrypted = true;
      raw = [];
    } else throw new Error(/Unrecognized archive format/i.test(m) ? 'This archive kind is not supported.' : `This ${format} file could not be opened. It may be damaged.`);
  }
  let reading = Promise.resolve();
  const build = (files: LaFile[]): ArcEntry[] =>
    files.map(({ file: cf, path }) => {
      const full = `${path}${cf.name}`.replace(/^\/+/, '');
      return {
        path: full,
        name: cf.name,
        dir: false,
        size: cf.size,
        date: cf.lastModified ? new Date(cf.lastModified * (cf.lastModified < 1e11 ? 1000 : 1)) : undefined,
        encrypted: !!encrypted,
        read: async () => {
          // libarchive reads one file at a time per archive.
          const job = reading.then(async () => {
            try {
              const f = await arc.extractSingleFile(full);
              return f as Blob;
            } catch (err) {
              const m = String((err as Error)?.message ?? err);
              if (/passphrase|password|decrypt|encrypt/i.test(m)) throw new PasswordError(password ? 'That password is not right.' : 'This file is locked. Type the password first.');
              throw new Error(`"${cf.name}" could not be unpacked. The archive may be damaged.`);
            }
          });
          reading = job.then(() => undefined, () => undefined);
          return job;
        },
      };
    });
  const result: Opened = {
    format,
    entries: withFolders(build(raw)),
    locked: !!encrypted,
    // libarchive can list locked RAR and 7z files but cannot decrypt them.
    cantUnlock: !!encrypted,
    setPassword: (pw) => {
      password = pw;
    },
    tryPassword: async () => false,
    close: () => void arc.close().catch(() => {}),
  };
  return result;
}

/** A lone .gz file: one file inside, unpacked by the browser. */
async function openGzip(file: File): Promise<Opened> {
  const inner = file.name.replace(/\.(gz|gzip)$/i, '') || 'file';
  const read = async () => {
    try {
      return await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
    } catch {
      throw new Error('This gzip file is damaged.');
    }
  };
  // The original size is stored in the last 4 bytes (modulo 4 GB).
  const tail = new DataView(await file.slice(file.size - 4).arrayBuffer());
  return {
    format: 'Gzip',
    entries: [{ path: inner, name: inner, dir: false, size: tail.getUint32(0, true), packed: file.size, date: new Date(file.lastModified), read }],
    locked: false,
    setPassword: () => {},
    tryPassword: async () => true,
    close: () => {},
  };
}

/** Opens any supported archive and lists what's inside without unpacking it. */
export async function openArchive(file: File): Promise<Opened> {
  const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  const kind = byHead(head);
  if (kind === 'zip') return openZip(file);
  if (kind === 'gzip' && !/\.(tgz|tar\.gz)$/i.test(file.name)) {
    // A gzip with a TAR inside is opened as a TAR; otherwise it's one file.
    try {
      const peek = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
      let got = new Uint8Array(0);
      while (got.length < 262) {
        const { value, done } = await peek.read();
        if (done || !value) break;
        const n = new Uint8Array(got.length + value.length);
        n.set(got);
        n.set(value, got.length);
        got = n;
      }
      void peek.cancel().catch(() => {});
      if (String.fromCharCode(...got.subarray(257, 262)) !== 'ustar') return openGzip(file);
    } catch {
      throw new Error('This gzip file is damaged.');
    }
    return openOther(file, 'TAR (gzip)');
  }
  if (kind === 'gzip') return openOther(file, 'TAR (gzip)');
  if (kind === 'bzip2' || kind === 'xz' || kind === 'Zstandard') return openOther(file, /\.t|\.tar\./i.test(file.name) ? `TAR (${kind})` : kind);
  if (kind) return openOther(file, kind);
  if (/\.iso$/i.test(file.name) || file.size > 32774) {
    const iso = new Uint8Array(await file.slice(32769, 32774).arrayBuffer());
    if (String.fromCharCode(...iso) === 'CD001') return openOther(file, 'Disc image');
  }
  if (/\.(zip|jar|apk|cbz)$/i.test(file.name)) return openZip(file);
  throw new Error("This doesn't look like an archive. Try ZIP, RAR, 7z, TAR, GZ, ISO or CAB.");
}

export interface PackFile {
  path: string;
  blob: Blob;
  date?: Date;
}

/** Already-squeezed files gain nothing from more compression. */
export const PACKED = /\.(jpe?g|png|gif|webp|avif|heic|mp[34]|m4[av]|mov|mkv|webm|aac|ogg|opus|flac|zip|rar|7z|gz|tgz|bz2|xz|zst|docx|xlsx|pptx|odt|ods|odp|epub|jar|apk|woff2?|pdf)$/i;

/** Makes a ZIP, optionally locked with AES-256. level: 0 store … 9 best. */
export async function makeZip(files: PackFile[], opts: { level: number; password?: string; skipPacked?: boolean; comment?: string }, progress?: (done: number, name: string) => void): Promise<Blob> {
  const zipjs = await import('@zip.js/zip.js');
  zipjs.configure({ useWebWorkers: false });
  const writer = new zipjs.ZipWriter(new zipjs.BlobWriter('application/zip'), {
    password: opts.password || undefined,
    encryptionStrength: 3,
    zipCrypto: false,
    bufferedWrite: false,
  });
  const total = files.reduce((n, f) => n + f.blob.size, 0) || 1;
  let done = 0;
  for (const f of files) {
    progress?.(done / total, f.path);
    const level = opts.skipPacked && PACKED.test(f.path) ? 0 : opts.level;
    await writer.add(f.path, new zipjs.BlobReader(f.blob), { level, lastModDate: f.date, useWebWorkers: false });
    done += f.blob.size;
  }
  progress?.(1, '');
  const enc = opts.comment ? new TextEncoder().encode(opts.comment) : undefined;
  return writer.close(enc);
}

// TAR is written here rather than through libarchive, whose TAR and 7z
// writers give empty files. Long or non-English names get a PAX header.
const enc = new TextEncoder();

function tarHeader(name: string, size: number, mtime: number, type: '0' | '5' | 'x'): Uint8Array<ArrayBuffer> {
  const h = new Uint8Array(512);
  const put = (s: string, off: number, len: number) => h.set(enc.encode(s).subarray(0, len), off);
  const num = (n: number, off: number, len: number) => put(`${Math.floor(n).toString(8).padStart(len - 1, '0')}\0`, off, len);
  put(name, 0, 100);
  num(type === '5' ? 0o755 : 0o644, 100, 8);
  num(0, 108, 8);
  num(0, 116, 8);
  num(size, 124, 12);
  num(mtime, 136, 12);
  h.fill(0x20, 148, 156); // checksum counts as spaces while it's worked out
  put(type, 156, 1);
  put('ustar\u000000', 257, 8);
  let sum = 0;
  for (const b of h) sum += b;
  put(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8);
  return h;
}

function paxRecord(key: string, value: string): string {
  const body = ` ${key}=${value}\n`;
  let len = enc.encode(body).length;
  len += String(len).length;
  if (String(len).length !== String(len - String(len).length).length) len += 1;
  return `${len}${body}`;
}

const pad = (n: number) => new Uint8Array((512 - (n % 512)) % 512);

/** A TAR file, or TAR.GZ when gzip is true. Folders come from the paths. */
export async function makeTar(files: PackFile[], gzip: boolean): Promise<Blob> {
  const parts: BlobPart[] = [];
  const dirs = new Set<string>();
  const entry = (path: string, size: number, mtime: number, type: '0' | '5') => {
    const bytes = enc.encode(path);
    if (bytes.length > 100 || /[^\x20-\x7e]/.test(path)) {
      const pax = enc.encode(paxRecord('path', path)) as Uint8Array<ArrayBuffer>;
      parts.push(tarHeader(`PaxHeader/${path.replace(/[^\x20-\x7e]/g, '_').slice(-80)}`, pax.length, mtime, 'x'), pax, pad(pax.length));
    }
    parts.push(tarHeader(path.replace(/[^\x20-\x7e]/g, '_').slice(0, 99), size, mtime, type));
  };
  for (const f of files) {
    const mtime = (f.date?.getTime() ?? Date.now()) / 1000;
    const segs = f.path.split('/');
    for (let i = 1; i < segs.length; i += 1) {
      const d = `${segs.slice(0, i).join('/')}/`;
      if (!dirs.has(d)) {
        dirs.add(d);
        entry(d, 0, mtime, '5');
      }
    }
    entry(f.path, f.blob.size, mtime, '0');
    parts.push(f.blob, pad(f.blob.size));
  }
  parts.push(new Uint8Array(1024));
  const tar = new Blob(parts, { type: 'application/x-tar' });
  if (!gzip) return tar;
  return new Response(tar.stream().pipeThrough(new CompressionStream('gzip'))).blob().then((b) => new Blob([b], { type: 'application/gzip' }));
}
