interface Props<T extends string | number> {
  /** Shown above the buttons, and used to group the radio inputs. */
  label: string;
  name: string;
  value: T;
  options: { value: T; label: string }[];
  columns?: number;
  disabled?: boolean;
  /** Keep the label for screen readers only (when the context already says it). */
  hideLabel?: boolean;
  onChange: (value: T) => void;
}

/** A row of options where exactly one is picked. All choices stay visible. */
export default function Segmented<T extends string | number>({ label, name, value, options, columns, disabled, hideLabel, onChange }: Props<T>) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" disabled={disabled}>
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 p-0 text-[13px] font-medium text-ink2'}>{label}</legend>
      <div className="seg" style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label key={String(o.value)}>
            <input type="radio" className="sr-only" name={name} value={String(o.value)} checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
