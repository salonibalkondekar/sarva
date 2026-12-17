import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { cityOf, findZones, fmtOffset, localZone, offsetMin, today, ymdStr, zoneName } from '../../lib/calc/dates.ts';

const labelCls = 'flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink2';
const boxCls = 'h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent-strong tabular-nums';

/** The clock, ticking. `every` in ms; pauses while the tab is hidden. */
export function useNow(every = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      t = setTimeout(tick, every - (Date.now() % every) + 5);
    };
    tick();
    const vis = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [every]);
  return now;
}

/** The reader's zone, known only after the page loads in the browser. */
export function useLocalZone(): string {
  const [z, setZ] = useState('UTC');
  useEffect(() => setZ(localZone()), []);
  return z;
}

/** The reader's language for dates. */
export function useLocale(): string | undefined {
  const [l, setL] = useState<string | undefined>('en-GB');
  useEffect(() => setL(navigator.language || undefined), []);
  return l;
}

function SmallBtn({ children, onClick, label }: { children: ReactNode; onClick: () => void; label?: string }) {
  return (
    <button type="button" className="ml-auto rounded px-1 text-[12px] font-medium text-accent-strong hover:underline" onClick={onClick} aria-label={label}>
      {children}
    </button>
  );
}

/** A date box (the browser's own picker). Value is "YYYY-MM-DD" or "" for empty. */
export function DateIn({ label, value, onChange, today: todayBtn = true, hint, error, min, max }: { label: string; value: string; onChange: (v: string) => void; today?: boolean; hint?: ReactNode; error?: string; min?: string; max?: string }) {
  const id = useId();
  return (
    <div className={labelCls}>
      <span className="flex items-center gap-2">
        <label htmlFor={id}>{label}</label>
        {todayBtn && (
          <SmallBtn onClick={() => onChange(ymdStr(today()))} label={`${label}: today`}>
            Today
          </SmallBtn>
        )}
      </span>
      <input id={id} type="date" className={`${boxCls} ${error ? 'border-danger' : ''}`} value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} />
      {error ? <span className="text-xs font-normal text-danger" role="alert">{error}</span> : hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </div>
  );
}

/** A time box. Value is "HH:MM" or "HH:MM:SS". */
export function TimeIn({ label, value, onChange, seconds, now, hint }: { label: string; value: string; onChange: (v: string) => void; seconds?: boolean; now?: boolean; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={labelCls}>
      <span className="flex items-center gap-2">
        <label htmlFor={id}>{label}</label>
        {now && (
          <SmallBtn
            onClick={() => {
              const d = new Date();
              const p = (n: number) => String(n).padStart(2, '0');
              onChange(`${p(d.getHours())}:${p(d.getMinutes())}${seconds ? `:${p(d.getSeconds())}` : ''}`);
            }}
            label={`${label}: now`}
          >
            Now
          </SmallBtn>
        )}
      </span>
      <input id={id} type="time" step={seconds ? 1 : 60} className={boxCls} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </div>
  );
}

/** Pick a time zone by typing a city, country or abbreviation. */
export function ZonePick({ label, value, onChange, hideLabel, placeholder = 'City, country or zone' }: { label: string; value: string; onChange: (z: string) => void; hideLabel?: boolean; placeholder?: string }) {
  const id = useId();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const hits = useMemo(() => (open ? findZones(q) : []), [q, open]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const pick = (z: string) => {
    onChange(z);
    setQ('');
    setOpen(false);
  };
  const now = Date.now();
  return (
    <div className={`${labelCls} relative`} ref={box}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : ''}>
        {label}
      </label>
      <input
        id={id}
        className={boxCls}
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        value={open ? q : value ? `${cityOf(value)} · ${fmtOffset(offsetMin(value, now))}` : ''}
        placeholder={placeholder}
        onFocus={(e) => {
          setOpen(true);
          setQ('');
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setOpen(true);
          setQ(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, hits.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && hits[active]) {
            e.preventDefault();
            pick(hits[active].zone);
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            setOpen(false);
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      {open && hits.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute top-full left-0 z-20 m-0 mt-1 max-h-72 w-full min-w-[260px] list-none overflow-auto rounded-lg border border-line bg-surface p-1 shadow-lg" data-zone-list>
          {hits.map((h, i) => (
            <li
              key={h.zone}
              role="option"
              aria-selected={i === active}
              className={`flex cursor-pointer items-baseline gap-2 rounded-md px-2.5 py-1.5 text-[14px] font-normal ${i === active ? 'bg-accent-soft' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                pick(h.zone);
              }}
              onPointerEnter={() => setActive(i)}
              data-zone={h.zone}
            >
              <span className="text-ink">{h.city}</span>
              <span className="truncate text-[12px] text-muted">{h.why && h.why.toLowerCase() !== h.city.toLowerCase() ? `${h.why} · ` : ''}{h.zone}</span>
              <span className="ml-auto flex-none text-[12px] text-muted tabular-nums">{fmtOffset(offsetMin(h.zone, now))}</span>
            </li>
          ))}
        </ul>
      )}
      {open && q.trim() && hits.length === 0 && <span className="text-xs font-normal text-muted">No place matches “{q.trim()}”.</span>}
    </div>
  );
}

/** Long zone name for a caption, e.g. "India Standard Time". */
export const zoneLong = (z: string, ms: number) => zoneName(z, ms, 'long');
