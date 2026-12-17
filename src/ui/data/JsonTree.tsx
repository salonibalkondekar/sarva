import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, icons } from '../fields.tsx';
import { CopyBtn } from '../text/kit.tsx';
import { kindName, pathText, pointer, printJson, type JNode, type Seg } from '../../lib/data/jsonparse.ts';

const ROW = 26;

interface Row {
  path: Seg[];
  ptr: string;
  label: string | number | null;
  node: JNode;
  depth: number;
}

const kids = (n: JNode): [Seg, JNode][] => (n.t === 'obj' ? n.e.map((e) => [e.k, e.v]) : n.t === 'arr' ? n.e.map((v, i) => [i, v]) : []);
const leafText = (n: JNode) => (n.t === 'str' ? n.v : n.t === 'num' ? n.raw : n.t === 'lit' ? String(n.v) : '');
const count = (n: JNode) => (n.t === 'obj' ? n.e.length : n.t === 'arr' ? n.e.length : 0);

/** Every container's pointer down to a depth (or all of them). */
function openTo(n: JNode, depth: number, limit = 20000): Set<string> {
  const out = new Set<string>();
  const walk = (x: JNode, p: Seg[], d: number) => {
    if (out.size >= limit || d > depth || (x.t !== 'obj' && x.t !== 'arr')) return;
    out.add(pointer(p));
    for (const [k, v] of kids(x)) walk(v, [...p, k], d + 1);
  };
  walk(n, [], 0);
  return out;
}

export interface TreeProps {
  node: JNode;
  height?: string;
  /** Called when a row is picked (e.g. to select the text in an editor). */
  onPick?: (path: Seg[], node: JNode) => void;
}

/** A folding view of a JSON document, fast on big files: only the rows on screen are drawn. */
export default function JsonTree({ node, height = '62vh', onPick }: TreeProps) {
  const [open, setOpen] = useState<Set<string>>(() => openTo(node, count(node) > 50 ? 0 : 1));
  const [sel, setSel] = useState<Seg[] | null>(null);
  const [query, setQuery] = useState('');
  const [hit, setHit] = useState(0);
  const [top, setTop] = useState(0);
  const [view, setView] = useState(500);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(openTo(node, count(node) > 50 ? 0 : 1)), [node]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setView(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Search: the paths of keys and values that contain the text; their parents open up.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [] as Seg[][];
    const out: Seg[][] = [];
    const walk = (x: JNode, p: Seg[]) => {
      if (out.length >= 2000) return;
      const k = p[p.length - 1];
      if ((typeof k === 'string' && k.toLowerCase().includes(q)) || leafText(x).toLowerCase().includes(q)) out.push(p);
      for (const [kk, v] of kids(x)) walk(v, [...p, kk]);
    };
    walk(node, []);
    return out;
  }, [node, query]);
  const hitSet = useMemo(() => new Set(matches.map(pointer)), [matches]);
  const shown = useMemo(() => {
    if (!matches.length) return open;
    const s = new Set(open);
    for (const m of matches.slice(0, 500)) for (let i = 0; i < m.length; i++) s.add(pointer(m.slice(0, i)));
    return s;
  }, [open, matches]);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const walk = (x: JNode, p: Seg[], label: Seg | null, d: number) => {
      const ptr = pointer(p);
      out.push({ path: p, ptr, label, node: x, depth: d });
      if (shown.has(ptr)) for (const [k, v] of kids(x)) walk(v, [...p, k], k, d + 1);
    };
    walk(node, [], null, 0);
    return out;
  }, [node, shown]);

  const selPtr = sel ? pointer(sel) : null;
  const selIdx = selPtr === null ? -1 : rows.findIndex((r) => r.ptr === selPtr);
  const reveal = (i: number) => {
    const el = box.current;
    if (!el || i < 0) return;
    const y = i * ROW;
    if (y < el.scrollTop) el.scrollTop = y;
    else if (y + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y - el.clientHeight + ROW * 2;
  };
  const pick = (r: Row) => {
    setSel(r.path);
    onPick?.(r.path, r.node);
  };
  const toggle = (ptr: string) =>
    setOpen((o) => {
      const s = new Set(o);
      if (s.has(ptr)) s.delete(ptr);
      else s.add(ptr);
      return s;
    });
  const jump = (k: number) => {
    if (!matches.length) return;
    const n = ((k % matches.length) + matches.length) % matches.length;
    setHit(n);
    setSel(matches[n]);
    setTimeout(() => reveal(rowsRef.current.findIndex((r) => r.ptr === pointer(matches[n]))), 0);
  };
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const key = (e: React.KeyboardEvent) => {
    if (!rows.length) return;
    const r = rows[Math.max(0, selIdx)];
    const go = (i: number) => {
      e.preventDefault();
      const n = Math.max(0, Math.min(rows.length - 1, i));
      pick(rows[n]);
      reveal(n);
    };
    if (e.key === 'ArrowDown') go(selIdx + 1);
    else if (e.key === 'ArrowUp') go(selIdx - 1);
    else if (e.key === 'ArrowRight' && count(r.node) && !shown.has(r.ptr)) (e.preventDefault(), toggle(r.ptr));
    else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (shown.has(r.ptr) && count(r.node)) toggle(r.ptr);
      else if (r.path.length) go(rows.findIndex((x) => x.ptr === pointer(r.path.slice(0, -1))));
    } else if (e.key === 'Enter' && count(r.node)) (e.preventDefault(), toggle(r.ptr));
  };

  const first = Math.max(0, Math.floor(top / ROW) - 10);
  const last = Math.min(rows.length, Math.ceil((top + view) / ROW) + 10);
  const q = query.trim().toLowerCase();
  const mark = (t: string) => {
    if (!q) return t;
    const i = t.toLowerCase().indexOf(q);
    if (i < 0) return t;
    return (
      <>
        {t.slice(0, i)}
        <mark className="rounded-sm bg-warn-soft text-ink">{t.slice(i, i + q.length)}</mark>
        {t.slice(i + q.length)}
      </>
    );
  };
  const selNode = selIdx >= 0 ? rows[selIdx].node : null;

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative min-w-40 flex-1">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted"><Icon d={icons.search} size={13} /></span>
          <input aria-label="Search keys and values" className="field h-8 w-full pl-7 text-xs" placeholder="Search keys and values" value={query} onChange={(e) => (setQuery(e.target.value), setHit(0))} onKeyDown={(e) => e.key === 'Enter' && jump(e.shiftKey ? hit - 1 : matches.length && sel && pointer(sel) === pointer(matches[hit]) ? hit + 1 : hit)} />
        </div>
        {q && <span className="text-xs tabular-nums text-muted" data-matches>{matches.length ? `${hit + 1} of ${matches.length >= 2000 ? '2000+' : matches.length}` : 'No matches'}</span>}
        {q && matches.length > 0 && (
          <>
            <button type="button" className="icon-quiet h-8 w-8" aria-label="Previous match" onClick={() => jump(hit - 1)}><Icon d={icons.up} size={14} /></button>
            <button type="button" className="icon-quiet h-8 w-8" aria-label="Next match" onClick={() => jump(sel && pointer(sel) === pointer(matches[hit]) ? hit + 1 : hit)}><Icon d={icons.down} size={14} /></button>
          </>
        )}
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setOpen(openTo(node, 64))}>Expand all</button>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setOpen(new Set(['']))}>Collapse</button>
      </div>
      <div
        ref={box}
        role="tree"
        aria-label="JSON tree"
        tabIndex={0}
        onKeyDown={key}
        onScroll={(e) => setTop(e.currentTarget.scrollTop)}
        className="relative overflow-auto rounded-xl border border-line bg-surface font-mono text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-accent"
        style={{ height }}
        data-tree
      >
        <div style={{ height: rows.length * ROW, position: 'relative', minWidth: '100%' }}>
          {rows.slice(first, last).map((r, k) => {
            const i = first + k;
            const n = r.node;
            const box = n.t === 'obj' || n.t === 'arr';
            const isOpen = shown.has(r.ptr);
            const on = i === selIdx;
            return (
              <div
                key={r.ptr}
                role="treeitem"
                aria-level={r.depth + 1}
                aria-expanded={box && count(n) ? isOpen : undefined}
                aria-selected={on}
                data-path={pathText(r.path)}
                className={`absolute left-0 flex w-max min-w-full cursor-default items-center whitespace-pre pr-4 ${on ? 'bg-accent-soft' : 'hover:bg-surface2'} ${hitSet.has(r.ptr) ? 'font-semibold' : ''}`}
                style={{ top: i * ROW, height: ROW, paddingLeft: 8 + r.depth * 16 }}
                onClick={() => pick(r)}
                onDoubleClick={() => box && toggle(r.ptr)}
              >
                <button type="button" tabIndex={-1} aria-hidden className={`mr-1 flex h-5 w-4 flex-none items-center justify-center border-0 bg-transparent p-0 text-muted ${box && count(n) ? '' : 'invisible'}`} onClick={(e) => (e.stopPropagation(), toggle(r.ptr))}>
                  <svg width="10" height="10" viewBox="0 0 10 10" className={`transition-transform ${isOpen ? 'rotate-90' : ''}`}><path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                {r.label !== null && (
                  <>
                    <span className={typeof r.label === 'number' ? 'text-muted' : 'text-ink2'}>{typeof r.label === 'number' ? r.label : mark(r.label)}</span>
                    <span className="text-muted">: </span>
                  </>
                )}
                {box ? (
                  <span className="text-muted">{n.t === 'obj' ? `{ ${count(n)} key${count(n) === 1 ? '' : 's'} }` : `[ ${count(n)} item${count(n) === 1 ? '' : 's'} ]`}</span>
                ) : n.t === 'str' ? (
                  <span className="text-ink">"{mark(n.v.length > 300 ? `${n.v.slice(0, 300)}…` : n.v)}"</span>
                ) : n.t === 'num' ? (
                  <span className="text-accent-strong">{mark(n.raw)}</span>
                ) : (
                  <span className="italic text-warn">{String(n.v)}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex min-h-8 flex-wrap items-center gap-2 text-xs">
        {sel && selNode ? (
          <>
            <code className="min-w-0 flex-1 truncate rounded-md bg-surface2 px-2 py-1 font-mono text-[12px]" data-selpath>{pathText(sel)}</code>
            <span className="text-muted">{kindName(selNode)}</span>
            <CopyBtn small label="Copy path" text={() => pathText(sel)} />
            <CopyBtn small label="Copy value" text={() => printJson(selNode, { indent: 2 })} />
          </>
        ) : (
          <span className="text-muted">Click a row to see its path. Arrow keys move and fold.</span>
        )}
      </div>
    </div>
  );
}
