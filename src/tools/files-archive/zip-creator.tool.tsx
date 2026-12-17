import { useEffect, useMemo, useRef, useState } from 'react';
import Dropzone from '../../ui/Dropzone.tsx';
import ToolLayout, { AddButton, PrimaryButton } from '../../ui/ToolLayout.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { useRunner, useResetOn } from '../../ui/run.tsx';
import { Check, Icon, TextField, icons } from '../../ui/fields.tsx';
import { FileInput, FolderInput, useFileIntake } from '../../ui/useFileIntake.tsx';
import FileTree, { TreeSearch } from '../../ui/files/FileTree.tsx';
import { allFolders, buildTree, filesUnder, sortTree } from '../../ui/files/tree.ts';
import { makeTar, makeZip, PACKED } from '../../lib/files/archive.ts';
import { relPath } from '../../lib/files/folder.ts';
import { takeHandoff } from '../../lib/handoff.ts';
import { formatBytes, safeFileName } from '../../lib/format.ts';

type Format = 'zip' | 'tgz' | 'tar';
type Level = 0 | 1 | 6 | 9;

interface Item {
  path: string;
  size: number;
  file: File;
}

const EXT: Record<Format, string> = { zip: 'zip', tgz: 'tar.gz', tar: 'tar' };
const LABEL: Record<Format, string> = { zip: 'ZIP', tgz: 'TAR.GZ', tar: 'TAR' };

/** Gives each file a path no other file has. */
function unique(list: Item[], have: Set<string>): Item[] {
  return list.map((it) => {
    let p = it.path;
    let n = 2;
    while (have.has(p)) {
      const dot = it.path.lastIndexOf('.');
      const slash = it.path.lastIndexOf('/');
      p = dot > slash + 1 ? `${it.path.slice(0, dot)} (${n})${it.path.slice(dot)}` : `${it.path} (${n})`;
      n += 1;
    }
    have.add(p);
    return { ...it, path: p };
  });
}

export default function ZipCreator() {
  const [items, setItems] = useState<Item[]>([]);
  const [format, setFormat] = useState<Format>('zip');
  const [level, setLevel] = useState<Level>(6);
  const [skipPacked, setSkipPacked] = useState(true);
  const [lock, setLock] = useState(false);
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string>();
  const runner = useRunner();
  const folderRef = useRef<HTMLInputElement>(null);

  const add = (files: File[]) =>
    setItems((prev) => {
      const have = new Set(prev.map((x) => x.path));
      const next = [...prev, ...unique(files.map((f) => ({ path: relPath(f), size: f.size, file: f })), have)];
      if (!name) {
        const tops = new Set(next.map((x) => x.path.split('/')[0]));
        const top = [...tops][0];
        if (tops.size === 1 && next.some((x) => x.path.includes('/'))) setName(top);
        else if (next.length === 1) setName(next[0].file.name.replace(/\.[^.]+$/, ''));
      }
      return next;
    });
  const intake = useFileIntake(add, true);
  useEffect(() => {
    takeHandoff().then((f) => f.length && add(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const root = useMemo(() => {
    const t = buildTree(items);
    sortTree(t, 'name');
    return t;
  }, [items]);
  const [openSet, setOpenSet] = useState<Set<string>>(new Set());
  useEffect(() => setOpenSet(allFolders(root)), [root]);
  useResetOn(runner, [items, format, level, skipPacked, lock, pw, name]);

  if (!items.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <Dropzone variant="hero" title="Drop files or folders to pack" hint="Make a ZIP or TAR.GZ. Folders keep their layout." accept="*/*" folders onFiles={add} />
      </div>
    );
  }

  const total = items.reduce((n, x) => n + x.size, 0);
  const zipOnly = format === 'zip';
  const fileName = `${safeFileName(name, 'archive')}.${EXT[format]}`;
  const tooShort = zipOnly && lock && pw.length > 0 && pw.length < 8;
  const make = () =>
    runner.run(
      async (progress) => {
        const files = items.map((x) => ({ path: x.path, blob: x.file as Blob, date: new Date(x.file.lastModified) }));
        progress('Packing…');
        const blob = zipOnly
          ? await makeZip(files, { level, password: lock ? pw : undefined, skipPacked }, (done, n) => progress(n ? `Packing ${Math.round(done * 100)}%: ${n.split('/').pop()}` : 'Finishing…'))
          : await makeTar(files, format === 'tgz');
        return { name: fileName, blob };
      },
      {
        title: () => `${LABEL[format]} saved`,
        note: (f) => {
          const out = f[0]?.blob.size ?? 0;
          const pct = total ? Math.round((1 - out / total) * 100) : 0;
          return `${formatBytes(total)} → ${formatBytes(out)}${pct > 0 ? ` (${pct}% smaller)` : ''}${zipOnly && lock ? ' · locked with AES-256' : ''}`;
        },
      },
    );
  const remove = (paths: string[]) => {
    const gone = new Set(paths);
    setItems((prev) => prev.filter((x) => !gone.has(x.path)));
  };
  const packedCount = items.filter((x) => PACKED.test(x.path)).length;

  return (
    <ToolLayout
      onFiles={add}
      overlayText="Drop to add files"
      mainLabel="Files"
      actions={
        <>
          <FileInput intake={intake} accept="*/*" />
          <FolderInput inputRef={folderRef} onFiles={add} />
          <AddButton label="Add files" onClick={intake.open} />
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => folderRef.current?.click()}>
            <Icon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13h6" />
            Add folder
          </button>
          <PrimaryButton label={`Make ${LABEL[format]}`} busy={!!runner.busy} disabled={(zipOnly && lock && pw.length < 8)} onClick={make} />
        </>
      }
      panelTitle="Archive"
      panel={
        <>
          <TextField label="Name" value={name} placeholder="archive" onChange={setName} hint={fileName} />
          <Segmented label="Kind" name="format" value={format} onChange={setFormat} options={[{ value: 'zip', label: 'ZIP' }, { value: 'tgz', label: 'TAR.GZ' }, { value: 'tar', label: 'TAR' }]} />
          {zipOnly && (
            <>
              <Segmented label="Squeeze" name="level" value={level} onChange={setLevel} options={[{ value: 0, label: 'None' }, { value: 1, label: 'Fast' }, { value: 6, label: 'Normal' }, { value: 9, label: 'Most' }]} />
              {level > 0 && packedCount > 0 && <Check label="Skip photos, videos and ZIPs" hint="They're already squeezed; this saves time." checked={skipPacked} onChange={setSkipPacked} />}
              <Check label="Lock with a password" checked={lock} onChange={setLock} />
              {lock && (
                <div className="flex flex-col gap-1.5">
                  <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
                    Password
                    <span className="flex items-center gap-1.5">
                      <input className={`field min-w-0 flex-1 ${tooShort ? 'border-danger' : ''}`} type={showPw ? 'text' : 'password'} value={pw} autoComplete="new-password" onChange={(e) => setPw(e.target.value)} />
                      <button type="button" className="icon-quiet h-9 px-2 text-xs" onClick={() => setShowPw(!showPw)}>{showPw ? 'Hide' : 'Show'}</button>
                    </span>
                  </label>
                  <span className={`text-xs ${tooShort ? 'text-danger' : 'text-muted'}`}>{tooShort ? 'Use at least 8 characters.' : 'AES-256. Opens in 7-Zip, Keka, WinRAR and Sarva.'}</span>
                </div>
              )}
            </>
          )}
        </>
      }
      runner={runner}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="m-0 mr-auto text-sm text-ink2" data-count><strong className="text-ink">{items.length.toLocaleString()} {items.length === 1 ? 'file' : 'files'}</strong> · {formatBytes(total)}</p>
        <TreeSearch value={query} onChange={setQuery} />
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setItems([])}>Clear</button>
      </div>
      <FileTree
        root={root}
        label="Files to pack"
        open={openSet}
        setOpen={setOpenSet}
        active={active}
        onActivate={(n) => setActive(n.path)}
        query={query}
        rowActions={(n) => (
          <button type="button" className="icon-quiet h-7 w-7" aria-label={`Remove ${n.name}`} onClick={(e) => (e.stopPropagation(), remove(filesUnder(n)))}>
            <Icon d={icons.x} size={14} />
          </button>
        )}
      />
    </ToolLayout>
  );
}
