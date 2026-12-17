import { TextField } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { parseRanges } from '../../lib/ranges.ts';
import type { Spot } from '../../lib/pdflib.ts';

/** Which pages, as typed ranges. Empty means every page. */
export function PagesField({ value, onChange, total, label = 'Pages' }: { value: string; onChange: (v: string) => void; total: number; label?: string }) {
  const r = value.trim() ? parseRanges(value, total) : null;
  return <TextField label={label} value={value} placeholder={`All pages (1-${total})`} onChange={onChange} error={r?.error} hint={r ? `${r.pages.length} of ${total} pages` : 'Leave empty for every page, or type e.g. 2-5, 8'} />;
}

export function pageSet(value: string, total: number): Set<number> | null {
  if (!value.trim()) return new Set([...Array(total).keys()]);
  const r = parseRanges(value, total);
  return r.error ? null : new Set(r.pages);
}

export function SpotPicker({ value, onChange, label = 'Position' }: { value: Spot; onChange: (v: Spot) => void; label?: string }) {
  return (
    <Segmented
      label={label}
      name="spot"
      columns={3}
      value={value}
      onChange={onChange}
      options={[
        { value: 'top-left', label: 'Top left' },
        { value: 'top-center', label: 'Top' },
        { value: 'top-right', label: 'Top right' },
        { value: 'bottom-left', label: 'Bottom left' },
        { value: 'bottom-center', label: 'Bottom' },
        { value: 'bottom-right', label: 'Bottom right' },
      ]}
    />
  );
}

/** Size + margin + colour on one line each, compact. */
export function sizeOptions(values: number[]) {
  return values.map((v) => ({ value: v, label: String(v) }));
}
