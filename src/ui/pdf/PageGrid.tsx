import { useRef, type ReactNode } from 'react';
import type { PdfJsDoc } from '../../lib/pdfjs.ts';
import PageThumb from './PageThumb.tsx';
import { Icon, icons } from '../fields.tsx';

export interface GridItem {
  key: string;
  doc: PdfJsDoc | null;
  /** 1-based page number in doc. A null doc shows a blank page. */
  page: number;
  rotate?: number;
  label: string;
  /** selected: picked (ring); removed: will be taken out (dimmed, crossed). */
  tone?: 'selected' | 'removed';
  /** Small coloured tag in the corner, e.g. which file a page came from. */
  tag?: { text: string; color: string };
}

interface Props {
  items: GridItem[];
  /** Clicking a page toggles it. */
  onToggle?: (key: string, e: React.MouseEvent | React.KeyboardEvent) => void;
  onMove?: (from: number, to: number) => void;
  /** Buttons shown under each page. */
  actions?: (item: GridItem, index: number) => ReactNode;
  size?: number;
  toggleLabel?: (item: GridItem) => string;
}

export default function PageGrid({ items, onToggle, onMove, actions, size = 132, toggleLabel }: Props) {
  const drag = useRef<number | null>(null);
  return (
    <ol className="m-0 grid list-none gap-3 p-0" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))` }}>
      {items.map((it, i) => {
        const ring = it.tone === 'selected' ? 'border-accent-strong ring-2 ring-accent-strong/40' : it.tone === 'removed' ? 'border-danger/60' : 'border-line';
        const thumb = (
          <div className={`relative flex aspect-[3/4] min-h-0 items-center justify-center overflow-hidden rounded-lg border bg-surface2 ${ring}`}>
            {it.doc ? (
              <PageThumb doc={it.doc} page={it.page} rotate={it.rotate} width={size} className={`absolute inset-2 ${it.tone === 'removed' ? 'opacity-35' : ''}`} />
            ) : (
              <div className="h-[85%] w-[65%] rounded-[3px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)]" style={{ transform: `rotate(${it.rotate ?? 0}deg)` }} />
            )}
            {it.tone === 'removed' && (
              <span className="absolute inset-0 flex items-center justify-center text-danger"><Icon d={icons.x} size={40} /></span>
            )}
            {it.tone === 'selected' && (
              <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-on-accent"><Icon d={icons.check} size={12} /></span>
            )}
            {it.tag && (
              <span className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: it.tag.color }}>{it.tag.text}</span>
            )}
          </div>
        );
        return (
          <li
            key={it.key}
            data-page={it.label}
            draggable={!!onMove}
            onDragStart={(e) => {
              if (!onMove) return;
              drag.current = i;
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', it.key);
            }}
            onDragOver={(e) => {
              if (drag.current === null || !onMove) return;
              e.preventDefault();
              if (drag.current !== i) {
                onMove(drag.current, i);
                drag.current = i;
              }
            }}
            onDragEnd={() => (drag.current = null)}
            onDrop={(e) => {
              if (drag.current !== null) e.preventDefault();
              drag.current = null;
            }}
            className={`flex flex-col gap-1 ${onMove ? 'cursor-grab' : ''}`}
          >
            {onToggle ? (
              <button
                type="button"
                aria-pressed={it.tone === 'selected' || it.tone === 'removed'}
                aria-label={toggleLabel ? toggleLabel(it) : `Page ${it.label}`}
                className="block border-0 bg-transparent p-0 text-left"
                onClick={(e) => onToggle(it.key, e)}
              >
                {thumb}
              </button>
            ) : (
              thumb
            )}
            <div className="flex min-h-7 items-center justify-between gap-1">
              <span className="pl-0.5 text-xs font-medium tabular-nums text-ink2">{it.label}</span>
              {actions && <span className="flex items-center">{actions(it, i)}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** A small icon button for page actions. */
export function PageAction({ label, d, onClick, disabled }: { label: string; d: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="icon-quiet h-7 w-7" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <Icon d={d} size={14} />
    </button>
  );
}
