import { useMemo, useState } from 'react';
import ToolLayout, { PrimaryButton } from '../../ui/ToolLayout.tsx';
import { useRunner, useResetOn, type OutFile } from '../../ui/run.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import FileTree, { TreeSearch } from '../../ui/files/FileTree.tsx';
import { buildTree, foldersTo, sortTree } from '../../ui/files/tree.ts';
import { ARCHIVE_ACCEPT, ZIP_ACCEPT, safePath, type ArcEntry } from '../../lib/files/archive.ts';
import { canSaveToFolder, pickFolder, writeToFolder } from '../../lib/files/save.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';
import { CLUTTER, OneArchive, PasswordBar, Summary, Warnings, ratioText, readEntry, type Loaded } from './shared.tsx';

const PRESET: Record<string, { title: string; hint: string; accept: string }> = {
  'zip-extractor': { title: 'Drop a ZIP to unpack it', hint: 'Locked ZIPs work too. Pick the files you want, or save them all.', accept: ZIP_ACCEPT + ',' + ARCHIVE_ACCEPT },
  'extract-archive': { title: 'Drop a RAR, 7z or TAR to unpack it', hint: 'Also GZ, BZ2, XZ, ISO, CAB and ZIP. Save the files, or turn the archive into a ZIP.', accept: ARCHIVE_ACCEPT },
};

function Extract({ l, open, clear, unlocked }: { l: Loaded; open: (f: File[]) => void; clear: () => void; unlocked: () => void }) {
  const runner = useRunner();
  const entries = l.arc.entries;
  const byPath = useMemo(() => new Map(entries.map((e) => [e.path, e])), [entries]);
  const hasClutter = entries.some((e) => !e.dir && CLUTTER.test(e.path));
  const [skipClutter, setSkipClutter] = useState(true);
  const [keepFolders, setKeepFolders] = useState(true);
  const root = useMemo(() => {
    const t = buildTree(entries.filter((e) => !(skipClutter && CLUTTER.test(e.path))));
    sortTree(t, 'name');
    return t;
  }, [entries, skipClutter]);
  const files = useMemo(() => entries.filter((e) => !e.dir && !(skipClutter && CLUTTER.test(e.path))), [entries, skipClutter]);
  const [open_, setOpen] = useState(() => foldersTo(root, 1));
  const [sel, setSel] = useState<Set<string>>(() => new Set(files.map((e) => e.path)));
  const [active, setActive] = useState<string>();
  const [query, setQuery] = useState('');
  const [folderNote, setFolderNote] = useState('');
  const locked = l.arc.locked && l.stamp === 0;
  const picked = files.filter((e) => sel.has(e.path));
  const pickedSize = picked.reduce((n, e) => n + e.size, 0);
  useResetOn(runner, [sel, keepFolders, skipClutter]);

  const outName = (e: ArcEntry) => (keepFolders ? safePath(e.path) : e.name) || e.name;
  const saveOne = async (e: ArcEntry) => {
    try {
      runner.setError('');
      downloadBlob(await readEntry(e), e.name);
    } catch (err) {
      runner.setError(err instanceof Error ? err.message : 'This file could not be unpacked.');
    }
  };
  const save = () =>
    runner.run(
      async (progress) => {
        const out: OutFile[] = [];
        for (const [k, e] of picked.entries()) {
          progress(`Unpacking ${k + 1} of ${picked.length}: ${e.name}`);
          // One file is saved on its own, under its own name.
          out.push({ name: picked.length === 1 ? e.name : outName(e), blob: await readEntry(e) });
        }
        return out;
      },
      { zipName: `${baseName(l.file.name.replace(/\.tar\.(gz|bz2|xz)$/i, '.tar'))}.zip`, title: (f) => (f.length > 1 ? `${f.length} files saved as a ZIP` : 'File saved') },
    );
  const toFolder = async () => {
    setFolderNote('');
    runner.setError('');
    try {
      const dir = await pickFolder();
      if (!dir) return;
      const n = await writeToFolder(dir, picked.map((e) => ({ path: outName(e), blob: () => readEntry(e) })), (i, p) => setFolderNote(`Saving ${i + 1} of ${picked.length}: ${p}`));
      setFolderNote(`${n} ${n === 1 ? 'file' : 'files'} saved into the folder.`);
    } catch (err) {
      setFolderNote('');
      runner.setError(err instanceof Error ? err.message : 'The files could not be saved into that folder.');
    }
  };

  const nothing = !picked.length;
  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to open this archive instead"
      mainLabel="Archive"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={clear}>Change file</button>
          {canSaveToFolder() && <button type="button" className="btn btn-ghost" disabled={nothing || locked || !!runner.busy} onClick={toFolder}>Save into a folder…</button>}
          <PrimaryButton label={picked.length === files.length && files.length > 1 ? 'Save all' : picked.length === 1 ? 'Save 1 file' : `Save ${picked.length} files`} busy={!!runner.busy} disabled={nothing || locked} onClick={save} />
        </>
      }
      panel={
        <>
          <div className="flex flex-col gap-0.5" data-picked>
            <span className="text-xs font-medium text-muted">Picked</span>
            <span className="h-display text-xl font-semibold tabular-nums text-ink">{picked.length.toLocaleString()} of {files.length.toLocaleString()}</span>
            <span className="text-xs text-muted">{formatBytes(pickedSize)} unpacked{picked.length > 1 ? ', saved as one ZIP' : ''}</span>
          </div>
          <Check label="Keep folders" checked={keepFolders} onChange={setKeepFolders} />
          {hasClutter && <Check label="Leave out system clutter" hint="__MACOSX and .DS_Store files" checked={skipClutter} onChange={(v) => { setSkipClutter(v); if (v) setSel((s) => new Set([...s].filter((p) => !CLUTTER.test(p)))); }} />}
          {l.arc.comment && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted">Note in the archive</span>
              <p className="m-0 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-surface2 p-2 text-xs text-ink2">{l.arc.comment}</p>
            </div>
          )}
          {folderNote && <p role="status" className="m-0 rounded-xl bg-accent-soft p-3 text-sm font-medium text-ink" data-folder-note>{folderNote}</p>}
        </>
      }
      panelTitle="Unpack"
      runner={runner}
    >
      <Summary l={l} />
      <PasswordBar l={l} onUnlock={unlocked} />
      <Warnings l={l} />
      <div className="flex flex-wrap items-center gap-1.5">
        <TreeSearch value={query} onChange={setQuery} />
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setSel(new Set(files.map((e) => e.path)))}>Pick all</button>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setSel(new Set())}>Pick none</button>
      </div>
      <FileTree
        root={root}
        label="Files in the archive"
        open={open_}
        setOpen={setOpen}
        active={active}
        onActivate={(n) => setActive(n.path)}
        selected={sel}
        onSelect={(paths, on) => setSel((s) => {
          const n = new Set(s);
          for (const p of paths) on ? n.add(p) : n.delete(p);
          return n;
        })}
        query={query}
        extra={(n) => (n.dir ? '' : ratioText(byPath.get(n.path) ?? { size: 0 }))}
        flag={(n) => (byPath.get(n.path)?.encrypted && !n.dir ? <span className="flex-none text-muted" title="Locked"><Icon d={icons.lock} size={12} /></span> : null)}
        rowActions={(n) =>
          n.dir ? null : (
            <button type="button" className="icon-quiet h-7 w-7" aria-label={`Save ${n.name}`} disabled={locked} onClick={(e) => (e.stopPropagation(), saveOne(byPath.get(n.path)!))}>
              <Icon d={icons.download} size={14} />
            </button>
          )
        }
      />
    </ToolLayout>
  );
}

export default function ArchiveExtract({ slug }: { slug: string }) {
  const p = PRESET[slug] ?? PRESET['zip-extractor'];
  return (
    <OneArchive dropTitle={p.title} dropHint={p.hint} accept={p.accept}>
      {(l, open, clear, unlocked) => <Extract key={`${l.file.name}:${l.file.size}:${l.file.lastModified}`} l={l} open={open} clear={clear} unlocked={unlocked} />}
    </OneArchive>
  );
}
