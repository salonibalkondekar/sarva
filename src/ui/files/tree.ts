// Turns a flat list of paths into a folder tree with sizes added up.

export interface TreeItem {
  path: string;
  size: number;
  dir?: boolean;
}

export interface TNode<T extends TreeItem = TreeItem> {
  path: string;
  name: string;
  dir: boolean;
  /** Bytes, including everything inside for a folder. */
  size: number;
  /** Files inside (1 for a file). */
  files: number;
  depth: number;
  children: TNode<T>[];
  item?: T;
}

export function buildTree<T extends TreeItem>(items: T[]): TNode<T> {
  const root: TNode<T> = { path: '', name: '', dir: true, size: 0, files: 0, depth: -1, children: [] };
  const dirs = new Map<string, TNode<T>>([['', root]]);
  const folder = (path: string): TNode<T> => {
    let n = dirs.get(path);
    if (n) return n;
    const i = path.lastIndexOf('/');
    const parent = folder(i > 0 ? path.slice(0, i) : '');
    n = { path, name: path.slice(i + 1), dir: true, size: 0, files: 0, depth: parent.depth + 1, children: [] };
    parent.children.push(n);
    dirs.set(path, n);
    return n;
  };
  for (const it of items) {
    const p = it.path.replace(/\/+$/, '');
    if (!p) continue;
    if (it.dir) {
      folder(p).item = it;
      continue;
    }
    const i = p.lastIndexOf('/');
    const parent = folder(i > 0 ? p.slice(0, i) : '');
    parent.children.push({ path: p, name: p.slice(i + 1), dir: false, size: it.size, files: 1, depth: parent.depth + 1, children: [], item: it });
  }
  const sum = (n: TNode<T>) => {
    if (!n.dir) return;
    n.size = 0;
    n.files = 0;
    for (const c of n.children) {
      sum(c);
      n.size += c.size;
      n.files += c.files;
    }
  };
  sum(root);
  return root;
}

export type SortKey = 'name' | 'size';

export function sortTree<T extends TreeItem>(n: TNode<T>, key: SortKey): void {
  n.children.sort((a, b) => (a.dir !== b.dir ? (a.dir ? -1 : 1) : key === 'size' ? b.size - a.size || a.name.localeCompare(b.name) : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })));
  for (const c of n.children) sortTree(c, key);
}

/** The rows to show, given which folders are open. */
export function visibleRows<T extends TreeItem>(root: TNode<T>, open: Set<string>, filter?: (n: TNode<T>) => boolean): TNode<T>[] {
  const out: TNode<T>[] = [];
  const keep = filter ? new Set<TNode<T>>() : null;
  if (filter && keep) {
    const mark = (n: TNode<T>): boolean => {
      let any = !n.dir && filter(n);
      for (const c of n.children) if (mark(c)) any = true;
      if (any) keep.add(n);
      return any;
    };
    mark(root);
  }
  const walk = (n: TNode<T>) => {
    for (const c of n.children) {
      if (keep && !keep.has(c)) continue;
      out.push(c);
      if (c.dir && (keep || open.has(c.path))) walk(c);
    }
  };
  walk(root);
  return out;
}

/** Every file path under a node. */
export function filesUnder<T extends TreeItem>(n: TNode<T>): string[] {
  if (!n.dir) return [n.path];
  return n.children.flatMap((c) => filesUnder(c));
}

/** Folder paths down to the given depth, to open by default. */
export function foldersTo<T extends TreeItem>(root: TNode<T>, depth: number): Set<string> {
  const s = new Set<string>();
  const walk = (n: TNode<T>) => {
    for (const c of n.children) if (c.dir && c.depth < depth) {
      s.add(c.path);
      walk(c);
    }
  };
  walk(root);
  return s;
}

export function allFolders<T extends TreeItem>(root: TNode<T>): Set<string> {
  return foldersTo(root, Infinity);
}
