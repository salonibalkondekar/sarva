import { useEffect, useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import FileTree, { TreeSearch } from '../../ui/files/FileTree.tsx';
import { buildTree, foldersTo, sortTree, type SortKey, type TNode } from '../../ui/files/tree.ts';
import { AddFileButtons, FilesDrop, useFileList, type ListItem } from '../../ui/files/FileList.tsx';
import { BarList, fmtSize, type Bar } from '../../ui/files/charts.tsx';
import { SortToggle } from '../files-archive/archive-browser.tool.tsx';
import { Card, Stats, csvFile, jsonFile } from '../pdf-inspect/common.tsx';
import { kindFromName, KIND_LABEL, extOf } from '../../lib/files/magic.ts';
import { downloadBlob } from '../../lib/download.ts';

type Item = ListItem & { size: number };

/** The folder as text, like the "tree" command, with sizes. */
function treeText(root: TNode<Item>, fmt: (n: number) => string): string {
  const out: string[] = [];
  const walk = (n: TNode<Item>, prefix: string) => {
    n.children.forEach((c, i) => {
      const last = i === n.children.length - 1;
      out.push(`${prefix}${last ? '└── ' : '├── '}${c.name}${c.dir ? '/' : ''}  (${fmt(c.size)}${c.dir ? `, ${c.files} ${c.files === 1 ? 'file' : 'files'}` : ''})`);
      if (c.dir) walk(c, prefix + (last ? '    ' : '│   '));
    });
  };
  const top = root.children.length === 1 && root.children[0].dir ? root.children[0] : root;
  out.push(`${top.name || '.'}/  (${fmt(top.size)}, ${top.files} files)`);
  walk(top, '');
  return `${out.join('\n')}\n`;
}

function toJson(n: TNode<Item>): unknown {
  return n.dir ? { name: n.name, size: n.size, files: n.files, children: n.children.map(toJson) } : { name: n.name, size: n.size, modified: n.item ? new Date(n.item.file.lastModified).toISOString() : undefined };
}

export default function FolderOverview() {
  const list = useFileList();
  const [sort, setSort] = useState<SortKey>('size');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string>();
  const fmt = (n: number) => fmtSize(n, 1000);
  const items: Item[] = useMemo(() => list.items.map((x) => ({ ...x, size: x.file.size })), [list.items]);
  const root = useMemo(() => {
    const t = buildTree(items);
    sortTree(t, sort);
    return t;
  }, [items, sort]);
  const [openSet, setOpenSet] = useState<Set<string>>(new Set());
  useEffect(() => setOpenSet(foldersTo(root, 1)), [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const facts = useMemo(() => {
    let folders = 0;
    let deepest = 0;
    const walk = (n: TNode<Item>) => {
      for (const c of n.children) {
        if (c.dir) {
          folders += 1;
          walk(c);
        } else deepest = Math.max(deepest, c.depth);
      }
    };
    walk(root);
    const times = items.map((x) => x.file.lastModified).sort((a, b) => a - b);
    return {
      folders,
      deepest,
      empty: items.filter((x) => x.size === 0).length,
      hidden: items.filter((x) => x.path.split('/').some((p) => p.startsWith('.'))).length,
      oldest: times[0],
      newest: times[times.length - 1],
    };
  }, [root, items]);
  const kinds = useMemo((): Bar[] => {
    const m = new Map<string, Bar>();
    for (const it of items) {
      const k = KIND_LABEL[kindFromName(it.file.name)];
      const b = m.get(k) ?? { label: k, value: 0, count: 0 };
      b.value += it.size;
      b.count += 1;
      m.set(k, b);
    }
    return [...m.values()].sort((a, b) => b.value - a.value);
  }, [items]);
  const biggestFolders = useMemo(() => {
    const all: TNode<Item>[] = [];
    const walk = (n: TNode<Item>) => n.children.forEach((c) => c.dir && (all.push(c), walk(c)));
    walk(root);
    // Leave out folders that only hold one other folder (they'd repeat it).
    return all.filter((f) => !(f.children.length === 1 && f.children[0].dir)).sort((a, b) => b.size - a.size).slice(0, 6);
  }, [root]);

  if (!items.length) return <FilesDrop title="Drop a folder to see what's in it" hint="Every sub-folder with its size and file count, biggest first." onFiles={list.add} />;

  const name = (root.children.length === 1 && root.children[0].dir ? root.children[0].name : 'folder') || 'folder';
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' });

  return (
    <ToolLayout
      onFiles={list.add}
      overlayText="Drop to add files"
      mainLabel="Folder"
      wide
      actions={
        <>
          <AddFileButtons onFiles={list.add} />
          <button type="button" className="btn btn-ghost" onClick={() => { const f = jsonFile(`${name} tree.json`, toJson(root)); downloadBlob(f.blob, f.name); }}>Save JSON</button>
          <button type="button" className="btn btn-ghost" onClick={() => { const f = csvFile(`${name} files.csv`, [['Path', 'Size (bytes)', 'Kind', 'Extension', 'Modified'], ...items.map((x) => [x.path, x.size, KIND_LABEL[kindFromName(x.file.name)], extOf(x.file.name), new Date(x.file.lastModified).toISOString()])]); downloadBlob(f.blob, f.name); }}>Save list</button>
          <button type="button" className="btn btn-primary" onClick={() => downloadBlob(new Blob([treeText(root, fmt)], { type: 'text/plain' }), `${name} tree.txt`)}>Save tree</button>
        </>
      }
      panelTitle="Overview"
      panel={
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink2">By kind</span>
            <BarList rows={kinds} format={fmt} label="Size by kind" max={7} />
          </div>
          {biggestFolders.length > 1 && (
            <div className="flex flex-col gap-1.5" data-big-folders>
              <span className="text-[13px] font-medium text-ink2">Biggest folders</span>
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {biggestFolders.map((f) => (
                  <li key={f.path}>
                    <button type="button" className="flex w-full items-center gap-2 rounded-lg border-0 bg-transparent px-1.5 py-1 text-left text-[13px] hover:bg-surface2" onClick={() => { const s = new Set(openSet); f.path.split('/').forEach((_, i, a) => s.add(a.slice(0, i + 1).join('/'))); setOpenSet(s); setActive(f.path); }}>
                      <span className="min-w-0 flex-1 truncate text-ink" title={f.path}>{f.path}</span>
                      <span className="flex-none tabular-nums text-ink2">{fmt(f.size)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="m-0 text-xs text-muted">Files dated {day(facts.oldest)} to {day(facts.newest)}.</p>
          <button type="button" className="btn btn-ghost self-start" onClick={list.clear}>Clear</button>
        </>
      }
    >
      <Stats
        items={[
          { label: 'Files', value: items.length.toLocaleString() },
          { label: 'Folders', value: facts.folders.toLocaleString() },
          { label: 'Total size', value: fmt(root.size) },
          { label: 'Deepest', value: `${facts.deepest} ${facts.deepest === 1 ? 'level' : 'levels'}` },
          { label: 'Empty files', value: facts.empty.toLocaleString() },
          { label: 'Hidden files', value: facts.hidden.toLocaleString(), hint: 'Names starting with a dot' },
        ]}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <TreeSearch value={query} onChange={setQuery} />
        <SortToggle value={sort} onChange={setSort} />
      </div>
      <FileTree root={root} label="Folder contents" open={openSet} setOpen={setOpenSet} active={active} onActivate={(n) => setActive(n.path)} query={query} bars height="max(300px, calc(100vh - 330px))" />
    </ToolLayout>
  );
}
