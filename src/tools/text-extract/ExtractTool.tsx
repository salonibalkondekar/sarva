import type { ReactNode } from 'react';
import TextTool, { type Ctx } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';

export interface Base {
  unique: boolean;
  sort: boolean;
  format: 'lines' | 'comma' | 'csv';
}

export const baseInitial: Base = { unique: true, sort: false, format: 'lines' };

/** Turns found items into the chosen output: one per line, comma-separated, or CSV with counts. */
export function formatList(items: string[], s: Base, header = 'Item'): string {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i, (counts.get(i) ?? 0) + 1);
  let list = s.unique ? [...counts.keys()] : [...items];
  if (s.sort) list = [...list].sort(new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare);
  if (s.format === 'comma') return list.join(', ');
  if (s.format === 'csv') {
    const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    return [s.unique ? `${header},Count` : header, ...list.map((i) => (s.unique ? `${q(i)},${counts.get(i)}` : q(i)))].join('\n');
  }
  return list.join('\n');
}

interface Props<S extends Base> {
  initial: S;
  extract: (text: string, s: S) => string[];
  noun: [string, string];
  header?: string;
  panel?: (c: Ctx<S>) => ReactNode;
  view?: (c: Ctx<S>) => ReactNode;
  saveBase: string;
  /** Some lists (numbers) are better kept in order. */
  noSortByDefault?: boolean;
}

export default function ExtractTool<S extends Base>({ initial, extract, noun, header, panel, view, saveBase }: Props<S>) {
  return (
    <TextTool<S>
      initial={initial}
      resultLabel={noun[1][0].toUpperCase() + noun[1].slice(1)}
      output={(t, s) => {
        if (!t.trim()) return '';
        const items = extract(t, s);
        const n = s.unique ? new Set(items).size : items.length;
        return { text: formatList(items, s, header ?? noun[0]), info: `${n.toLocaleString()} ${n === 1 ? noun[0] : noun[1]}${s.unique && items.length > n ? ` (${items.length.toLocaleString()} with repeats)` : ''}` };
      }}
      saveName={(s) => `${saveBase}.${s.format === 'csv' ? 'csv' : 'txt'}`}
      saveType="text/plain"
      view={view}
      panel={(c) => (
        <>
          {panel?.(c)}
          <Check label="Remove repeats" checked={c.s.unique} onChange={(unique) => c.set({ unique } as Partial<S>)} />
          <Check label="Sort A to Z" checked={c.s.sort} onChange={(sort) => c.set({ sort } as Partial<S>)} />
          <Segmented label="List as" name="format" value={c.s.format} onChange={(format) => c.set({ format } as Partial<S>)} options={[{ value: 'lines', label: 'Lines' }, { value: 'comma', label: 'Commas' }, { value: 'csv', label: 'CSV' }]} />
        </>
      )}
    />
  );
}
