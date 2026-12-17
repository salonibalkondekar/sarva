import type { ReactNode } from 'react';
import { fmt } from '../../lib/text/stats.ts';

export function Bar({ value, max, danger }: { value: number; max: number; danger?: boolean }) {
  const pct = Math.min(100, (value / Math.max(1, max)) * 100);
  return (
    <span className="block h-1.5 w-full rounded-full bg-surface2">
      <span className={`block h-1.5 rounded-full ${danger ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Words with their count and share of all words. */
export function TopWords({ rows, total, empty = 'No words yet.' }: { rows: [string, number][]; total: number; empty?: string }) {
  if (!rows.length) return <p className="m-0 px-4 py-3 text-sm text-muted">{empty}</p>;
  const max = rows[0][1];
  return (
    <ol className="m-0 flex list-none flex-col p-0" aria-label="Word list">
      {rows.map(([w, n]) => (
        <li key={w} className="grid grid-cols-[minmax(0,1fr)_80px_44px_52px] items-center gap-3 border-b border-line px-4 py-1.5 text-sm last:border-b-0">
          <span className="truncate">{w}</span>
          <Bar value={n} max={max} />
          <span className="text-right tabular-nums">{fmt(n)}</span>
          <span className="text-right text-xs tabular-nums text-muted">{fmt((n / Math.max(1, total)) * 100, 1)}%</span>
        </li>
      ))}
    </ol>
  );
}

/** A list of text items (sentences, paragraphs, lines) with a number on the right. */
export function ItemList({ items, empty = 'Nothing yet.', label }: { items: { key: string | number; text: ReactNode; n: ReactNode; flag?: boolean; lead?: ReactNode }[]; empty?: string; label: string }) {
  if (!items.length) return <p className="m-0 px-4 py-3 text-sm text-muted">{empty}</p>;
  return (
    <ol className="m-0 flex max-h-[560px] list-none flex-col overflow-auto p-0" aria-label={label}>
      {items.map((it) => (
        <li key={it.key} className={`flex items-start gap-3 border-b border-line px-4 py-2 text-sm last:border-b-0 ${it.flag ? 'bg-[color-mix(in_srgb,var(--danger-soft)_60%,transparent)]' : ''}`}>
          {it.lead !== undefined && <span className="w-6 flex-none pt-px text-right text-xs tabular-nums text-muted">{it.lead}</span>}
          <span className="min-w-0 flex-1 break-words">{it.text}</span>
          <span className={`flex-none tabular-nums text-xs ${it.flag ? 'font-semibold text-danger' : 'text-muted'}`}>{it.n}</span>
        </li>
      ))}
    </ol>
  );
}

export interface Range {
  start: number;
  end: number;
  /** Colour group, 0-5. */
  tone?: number;
  title?: string;
}

const TONES = ['#fde68a', '#bfdbfe', '#bbf7d0', '#fbcfe8', '#ddd6fe', '#fed7aa'];

/** The text with some parts marked. Ranges must not overlap. */
export function Highlight({ text, ranges, label = 'Marked text', maxChars = 200_000 }: { text: string; ranges: Range[]; label?: string; maxChars?: number }) {
  const shown = text.length > maxChars ? text.slice(0, maxChars) : text;
  const sorted = [...ranges].filter((r) => r.start < shown.length).sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let at = 0;
  sorted.forEach((r, i) => {
    if (r.start < at) return;
    if (r.start > at) parts.push(shown.slice(at, r.start));
    parts.push(
      <mark key={i} title={r.title} className="rounded-[3px] px-px text-[#1f2328]" style={{ background: TONES[(r.tone ?? 0) % TONES.length] }}>
        {shown.slice(r.start, r.end)}
      </mark>,
    );
    at = r.end;
  });
  parts.push(shown.slice(at));
  return (
    <div aria-label={label} className="max-h-[520px] overflow-auto whitespace-pre-wrap break-words p-3.5 text-[15px] leading-relaxed">
      {text ? parts : <span className="text-muted">Type or paste text to see it marked here.</span>}
      {text.length > maxChars && <p className="text-xs text-muted">Only the first {fmt(maxChars)} characters are shown here; the counts cover all of it.</p>}
    </div>
  );
}
