import { useMemo } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import { parseJson, type JIssue, type JParse, type PrintOpts } from '../../lib/data/jsonparse.ts';

/** JSON text follows you from one JSON tool to the next in this tab. */
export const JSON_KEY = 'sarva:json';
export const JSON_PLACEHOLDER = 'Paste JSON here, or drop a .json file…';

export function useParsed(text: string): JParse {
  return useMemo(() => parseJson(text), [text]);
}

/** Puts the cursor on a spot in a text box and scrolls it into view. */
export function goTo(label: string, at: number, end = at) {
  const ta = document.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${label}"]`);
  if (!ta) return;
  ta.focus();
  ta.setSelectionRange(at, Math.max(at, end));
  const line = ta.value.slice(0, at).split('\n').length - 1;
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
  ta.scrollTop = Math.max(0, line * lh - ta.clientHeight / 3);
}

export const where = (i: JIssue) => `Line ${i.line}, column ${i.col}`;

/** Problems in the text, each one a button that jumps to the spot. */
export function Problems({ issues, label, max = 200 }: { issues: JIssue[]; label: string; max?: number }) {
  if (!issues.length) return null;
  return (
    <ol className="card m-0 max-h-60 list-none overflow-auto p-1" aria-label="Problems">
      {issues.slice(0, max).map((i, k) => (
        <li key={k}>
          <button type="button" data-issue={i.severity} className="flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left text-[13px] hover:bg-surface2" onClick={() => goTo(label, i.at, i.at + 1)}>
            <span className={`h-2 w-2 flex-none rounded-full ${i.severity === 'error' ? (i.fix ? 'bg-warn' : 'bg-danger') : 'bg-muted'}`} aria-label={i.severity === 'error' ? (i.fix ? 'Mendable' : 'Problem') : 'Note'} />
            <span className="w-32 flex-none text-xs tabular-nums text-muted">{where(i)}</span>
            <span className="min-w-0">{i.text}</span>
          </button>
        </li>
      ))}
      {issues.length > max && <li className="px-2 py-1 text-xs text-muted">…and {issues.length - max} more</li>}
    </ol>
  );
}

export type Indent = '2' | '4' | 'tab' | '0';
export const indentOf = (i: Indent): PrintOpts['indent'] => (i === 'tab' ? '\t' : Number(i));
export function IndentField({ value, onChange, min = true }: { value: Indent; onChange: (v: Indent) => void; min?: boolean }) {
  const opts: { value: Indent; label: string }[] = [
    { value: '2', label: '2' },
    { value: '4', label: '4' },
    { value: 'tab', label: 'Tab' },
  ];
  if (min) opts.push({ value: '0', label: 'None' });
  return <Segmented label="Indent" name="indent" columns={min ? 4 : 3} value={value} onChange={onChange} options={opts} />;
}

export const jsonFileName = (lines: boolean) => (lines ? 'data.jsonl' : 'data.json');
