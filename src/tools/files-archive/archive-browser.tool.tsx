import { useEffect, useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { useRunner, type OutFile } from '../../ui/run.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import FileTree, { TreeSearch } from '../../ui/files/FileTree.tsx';
import FilePreview from '../../ui/files/FilePreview.tsx';
import { buildTree, foldersTo, sortTree, type SortKey } from '../../ui/files/tree.ts';
import { ARCHIVE_ACCEPT, openArchive, safePath, type ArcEntry, type Opened } from '../../lib/files/archive.ts';
import { kindFromName, KIND_LABEL, type Kind } from '../../lib/files/magic.ts';
import { baseName, formatBytes } from '../../lib/format.ts';
import { downloadBlob } from '../../lib/download.ts';
import { CLUTTER, OneArchive, PasswordBar, Summary, Warnings, ratioText, readEntry, type Loaded } from './shared.tsx';

interface Level {
  name: string;
  arc: Opened;
  file: File;
}

function Browse({ l, open, clear, unlocked }: { l: Loaded; open: (f: File[]) => void; clear: () => void; unlocked: () => void }) {
  const runner = useRunner();
  // Archives opened from inside this one, deepest last.
  const [stack, setStack] = useState<Level[]>([]);
  const here = stack.length ? stack[stack.length - 1] : { name: l.file.name, arc: l.arc, file: l.file };
  const entries = here.arc.entries;
  const byPath = useMemo(() => new Map(entries.map((e) => [e.path, e])), [entries]);
  const [sort, setSort] = useState<SortKey>('name');
  const root = useMemo(() => {
    const t = buildTree(entries.filter((e) => !CLUTTER.test(e.path)));
    sortTree(t, sort);
    return t;
  }, [entries, sort]);
  const [openSet, setOpenSet] = useState(() => foldersTo(root, 1));
  useEffect(() => setOpenSet(foldersTo(root, 1)), [here.arc]); // eslint-disable-line react-hooks/exhaustive-deps
  const [active, setActive] = useState<string>();
  const [query, setQuery] = useState('');
  const [blob, setBlob] = useState<{ path: string; blob: Blob } | null>(null);
  const [err, setErr] = useState('');
  const locked = here.arc.locked && (stack.length ? false : l.stamp === 0);
  const entry = active ? byPath.get(active) : undefined;

  useEffect(() => {
    setBlob(null);
    setErr('');
    if (!entry || entry.dir || locked) return;
    let live = true;
    readEntry(entry).then((b) => live && setBlob({ path: entry.path, blob: b })).catch((e) => live && setErr(e instanceof Error ? e.message : 'This file could not be opened.'));
    return () => {
      live = false;
    };
  }, [entry, locked, l.stamp]);

  // Pick the first file so the preview isn't empty.
  useEffect(() => {
    if (active && byPath.has(active)) return;
    const firstFile = (n: typeof root): string | undefined => {
      for (const c of n.children) {
        if (!c.dir) return c.path;
        const f = firstFile(c);
        if (f) return f;
      }
      return undefined;
    };
    setActive(firstFile(root));
  }, [root]); // eslint-disable-line react-hooks/exhaustive-deps

  const files = entries.filter((e) => !e.dir && !CLUTTER.test(e.path));
  const kinds = useMemo(() => {
    const m = new Map<Kind, { n: number; size: number }>();
    for (const e of files) {
      const k = kindFromName(e.name);
      const v = m.get(k) ?? { n: 0, size: 0 };
      v.n += 1;
      v.size += e.size;
      m.set(k, v);
    }
    return [...m.entries()].sort((a, b) => b[1].size - a[1].size);
  }, [files]);

  const dive = async () => {
    if (!blob || !entry) return;
    try {
      const f = new File([blob.blob], entry.name, { lastModified: entry.date?.getTime() });
      const arc = await openArchive(f);
      setStack((s) => [...s, { name: entry.name, arc, file: f }]);
      setActive(undefined);
      setQuery('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'This archive could not be opened.');
    }
  };
  const back = (depth: number) => {
    setStack((s) => {
      s.slice(depth).forEach((x) => x.arc.close());
      return s.slice(0, depth);
    });
    setActive(undefined);
  };
  const saveAll = () =>
    runner.run(
      async (progress) => {
        const out: OutFile[] = [];
        for (const [k, e] of files.entries()) {
          progress(`Unpacking ${k + 1} of ${files.length}: ${e.name}`);
          out.push({ name: safePath(e.path) || e.name, blob: await readEntry(e) });
        }
        return out;
      },
      { zipName: `${baseName(here.name.replace(/\.tar\.(gz|bz2|xz)$/i, '.tar'))}.zip` },
    );

  return (
    <ToolLayout
      onFiles={open}
      overlayText="Drop to open this archive instead"
      mainLabel="Archive"
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={clear}>Change file</button>
          <button type="button" className="btn btn-ghost" disabled={!blob || !entry} onClick={() => blob && entry && downloadBlob(blob.blob, entry.name)}>Save this file</button>
          <button type="button" className="btn btn-primary" disabled={locked || !files.length || !!runner.busy} onClick={saveAll}>
            <Icon d={icons.download} />
            {runner.busy ? 'Working…' : 'Save all'}
          </button>
        </>
      }
    >
      {stack.length > 0 ? (
        <nav aria-label="Archives opened" className="flex flex-wrap items-center gap-1 text-sm" data-crumbs>
          <button type="button" className="border-0 bg-transparent p-0 font-medium text-accent-strong underline" onClick={() => back(0)}>{l.file.name}</button>
          {stack.map((s, i) => (
            <span key={i} className="flex items-center gap-1">
              <span className="text-muted">›</span>
              {i === stack.length - 1 ? <strong className="text-ink">{s.name}</strong> : <button type="button" className="border-0 bg-transparent p-0 font-medium text-accent-strong underline" onClick={() => back(i + 1)}>{s.name}</button>}
            </span>
          ))}
        </nav>
      ) : (
        <>
          <Summary l={l} />
          <PasswordBar l={l} onUnlock={unlocked} />
          <Warnings l={l} />
        </>
      )}
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-1.5" data-kinds>
          {kinds.map(([k, v]) => (
            <span key={k} className="rounded-lg bg-surface2 px-2 py-1 text-xs text-ink2"><strong className="font-semibold text-ink">{KIND_LABEL[k]}</strong> {v.n} · {formatBytes(v.size)}</span>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-3 xl:h-[max(380px,calc(100vh-215px))] xl:flex-row">
        <div className="flex min-h-0 flex-col gap-2 xl:w-[46%] xl:flex-none">
          <div className="flex flex-wrap items-center gap-1.5">
            <TreeSearch value={query} onChange={setQuery} />
            <SortToggle value={sort} onChange={setSort} />
          </div>
          <FileTree root={root} label="Files in the archive" open={openSet} setOpen={setOpenSet} active={active} onActivate={(n) => setActive(n.path)} query={query} extra={(n) => (n.dir ? '' : ratioText(byPath.get(n.path) ?? { size: 0 }))} height="max(320px, calc(100vh - 262px))" />
        </div>
        <div className="flex h-[60vh] min-h-0 min-w-0 flex-1 flex-col gap-2 xl:h-auto">
          {entry && !entry.dir ? (
            <>
              <EntryInfo e={entry} />
              {err ? <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{err}</p> : locked ? <div className="flex flex-1 items-center justify-center rounded-xl border border-line text-sm text-muted">Unlock the archive to see this file.</div> : blob ? <FilePreview blob={blob.blob} name={entry.name} onArchive={dive} /> : <div role="status" className="flex flex-1 items-center justify-center rounded-xl border border-line text-sm text-muted">Unpacking…</div>}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line text-sm text-muted">Pick a file to see it here.</div>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}

export function SortToggle({ value, onChange }: { value: SortKey; onChange: (v: SortKey) => void }) {
  return (
    <div className="seg w-36" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="radiogroup" aria-label="Sort by">
      {(['name', 'size'] as const).map((k) => (
        <label key={k}>
          <input type="radio" className="sr-only" name="sort" checked={value === k} onChange={() => onChange(k)} />
          {k === 'name' ? 'By name' : 'By size'}
        </label>
      ))}
    </div>
  );
}

function EntryInfo({ e }: { e: ArcEntry }) {
  const parts = [formatBytes(e.size), e.packed !== undefined && e.size ? `${formatBytes(e.packed)} packed${ratioText(e) ? ` (${ratioText(e).slice(1)} smaller)` : ''}` : '', e.date && !Number.isNaN(e.date.getTime()) ? e.date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '', e.encrypted ? 'locked' : ''].filter(Boolean);
  return (
    <div className="flex flex-col" data-entry={e.path}>
      <strong className="truncate text-sm text-ink" title={e.path}>{e.path}</strong>
      <span className="text-xs text-muted">{parts.join(' · ')}</span>
    </div>
  );
}

export default function ArchiveBrowser() {
  return (
    <OneArchive dropTitle="Drop an archive to look inside" dropHint="ZIP, RAR, 7z, TAR, GZ, ISO and more. See every file without unpacking." accept={ARCHIVE_ACCEPT}>
      {(l, open, clear, unlocked) => <Browse key={`${l.file.name}:${l.file.size}:${l.file.lastModified}`} l={l} open={open} clear={clear} unlocked={unlocked} />}
    </OneArchive>
  );
}
