import type { ColType } from '../../lib/data/types.ts';

const LABEL: Record<ColType, string> = { empty: '–', integer: '123', number: '1.5', date: 'date', boolean: 'y/n', text: 'abc' };
const NAME: Record<ColType, string> = { empty: 'Empty column', integer: 'Whole numbers', number: 'Numbers', date: 'Dates', boolean: 'Yes / no', text: 'Text' };

/** A small tag saying what a column holds. */
export default function TypeBadge({ type }: { type: ColType }) {
  return (
    <span className="flex-none rounded bg-surface2 px-1 py-px font-mono text-[10px] font-normal text-muted" title={NAME[type]} aria-label={NAME[type]}>
      {LABEL[type]}
    </span>
  );
}
