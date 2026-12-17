import { SelectField } from '../fields.tsx';

/** Pick one column. */
export function ColumnSelect({ label, headers, value, onChange }: { label: string; headers: string[]; value: number; onChange: (c: number) => void }) {
  return <SelectField label={label} value={String(value)} onChange={(v) => onChange(Number(v))} options={headers.map((h, i) => ({ value: String(i), label: h }))} />;
}

/** Pick several columns; the order they are picked in is kept and shown. */
export function ColumnChips({ label, headers, value, onChange, hint, disabled }: { label: string; headers: string[]; value: number[]; onChange: (c: number[]) => void; hint?: string; disabled?: (c: number) => boolean }) {
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">{label}</legend>
      <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
        {headers.map((h, i) => {
          const at = value.indexOf(i);
          return (
            <button key={i} type="button" aria-pressed={at >= 0} disabled={disabled?.(i)} className={`flex max-w-full items-center gap-1 rounded-lg border px-2 py-1 text-xs ${at >= 0 ? 'border-accent-strong bg-accent-soft font-medium text-ink' : 'border-line bg-surface text-ink2'} disabled:opacity-40`} onClick={() => onChange(at >= 0 ? value.filter((x) => x !== i) : [...value, i])}>
              {at >= 0 && value.length > 1 && <span className="rounded bg-accent-strong px-1 text-[10px] text-on-accent">{at + 1}</span>}
              <span className="truncate">{h}</span>
            </button>
          );
        })}
      </div>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </fieldset>
  );
}
