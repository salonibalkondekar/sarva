import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { filesUnder, visibleRows, type TNode, type TreeItem } from './tree.ts';
import { formatBytes } from '../../lib/format.ts';
import { kindFromName, type Kind } from '../../lib/files/magic.ts';

const ROW = 30;

const KIND_ICON: Partial<Record<Kind, string>> = {
  image: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15.5 9.5a1 1 0 1 0 0-.01',
  video: 'M4 6h12v12H4zM16 10l4-2v8l-4-2',
  audio: 'M9 18V6l10-2v12M9 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM19 16a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  archive: 'M5 4h14v16H5zM12 4v2M12 8v2M12 12v2M11 16h2v2h-2z',
  code: 'M9 8l-4 4 4 4M15 8l4 4-4 4',
  spreadsheet: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
};
const FILE = 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5';

export function KindIcon({ name, dir, open }: { name: string; dir?: boolean; open?: boolean }) {
  if (dir) {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" className="flex-none text-accent-strong">
        <path d={open ? 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H7l-4 9z M7 10h15l-3 9H3z' : 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'} fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  const d = KIND_ICON[kindFromName(name)] ?? FILE;
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-muted">
      <path d={d} />
    </svg>
  );
}

interface Props<T extends TreeItem> {
  root: TNode<T>;
  label: string;
  open: Set<string>;
  setOpen: (s: Set<string>) => void;
  /** The row that's shown on the right, if any. */
  active?: string;
  onActivate?: (n: TNode<T>) => void;
  /** Ticked file paths. Leave out for a tree without ticks. */
  selected?: Set<string>;
  onSelect?: (paths: string[], on: boolean) => void;
  query?: string;
  /** Small right-hand column, e.g. compressed size. */
  extra?: (n: TNode<T>) => ReactNode;
  /** Show a bar for each row's share of the whole. */
  bars?: boolean;
  /** Buttons at the end of a row (shown on hover and for the active row). */
  rowActions?: (n: TNode<T>) => ReactNode;
  /** Marks rows, e.g. a warning. */
  flag?: (n: TNode<T>) => ReactNode;
  /** CSS height of the list. */
  height?: string;
}

/** A folder tree with sizes, folding, ticks and keyboard moves. Draws only the rows in view. */
export default function FileTree<T extends TreeItem>(p: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [view, setView] = useState(400);
  const q = (p.query ?? '').trim().toLowerCase();
  const rows = useMemo(() => visibleRows(p.root, p.open, q ? (n) => n.path.toLowerCase().includes(q) : undefined), [p.root, p.open, q]);
  const activeIdx = rows.findIndex((r) => r.path === p.active);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setView(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (top > rows.length * ROW) setTop(0);
  }, [rows.length, top]);

  const toggle = (path: string) => {
    const s = new Set(p.open);
    if (s.has(path)) s.delete(path);
    else s.add(path);
    p.setOpen(s);
  };
  const reveal = (i: number) => {
    const el = box.current;
    if (!el || i < 0) return;
    if (i * ROW < el.scrollTop) el.scrollTop = i * ROW;
    else if ((i + 1) * ROW > el.scrollTop + el.clientHeight) el.scrollTop = (i + 1) * ROW - el.clientHeight;
  };
  const tickState = (n: TNode<T>): boolean | 'some' => {
    if (!p.selected) return false;
    if (!n.dir) return p.selected.has(n.path);
    const all = filesUnder(n);
    if (!all.length) return false;
    const on = all.filter((x) => p.selected!.has(x)).length;
    return on === 0 ? false : on === all.length ? true : 'some';
  };

  const key = (e: React.KeyboardEvent) => {
    if (!rows.length) return;
    const i = Math.max(0, activeIdx);
    const r = rows[i];
    const go = (k: number) => {
      e.preventDefault();
      const n = Math.max(0, Math.min(rows.length - 1, k));
      p.onActivate?.(rows[n]);
      reveal(n);
    };
    if (e.key === 'ArrowDown') go(activeIdx + 1);
    else if (e.key === 'ArrowUp') go(activeIdx - 1);
    else if (e.key === 'ArrowRight' && r.dir && !p.open.has(r.path)) (e.preventDefault(), toggle(r.path));
    else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (r.dir && p.open.has(r.path)) toggle(r.path);
      else {
        const parent = r.path.slice(0, Math.max(0, r.path.lastIndexOf('/')));
        if (parent) go(rows.findIndex((x) => x.path === parent));
      }
    } else if (e.key === ' ' && p.onSelect) {
      e.preventDefault();
      p.onSelect(filesUnder(r), tickState(r) !== true);
    } else if (e.key === 'Enter' && r.dir) (e.preventDefault(), toggle(r.path));
  };

  const first = Math.max(0, Math.floor(top / ROW) - 8);
  const last = Math.min(rows.length, Math.ceil((top + view) / ROW) + 8);
  const total = p.root.size || 1;

  return (
    <div
      ref={box}
      role="tree"
      aria-label={p.label}
      aria-multiselectable={p.selected ? true : undefined}
      tabIndex={0}
      onKeyDown={key}
      onScroll={(e) => setTop(e.currentTarget.scrollTop)}
      className="relative overflow-auto rounded-xl border border-line bg-surface text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent"
      style={{ height: p.height ?? 'max(300px, calc(100vh - 250px))' }}
      data-tree
    >
      {!rows.length && <p className="m-0 p-4 text-sm text-muted">{q ? 'Nothing matches.' : 'Empty.'}</p>}
      <div style={{ height: rows.length * ROW, position: 'relative' }}>
        {rows.slice(first, last).map((n, k) => {
          const i = first + k;
          const isOpen = !!q || p.open.has(n.path);
          const on = n.path === p.active;
          const tick = tickState(n);
          return (
            <div
              key={n.path}
              role="treeitem"
              aria-level={n.depth + 1}
              aria-expanded={n.dir ? isOpen : undefined}
              aria-selected={p.selected ? tick === true : on}
              data-path={n.path}
              className={`group absolute left-0 right-0 flex cursor-default items-center gap-2 pr-2 ${on ? 'bg-accent-soft' : 'hover:bg-surface2'}`}
              style={{ top: i * ROW, height: ROW, paddingLeft: 6 + n.depth * 16 }}
              onClick={() => (p.onActivate?.(n), box.current?.focus({ preventScroll: true }))}
              onDoubleClick={() => n.dir && toggle(n.path)}
            >
              <button type="button" tabIndex={-1} aria-hidden className={`flex h-5 w-4 flex-none items-center justify-center border-0 bg-transparent p-0 text-muted ${n.dir && n.children.length ? '' : 'invisible'}`} onClick={(e) => (e.stopPropagation(), toggle(n.path))}>
                <svg width="10" height="10" viewBox="0 0 10 10" className={`transition-transform ${isOpen ? 'rotate-90' : ''}`}><path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              {p.selected && (
                <input
                  type="checkbox"
                  tabIndex={-1}
                  className="h-3.5 w-3.5 flex-none accent-[var(--accent)]"
                  aria-label={`Pick ${n.name}`}
                  checked={tick === true}
                  ref={(el) => {
                    if (el) el.indeterminate = tick === 'some';
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => p.onSelect?.(filesUnder(n), tick !== true)}
                />
              )}
              <KindIcon name={n.name} dir={n.dir} open={isOpen} />
              <span className={`min-w-0 flex-1 truncate ${n.dir ? 'font-medium text-ink' : 'text-ink'}`} title={n.path}>{n.name}</span>
              {p.flag?.(n)}
              <span className="hidden w-20 flex-none whitespace-nowrap text-right text-xs tabular-nums text-muted sm:block">{n.dir ? `${n.files.toLocaleString()} ${n.files === 1 ? 'file' : 'files'}` : ''}</span>
              {p.bars && (
                <span className="hidden h-1.5 w-20 flex-none overflow-hidden rounded-full bg-surface2 sm:block" aria-hidden="true">
                  <span className="block h-full rounded-full bg-accent-strong/70" style={{ width: `${Math.max(1, (n.size / total) * 100)}%` }} />
                </span>
              )}
              {p.extra && <span className="w-12 flex-none text-right text-xs tabular-nums text-muted">{p.extra(n)}</span>}
              <span className="w-[4.5rem] flex-none whitespace-nowrap text-right text-xs tabular-nums text-ink2">{formatBytes(n.size)}</span>
              {p.rowActions && <span className={`flex flex-none items-center gap-0.5 ${on ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}>{p.rowActions(n)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A search box for the tree. */
export function TreeSearch({ value, onChange, label = 'Find files' }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <div className="relative min-w-40 flex-1">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" /></svg>
      </span>
      <input aria-label={label} className="field h-8 w-full pl-8 text-xs" placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
