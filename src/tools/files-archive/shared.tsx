import { useEffect, useState, type ReactNode } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import { openArchive, PasswordError, unsafePath, type ArcEntry, type Opened } from '../../lib/files/archive.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes } from '../../lib/format.ts';
import { Icon, icons } from '../../ui/fields.tsx';
import { Note, Pill } from '../pdf-inspect/common.tsx';

export const CLUTTER = /(^|\/)(__MACOSX(\/|$)|\.DS_Store$|Thumbs\.db$|desktop\.ini$|\._)/i;

export interface Loaded {
  file: File;
  arc: Opened;
  /** Changes whenever the password is accepted, so views re-read. */
  stamp: number;
}

/** Drop box, then the opened archive. Handles damaged files and asks again on failure. */
export function OneArchive({ dropTitle, dropHint, accept, children }: { dropTitle: string; dropHint?: string; accept: string; children: (l: Loaded, open: (f: File[]) => void, clear: () => void, unlocked: () => void) => ReactNode }) {
  const [l, setL] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setBusy(`Opening ${f.name}…`);
    setError('');
    try {
      const arc = await openArchive(f);
      setL((prev) => {
        prev?.arc.close();
        return { file: f, arc, stamp: 0 };
      });
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : 'This archive could not be opened.');
    } finally {
      setBusy('');
    }
  };
  useEffect(() => {
    takeHandoff().then((f) => {
      if (f.length) void open(f);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => l?.arc.close(), [l]);
  if (!l) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title={dropTitle} hint={dropHint} accept={accept} multiple={false} onFiles={open} />
        {busy && <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />{busy}</p>}
        {error && <p role="alert" className="m-0 max-w-xl rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
      </div>
    );
  }
  return <>{children(l, open, () => (l.arc.close(), setL(null)), () => setL({ ...l, stamp: l.stamp + 1 }))}</>;
}

export function useUnlocked(l: Loaded): boolean {
  return !l.arc.locked || l.stamp > 0;
}

/** Asks for the password when files are locked. */
export function PasswordBar({ l, onUnlock }: { l: Loaded; onUnlock: () => void }) {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [state, setState] = useState<'idle' | 'checking' | 'wrong'>('idle');
  if (!l.arc.locked || l.stamp > 0) return null;
  if (l.arc.cantUnlock) {
    return <Note tone="warn">The files in this {l.arc.format} are locked with a password. Sarva can show what's inside, but unlocking {l.arc.format} passwords isn't possible in the browser yet. Locked ZIP files do work.</Note>;
  }
  const go = async () => {
    if (!pw) return;
    setState('checking');
    const ok = await l.arc.tryPassword(pw);
    setState(ok ? 'idle' : 'wrong');
    if (ok) onUnlock();
  };
  return (
    <form className="flex flex-wrap items-center gap-2 rounded-xl border border-[#f59e0b66] bg-[#f59e0b14] px-3.5 py-2.5" onSubmit={(e) => (e.preventDefault(), go())} data-password>
      <Icon d={icons.lock} />
      <span className="text-[13px] font-medium text-ink">Locked with a password</span>
      <input className="field h-8 min-w-40 flex-1 text-[13px]" type={show ? 'text' : 'password'} aria-label="Password" placeholder="Password" value={pw} autoComplete="off" onChange={(e) => (setPw(e.target.value), setState('idle'))} />
      <button type="button" className="icon-quiet h-8 px-2 text-xs" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
      <button type="submit" className="btn btn-primary h-8 px-3 text-[13px]" disabled={!pw || state === 'checking'}>{state === 'checking' ? 'Checking…' : 'Unlock'}</button>
      {state === 'wrong' && <span role="alert" className="w-full text-[13px] font-medium text-danger">That password is not right.</span>}
    </form>
  );
}

/** One line about the archive: name, kind, counts and how well it's packed. */
export function Summary({ l, right }: { l: Loaded; right?: ReactNode }) {
  const files = l.arc.entries.filter((e) => !e.dir);
  const size = files.reduce((n, e) => n + e.size, 0);
  const hasPacked = files.length > 0 && files.every((e) => e.packed !== undefined);
  const packed = hasPacked ? files.reduce((n, e) => n + (e.packed ?? 0), 0) : l.file.size;
  const saved = size > 0 ? Math.round((1 - packed / size) * 100) : 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-summary>
      <p className="m-0 mr-auto min-w-0 text-sm text-ink2">
        <strong className="mr-2 inline-block max-w-full truncate align-bottom text-ink">{l.file.name}</strong>
        <Pill>{l.arc.format}</Pill>
        <span className="ml-2 whitespace-nowrap">{files.length.toLocaleString()} {files.length === 1 ? 'file' : 'files'} · {formatBytes(size)} unpacked{size > 0 && saved > 0 ? ` · ${saved}% smaller packed` : ''}</span>
      </p>
      {right}
    </div>
  );
}

/** Warnings worth knowing before unpacking. */
export function Warnings({ l }: { l: Loaded }) {
  const bad = l.arc.entries.filter((e) => e.raw && unsafePath(e.raw));
  const files = l.arc.entries.filter((e) => !e.dir);
  const size = files.reduce((n, e) => n + e.size, 0);
  const ratio = size / Math.max(1, l.file.size);
  const progs = files.filter((e) => /\.(exe|msi|bat|cmd|scr|vbs|js|jse|ps1|com|pif|lnk|app|dmg|pkg|apk|jar)$/i.test(e.name));
  const out: ReactNode[] = [];
  if (bad.length) out.push(<Note key="slip" tone="warn">{bad.length === 1 ? 'One file has' : `${bad.length} files have`} a path that tries to climb out of the folder ({bad[0].raw}). Sarva saves {bad.length === 1 ? 'it' : 'them'} safely inside the folder instead.</Note>);
  if (ratio > 100 && size > 100 * 1024 * 1024) out.push(<Note key="bomb" tone="warn">This archive grows {Math.round(ratio).toLocaleString()} times bigger when unpacked ({formatBytes(size)}). That can fill a disk; pick only the files you need.</Note>);
  if (progs.length) out.push(<Note key="prog">{progs.length === 1 ? `"${progs[0].name}" is a program or script.` : `${progs.length} files are programs or scripts.`} Only run {progs.length === 1 ? 'it' : 'them'} if you trust where this archive came from.</Note>);
  return out.length ? <div className="flex flex-col gap-2">{out}</div> : null;
}

/** Reads an entry, turning a wrong password into a plain message. */
export async function readEntry(e: ArcEntry, onProgress?: (p: number) => void): Promise<Blob> {
  try {
    return await e.read(onProgress);
  } catch (err) {
    if (err instanceof PasswordError) throw err;
    throw err instanceof Error ? err : new Error(`"${e.name}" could not be unpacked.`);
  }
}

/** How much smaller a file is inside the archive, e.g. "−78%". Blank when it isn't smaller. */
export const ratioText = (e: { size: number; packed?: number; dir?: boolean }) => {
  if (e.packed === undefined || !e.size || e.dir) return '';
  const pct = Math.round((1 - e.packed / e.size) * 100);
  return pct > 0 ? `−${pct}%` : '';
};
