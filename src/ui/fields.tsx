import type { ReactNode } from 'react';

const labelCls = 'flex flex-col gap-1.5 text-[13px] font-medium text-ink2';

export function PanelTitle({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</h2>;
}

export function TextField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  type?: string;
  error?: string;
  autoComplete?: string;
}) {
  return (
    <label className={labelCls}>
      {props.label}
      <input
        className={`field ${props.error ? 'border-danger' : ''}`}
        type={props.type ?? 'text'}
        value={props.value}
        placeholder={props.placeholder}
        autoComplete={props.autoComplete ?? 'off'}
        aria-invalid={props.error ? true : undefined}
        onChange={(e) => props.onChange(e.target.value)}
      />
      {props.error ? <span className="text-xs font-normal text-danger">{props.error}</span> : props.hint && <span className="text-xs font-normal text-muted">{props.hint}</span>}
    </label>
  );
}

export function TextArea(props: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; mono?: boolean }) {
  return (
    <label className={labelCls}>
      {props.label}
      <textarea
        className={`field resize-y py-2 leading-relaxed ${props.mono ? 'font-mono text-[13px]' : ''}`}
        rows={props.rows ?? 3}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

export function NumberField(props: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: ReactNode;
}) {
  return (
    <label className={labelCls}>
      {props.label}
      <span className="flex items-center gap-2">
        <input
          className="field w-full min-w-0"
          type="number"
          inputMode="decimal"
          value={Number.isFinite(props.value) ? props.value : ''}
          min={props.min}
          max={props.max}
          step={props.step ?? 1}
          onChange={(e) => {
            const v = e.target.valueAsNumber;
            if (!Number.isNaN(v)) props.onChange(props.max !== undefined ? Math.min(props.max, v) : v);
          }}
          onBlur={(e) => {
            let v = e.target.valueAsNumber;
            if (Number.isNaN(v)) v = props.min ?? 0;
            if (props.min !== undefined) v = Math.max(props.min, v);
            props.onChange(v);
          }}
        />
        {props.unit && <span className="flex-none text-[13px] font-normal text-muted">{props.unit}</span>}
      </span>
      {props.hint && <span className="text-xs font-normal text-muted">{props.hint}</span>}
    </label>
  );
}

export function Slider(props: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string }) {
  return (
    <label className={labelCls}>
      <span className="flex justify-between">
        {props.label}
        <span className="tabular-nums text-ink">{props.format ? props.format(props.value) : props.value}</span>
      </span>
      <input type="range" className="accent-[var(--accent)]" min={props.min} max={props.max} step={props.step ?? 1} value={props.value} onChange={(e) => props.onChange(e.target.valueAsNumber)} />
    </label>
  );
}

export function Check(props: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-2.5 text-[13px] text-ink ${props.disabled ? 'opacity-50' : ''}`}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 flex-none accent-[var(--accent)]" checked={props.checked} disabled={props.disabled} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{props.label}</span>
        {props.hint && <span className="text-xs text-muted">{props.hint}</span>}
      </span>
    </label>
  );
}

export function SelectField<T extends string>(props: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <label className={labelCls}>
      {props.label}
      <select className="field" value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function ColorField(props: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={labelCls}>
      {props.label}
      <span className="flex items-center gap-2">
        <input type="color" className="h-9 w-12 flex-none cursor-pointer rounded-lg border border-line-strong bg-surface p-1" value={props.value} onChange={(e) => props.onChange(e.target.value)} />
        <input className="field w-full min-w-0 font-mono text-[13px]" value={props.value} onChange={(e) => /^#[0-9a-f]{0,6}$/i.test(e.target.value) && props.onChange(e.target.value)} aria-label={`${props.label} code`} />
      </span>
    </label>
  );
}

export function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export const icons = {
  plus: 'M12 5v14M5 12h14',
  download: 'M12 4v12M6 10l6 6 6-6M4 20h16',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  right: 'M5 12h14M13 6l6 6-6 6',
  rotate: 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7',
  rotateLeft: 'M4 11a8 8 0 1 1 2.3 6.3M4 4v7h7',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5',
  x: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5L20 7',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  play: 'M7 4l13 8-13 8z',
  zoomIn: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M11 8v6M8 11h6',
  zoomOut: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M8 11h6',
  copyText: 'M8 4h10v14H8zM5 8v12h10',
  blank: 'M6 3h12v18H6z',
};
