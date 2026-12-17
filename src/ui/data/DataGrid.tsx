import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

const ROW_H = 30;
const NUM_W = 52;

export interface GridProps {
  rowCount: number;
  colCount: number;
  cell: (r: number, c: number) => string;
  /** Column titles. Without them, spreadsheet letters (A, B, C…) are shown. */
  header?: (c: number) => ReactNode;
  headerText?: (c: number) => string;
  /** Row label in the left column (defaults to 1, 2, 3…). */
  rowLabel?: (r: number) => string | number;
  /** Extra classes for a cell, e.g. to mark problems. */
  cellClass?: (r: number, c: number) => string | undefined;
  /** Right-align numbers. */
  numeric?: (c: number) => boolean;
  onEdit?: (r: number, c: number, value: string) => void;
  onSelect?: (r: number, c: number) => void;
  /** Rows to jump to (e.g. a search hit). */
  scrollTo?: { r: number; c?: number; n: number } | null;
  height?: number | string;
  label: string;
}

export const colLetter = (c: number) => {
  let s = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** A fast table for big data: only the rows in view are drawn. */
export default function DataGrid({ rowCount, colCount, cell, header, headerText, rowLabel, cellClass, numeric, onEdit, onSelect, scrollTo, height = '60vh', label }: GridProps) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [view, setView] = useState(600);
  const [sel, setSel] = useState<{ r: number; c: number } | null>(null);
  const [edit, setEdit] = useState<{ r: number; c: number; v: string } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setView(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Column widths from the header and the first rows, between 64 and 320 px.
  const widths = useMemo(() => {
    const w: number[] = [];
    const sample = Math.min(rowCount, 300);
    for (let c = 0; c < colCount; c++) {
      let n = (headerText?.(c) ?? colLetter(c)).length + (header ? 7 : 3);
      for (let r = 0; r < sample; r++) n = Math.max(n, Math.min(48, (cell(r, c) ?? '').length));
      w.push(Math.max(64, Math.min(320, n * 7.5 + 20)));
    }
    return w;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colCount, rowCount > 0, !!header]);
  const lefts = useMemo(() => widths.reduce<number[]>((a, w, i) => (a.push(i ? a[i - 1] + widths[i - 1] : 0), a), []), [widths]);
  const total = (lefts[colCount - 1] ?? 0) + (widths[colCount - 1] ?? 0);

  useEffect(() => {
    if (!scrollTo || !box.current) return;
    const y = scrollTo.r * ROW_H;
    if (y < box.current.scrollTop || y > box.current.scrollTop + box.current.clientHeight - ROW_H * 2) box.current.scrollTop = Math.max(0, y - ROW_H * 3);
    if (scrollTo.c !== undefined) {
      const x = lefts[scrollTo.c] ?? 0;
      if (x < box.current.scrollLeft || x > box.current.scrollLeft + box.current.clientWidth - 120) box.current.scrollLeft = Math.max(0, x - 60);
      setSel({ r: scrollTo.r, c: scrollTo.c });
    }
  }, [scrollTo, lefts]);

  const first = Math.max(0, Math.floor(top / ROW_H) - 8);
  const last = Math.min(rowCount, Math.ceil((top + view) / ROW_H) + 8);
  const rows: number[] = [];
  for (let r = first; r < last; r++) rows.push(r);

  const pick = (r: number, c: number) => {
    setSel({ r, c });
    onSelect?.(r, c);
  };
  const commit = () => {
    if (edit && onEdit) onEdit(edit.r, edit.c, edit.v);
    setEdit(null);
    box.current?.focus();
  };
  const key = (e: React.KeyboardEvent) => {
    if (edit || !sel) return;
    const move = (r: number, c: number) => {
      e.preventDefault();
      const nr = Math.max(0, Math.min(rowCount - 1, r));
      const nc = Math.max(0, Math.min(colCount - 1, c));
      pick(nr, nc);
      const el = box.current!;
      const y = nr * ROW_H;
      if (y < el.scrollTop) el.scrollTop = y;
      else if (y + ROW_H * 2 > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW_H * 2 - el.clientHeight;
      const x = lefts[nc];
      if (x < el.scrollLeft) el.scrollLeft = x;
      else if (x + widths[nc] + NUM_W > el.scrollLeft + el.clientWidth) el.scrollLeft = x + widths[nc] + NUM_W - el.clientWidth;
    };
    if (e.key === 'ArrowDown') move(sel.r + 1, sel.c);
    else if (e.key === 'ArrowUp') move(sel.r - 1, sel.c);
    else if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) move(sel.r, sel.c + 1);
    else if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey)) move(sel.r, sel.c - 1);
    else if (e.key === 'PageDown') move(sel.r + Math.floor(view / ROW_H), sel.c);
    else if (e.key === 'PageUp') move(sel.r - Math.floor(view / ROW_H), sel.c);
    else if ((e.key === 'Enter' || e.key === 'F2') && onEdit) {
      e.preventDefault();
      setEdit({ ...sel, v: cell(sel.r, sel.c) });
    } else if (onEdit && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      setEdit({ ...sel, v: e.key });
    } else if (onEdit && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      onEdit(sel.r, sel.c, '');
    }
  };

  return (
    <div
      ref={box}
      role="grid"
      aria-label={label}
      aria-rowcount={rowCount + 1}
      aria-colcount={colCount + 1}
      tabIndex={0}
      onKeyDown={key}
      onScroll={(e) => setTop(e.currentTarget.scrollTop)}
      className="relative overflow-auto rounded-xl border border-line bg-surface text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent"
      style={{ height }}
      data-grid
    >
      <div style={{ width: total + NUM_W, height: (rowCount + 1) * ROW_H, position: 'relative' }}>
        <div role="row" aria-rowindex={1} className="sticky top-0 z-20 flex border-b border-line bg-bg" style={{ height: ROW_H, width: total + NUM_W }}>
          <div className="sticky left-0 z-30 flex-none border-r border-line bg-bg" style={{ width: NUM_W }} />
          {Array.from({ length: colCount }, (_, c) => (
            <div key={c} role="columnheader" aria-colindex={c + 2} className="flex flex-none items-center gap-1 truncate border-r border-line px-2 font-semibold text-ink2" style={{ width: widths[c] }} title={headerText?.(c)}>
              {header ? header(c) : colLetter(c)}
            </div>
          ))}
        </div>
        {rows.map((r) => (
          <div key={r} role="row" aria-rowindex={r + 2} className="absolute left-0 flex border-b border-line/60" style={{ top: (r + 1) * ROW_H, height: ROW_H, width: total + NUM_W }}>
            <div role="rowheader" className="sticky left-0 z-10 flex flex-none items-center justify-end border-r border-line bg-bg px-2 tabular-nums text-muted" style={{ width: NUM_W }}>
              {rowLabel ? rowLabel(r) : r + 1}
            </div>
            {Array.from({ length: colCount }, (_, c) => {
              const v = cell(r, c) ?? '';
              const on = sel?.r === r && sel?.c === c;
              if (edit && edit.r === r && edit.c === c) {
                return (
                  <input
                    key={c}
                    autoFocus
                    aria-label={`Edit row ${r + 1}, ${headerText?.(c) ?? colLetter(c)}`}
                    className="flex-none border-2 border-accent bg-surface px-1.5 outline-none"
                    style={{ width: widths[c] }}
                    value={edit.v}
                    onChange={(e) => setEdit({ ...edit, v: e.target.value })}
                    onBlur={commit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Tab') {
                        e.preventDefault();
                        commit();
                      } else if (e.key === 'Escape') {
                        setEdit(null);
                        box.current?.focus();
                      }
                    }}
                  />
                );
              }
              return (
                <div
                  key={c}
                  role="gridcell"
                  aria-colindex={c + 2}
                  aria-selected={on || undefined}
                  className={`flex-none truncate border-r border-line/60 px-2 leading-[29px] ${numeric?.(c) ? 'text-right tabular-nums' : ''} ${on ? 'outline outline-2 -outline-offset-2 outline-accent' : ''} ${cellClass?.(r, c) ?? ''}`}
                  style={{ width: widths[c] }}
                  title={v.length > 30 ? v : undefined}
                  onClick={() => pick(r, c)}
                  onDoubleClick={() => onEdit && setEdit({ r, c, v })}
                >
                  {v}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
