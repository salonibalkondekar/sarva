import { useEffect, useMemo, useRef, useState } from 'react';

interface Entry { s: string; n: string; c: string; g: string; r: 0 | 1 }

/** The search box that opens with Ctrl/⌘+K or the header button. */
export default function SearchPalette({ base }: { base: string }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.defaultPrevented && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-search-open]')) setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setQuery('');
      setActive(0);
      inputRef.current?.focus();
      if (!entries) {
        fetch(`${base}/search-index.json`)
          .then((r) => r.json())
          .then(setEntries)
          .catch(() => setEntries([]));
      }
    } else if (!open && dialog.open) dialog.close();
  }, [open]);

  const results = useMemo(() => {
    if (!entries) return [];
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = entries
      .map((e) => {
        const name = e.n.toLowerCase();
        const hay = `${name} ${e.c.toLowerCase()} ${e.g.toLowerCase()}`;
        if (!words.every((w) => hay.includes(w))) return null;
        let score = e.r ? 100 : 0;
        if (words.length && name.startsWith(words[0])) score += 20;
        if (words.every((w) => name.includes(w))) score += 10;
        return { e, score };
      })
      .filter((x): x is { e: Entry; score: number } => x !== null);
    scored.sort((a, b) => b.score - a.score || a.e.n.localeCompare(b.e.n));
    return scored.slice(0, 40).map((x) => x.e);
  }, [entries, query]);

  const go = (e: Entry) => {
    if (e.r) window.location.href = `${base}/tools/${e.s}/`;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search tools"
      onClose={() => setOpen(false)}
      onClick={(e) => e.target === dialogRef.current && setOpen(false)}
      className="m-auto mt-[10vh] w-[min(640px,calc(100vw-24px))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="text-muted"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
        <input
          ref={inputRef}
          type="text"
          role="searchbox"
          value={query}
          aria-label="Search tools"
          placeholder="Search tools, e.g. merge pdf"
          className="h-14 min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === 'Enter' && results[active]) go(results[active]);
          }}
        />
        <button type="button" className="icon-btn" aria-label="Close search" onClick={() => setOpen(false)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <ul className="m-0 max-h-[55vh] list-none overflow-y-auto p-2">
        {!entries && <li className="p-4 text-sm text-muted">Loading…</li>}
        {entries && results.length === 0 && <li className="p-4 text-sm text-muted">No tool matches “{query}”.</li>}
        {results.map((e, i) => (
          <li key={e.s}>
            <a
              href={e.r ? `${base}/tools/${e.s}/` : undefined}
              aria-disabled={e.r ? undefined : true}
              onMouseEnter={() => setActive(i)}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm no-underline ${i === active ? 'bg-accent-soft' : ''} ${e.r ? 'text-ink' : 'cursor-default text-muted'}`}
            >
              <span className="flex-1 font-medium">{e.n}</span>
              <span className="text-xs text-muted">{e.c}</span>
              {!e.r && <span className="rounded-full border border-line px-2 py-0.5 text-xs">Planned</span>}
            </a>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
