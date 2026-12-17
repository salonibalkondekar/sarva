import { useEffect, useRef, useState } from 'react';
import { formatRanges, parseRanges } from '../../lib/ranges.ts';

export interface Selection {
  set: Set<number>;
  /** 0-based, sorted */
  list: number[];
  toggle: (i: number, shift?: boolean) => void;
  replace: (pages: number[]) => void;
}

export function useSelection(total: number, initial: 'all' | 'none' = 'none'): Selection {
  const [set, setSet] = useState<Set<number>>(() => new Set(initial === 'all' ? [...Array(total).keys()] : []));
  const last = useRef<number | null>(null);
  useEffect(() => {
    setSet(new Set(initial === 'all' ? [...Array(total).keys()] : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);
  return {
    set,
    list: [...set].sort((a, b) => a - b),
    toggle: (i, shift) => {
      setSet((prev) => {
        const next = new Set(prev);
        if (shift && last.current !== null) {
          const on = !prev.has(i);
          const [a, b] = last.current < i ? [last.current, i] : [i, last.current];
          for (let k = a; k <= b; k += 1) on ? next.add(k) : next.delete(k);
        } else if (next.has(i)) next.delete(i);
        else next.add(i);
        last.current = i;
        return next;
      });
    },
    replace: (pages) => setSet(new Set(pages)),
  };
}

/** Quick picks and a typed range, kept in step with the clicked pages. */
export function SelectionField({ sel, total, label = 'Pages' }: { sel: Selection; total: number; label?: string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const typing = useRef(false);
  useEffect(() => {
    if (typing.current) return;
    setText(formatRanges(sel.list));
    setError('');
  }, [sel.set]);
  const quick = (pages: number[]) => sel.replace(pages);
  const all = [...Array(total).keys()];
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        {label}
        <input
          className={`field ${error ? 'border-danger' : ''}`}
          value={text}
          placeholder="e.g. 1-3, 5, 8-"
          onFocus={() => (typing.current = true)}
          onBlur={() => {
            typing.current = false;
            if (!error) setText(formatRanges(sel.list));
          }}
          onChange={(e) => {
            setText(e.target.value);
            if (!e.target.value.trim()) {
              setError('');
              sel.replace([]);
              return;
            }
            const r = parseRanges(e.target.value, total);
            setError(r.error ?? '');
            if (!r.error) sel.replace(r.pages);
          }}
        />
        {error ? <span className="text-xs font-normal text-danger">{error}</span> : <span className="text-xs font-normal text-muted">{sel.list.length} of {total} selected · click pages or type ranges</span>}
      </label>
      <div className="flex flex-wrap gap-1.5">
        {[
          ['All', all],
          ['None', []],
          ['Odd', all.filter((i) => i % 2 === 0)],
          ['Even', all.filter((i) => i % 2 === 1)],
          ['Invert', all.filter((i) => !sel.set.has(i))],
        ].map(([name, pages]) => (
          <button key={name as string} type="button" className="rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink2 hover:border-accent-strong" onClick={() => quick(pages as number[])}>
            {name as string}
          </button>
        ))}
      </div>
    </div>
  );
}
