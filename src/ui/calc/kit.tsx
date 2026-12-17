import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import ToolLayout from '../ToolLayout.tsx';
import { Icon } from '../fields.tsx';
import { CopyBtn } from '../text/kit.tsx';
import { readAmount, readNumber } from '../../lib/calc/expr.ts';
import { CURRENCIES, fmtNum, money, plainNum, type Currency } from '../../lib/calc/format.ts';
import { saveText } from '../text/kit.tsx';

export { CopyBtn };

/** Inputs remembered on this device between visits. */
export function useSaved<S extends object>(key: string, initial: S): [S, (p: Partial<S> | ((s: S) => Partial<S>)) => void, () => void] {
  const [s, setS] = useState<S>(initial);
  const k = `sarva:calc:${key}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(k);
      if (raw) setS({ ...initial, ...JSON.parse(raw) });
    } catch {
      /* blocked storage: defaults */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  const set = useCallback(
    (p: Partial<S> | ((s: S) => Partial<S>)) =>
      setS((prev) => {
        const next = { ...prev, ...(typeof p === 'function' ? p(prev) : p) };
        try {
          localStorage.setItem(k, JSON.stringify(next));
        } catch {
          /* fine */
        }
        return next;
      }),
    [k],
  );
  const reset = useCallback(() => {
    setS(initial);
    try {
      localStorage.removeItem(k);
    } catch {
      /* fine */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return [s, set, reset];
}

const labelCls = 'flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink2';

/**
 * A number box that also takes sums: "1,250", "12*3", "2.5e3", "(40+60)/2".
 * The sum's answer shows under it. `value` is NaN while the box is empty or unreadable.
 */
export function NumInput(props: {
  label: ReactNode;
  value: number;
  onChange: (v: number) => void;
  unit?: ReactNode;
  prefix?: ReactNode;
  min?: number;
  max?: number;
  /** Extra check: return a message to show instead of using the value. */
  check?: (v: number) => string | undefined;
  hint?: ReactNode;
  placeholder?: string;
  big?: boolean;
  integer?: boolean;
  id?: string;
  /** Money: takes 5L / 2cr / 10k and shows the grouped amount under the box. */
  money?: Currency;
}) {
  const read = props.money ? readAmount : readNumber;
  const auto = useId();
  const id = props.id ?? auto;
  const [text, setText] = useState(() => (Number.isFinite(props.value) ? plainNum(props.value) : ''));
  const last = useRef(props.value);
  // Follow changes made elsewhere (swap, reset, presets) without fighting the typing.
  useEffect(() => {
    if (Object.is(props.value, last.current)) return;
    last.current = props.value;
    setText(Number.isFinite(props.value) ? plainNum(props.value) : '');
  }, [props.value]);
  const v = read(text);
  const problem =
    text.trim() === ''
      ? undefined
      : v === undefined
        ? 'Not a number'
        : props.integer && !Number.isInteger(v)
          ? 'Use a whole number'
          : props.min !== undefined && v < props.min
            ? `At least ${props.min.toLocaleString()}`
            : props.max !== undefined && v > props.max
              ? `At most ${props.max.toLocaleString()}`
              : props.check?.(v);
  const isSum = v !== undefined && !problem && !/^[-+]?[\d,]*\.?\d*(?:e[-+]?\d+)?$/i.test(text.trim());
  const moneyHint = props.money && v !== undefined && !problem && Math.abs(v) >= 10000 ? money(v, props.money, Number.isInteger(v) ? 0 : 2) : undefined;
  return (
    <div className={labelCls}>
      <label htmlFor={id}>{props.label}</label>
      <span className={`flex items-center rounded-lg border bg-surface focus-within:border-accent-strong ${problem ? 'border-danger' : 'border-line-strong'}`}>
        {(props.prefix ?? props.money) && <span className="flex-none pl-3 text-[13px] text-muted">{props.prefix ?? props.money!.symbol.trim()}</span>}
        <input
          id={id}
          className={`h-9 w-full min-w-0 border-0 bg-transparent px-3 text-ink outline-none tabular-nums ${props.big ? 'h-11 text-lg font-semibold' : 'text-[14px]'} ${props.prefix || props.money ? 'pl-1.5' : ''}`}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={text}
          placeholder={props.placeholder}
          aria-invalid={problem ? true : undefined}
          onChange={(e) => {
            const t = e.target.value;
            setText(t);
            const n = read(t);
            const ok = n !== undefined && !(props.integer && !Number.isInteger(n)) && !(props.min !== undefined && n < props.min) && !(props.max !== undefined && n > props.max) && !props.check?.(n);
            const next = t.trim() === '' || !ok ? NaN : n!;
            last.current = next;
            props.onChange(next);
          }}
          onBlur={() => {
            if ((isSum || (props.money && /[a-z]/i.test(text))) && v !== undefined) setText(plainNum(v));
          }}
        />
        {props.unit && <span className="flex-none pr-3 text-[13px] font-normal text-muted">{props.unit}</span>}
      </span>
      {problem ? (
        <span className="text-xs font-normal text-danger" role="alert">{problem}</span>
      ) : isSum || moneyHint ? (
        <span className="text-xs font-normal text-muted tabular-nums" data-hint>= {moneyHint ?? plainNum(v!)}</span>
      ) : (
        props.hint && <span className="text-xs font-normal text-muted">{props.hint}</span>
      )}
    </div>
  );
}

/** The headline answer. */
export function Answer({ label, value, sub, copy, tone, children }: { label: ReactNode; value: ReactNode; sub?: ReactNode; copy?: string; tone?: 'good' | 'warn' | 'bad'; children?: ReactNode }) {
  const toneCls = tone === 'good' ? 'text-accent-strong' : tone === 'bad' ? 'text-danger' : tone === 'warn' ? 'text-[var(--warn)]' : 'text-ink';
  return (
    <section className="card flex flex-col gap-1 p-4" data-answer>
      <div className="flex items-center gap-2">
        <h2 className="m-0 text-[13px] font-medium text-ink2">{label}</h2>
        {copy && (
          <span className="ml-auto">
            <CopyBtn small text={() => copy} />
          </span>
        )}
      </div>
      <p className={`h-display m-0 text-[clamp(1.6rem,3.2vw,2.4rem)] font-semibold leading-tight tabular-nums [overflow-wrap:anywhere] ${toneCls}`} data-value>
        {value}
      </p>
      {sub && <p className="m-0 text-[13px] text-ink2 [overflow-wrap:anywhere]" data-sub>{sub}</p>}
      {children}
    </section>
  );
}

/** Label / value rows under the answer. */
export function Rows({ title, rows, right }: { title?: ReactNode; rows: [ReactNode, ReactNode, string?][]; right?: ReactNode }) {
  return (
    <section className="card overflow-hidden" data-rows>
      {title && (
        <div className="flex items-center gap-2 border-b border-line px-3.5 py-2">
          <h2 className="m-0 text-[13px] font-semibold">{title}</h2>
          {right && <span className="ml-auto">{right}</span>}
        </div>
      )}
      <dl className="m-0 divide-y divide-line">
        {rows.map(([k, v, key], i) => (
          <div key={key ?? i} className="flex items-baseline justify-between gap-4 px-3.5 py-2 text-[14px]" data-row={key ?? (typeof k === 'string' ? k : undefined)}>
            <dt className="text-ink2">{k}</dt>
            <dd className="m-0 text-right font-medium text-ink [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ResetBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={onClick}>
      <Icon d="M4 4v6h6M4.5 15a8 8 0 1 0 1.9-8.3L4 10" />
      Reset
    </button>
  );
}

/** A calculator workspace: inputs and answers on the left, options on the right. */
export function CalcLayout({ children, panel, panelTitle, actions, copy, copyLabel = 'Copy result', onReset, wide }: { children: ReactNode; panel?: ReactNode; panelTitle?: string; actions?: ReactNode; copy?: () => string; copyLabel?: string; onReset?: () => void; wide?: boolean }) {
  return (
    <ToolLayout
      mainLabel="Calculator"
      wide={wide}
      actions={
        <>
          {onReset && <ResetBtn onClick={onReset} />}
          {actions}
          {copy && <CopyBtn primary label={copyLabel} text={copy} />}
        </>
      }
      panelTitle={panel ? (panelTitle ?? 'Options') : undefined}
      panel={panel}
    >
      <div className="mx-auto flex w-full max-w-[880px] flex-col gap-3">{children}</div>
    </ToolLayout>
  );
}

/** A grid of buttons where one is picked (for more choices than fit a segmented row). */
export function PickGrid<T extends string>({ label, value, options, onChange, columns = 2 }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; columns?: number }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">{label}</legend>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={o.value === value} className={`h-9 truncate rounded-lg border px-2 text-[13px] font-medium ${o.value === value ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const CUR_KEY = 'sarva:calc:currency';
function defaultCurrency(): string {
  if (typeof navigator === 'undefined') return 'USD';
  const l = navigator.language || '';
  if (/-IN$/i.test(l) || l === 'hi') return 'INR';
  if (/-GB$/i.test(l)) return 'GBP';
  if (/-(AE)$/i.test(l)) return 'AED';
  if (/^(de|fr|es|it|nl|pt|fi|el|sk|sl|et|lv|lt)\b/i.test(l) || /-(DE|FR|ES|IT|NL|IE|AT|BE|PT|FI)$/i.test(l)) return 'EUR';
  return 'USD';
}

/** One currency for every money tool, remembered on this device. */
export function useCurrency(): [Currency, (code: string) => void] {
  const [code, setCode] = useState('INR');
  useEffect(() => {
    try {
      setCode(localStorage.getItem(CUR_KEY) ?? defaultCurrency());
    } catch {
      setCode(defaultCurrency());
    }
  }, []);
  const set = useCallback((c: string) => {
    setCode(c);
    try {
      localStorage.setItem(CUR_KEY, c);
    } catch {
      /* fine */
    }
  }, []);
  return [CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0], set];
}

export function CurrencyPick({ value, onChange }: { value: Currency; onChange: (code: string) => void }) {
  return <PickGrid label="Currency" value={value.code} onChange={onChange} columns={5} options={CURRENCIES.map((c) => ({ value: c.code, label: c.symbol.trim() }))} />;
}

/** Short money for chart axes: ₹12L, ₹1.2Cr, $250K, $1.5M. */
export function shortMoney(v: number, c: Currency): string {
  const a = Math.abs(v);
  const sym = c.symbol.trim();
  const n = (x: number) => fmtNum(x, { sig: 3 });
  if (c.grouping === 'indian') {
    if (a >= 1e7) return `${sym}${n(v / 1e7)}Cr`;
    if (a >= 1e5) return `${sym}${n(v / 1e5)}L`;
    if (a >= 1e3) return `${sym}${n(v / 1e3)}K`;
    return `${sym}${n(v)}`;
  }
  if (a >= 1e9) return `${sym}${n(v / 1e9)}B`;
  if (a >= 1e6) return `${sym}${n(v / 1e6)}M`;
  if (a >= 1e3) return `${sym}${n(v / 1e3)}K`;
  return `${sym}${n(v)}`;
}

/** A row of figures: the first is the headline. */
export function Stats({ items }: { items: { label: string; value: string; sub?: string; key?: string; tone?: 'good' | 'bad' }[] }) {
  return (
    <section className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${items.length > 3 ? 150 : 180}px, 1fr))` }} data-stats>
      {items.map((it, i) => (
        <div key={it.key ?? it.label} className={`card flex min-w-0 flex-col gap-0.5 p-3.5 ${i === 0 ? 'border-accent-strong/40 bg-accent-soft/40' : ''}`} data-stat={it.key ?? it.label}>
          <span className="text-[12.5px] font-medium text-ink2">{it.label}</span>
          <span className={`h-display text-[clamp(1.15rem,2.2vw,1.55rem)] font-semibold leading-tight tabular-nums [overflow-wrap:anywhere] ${it.tone === 'bad' ? 'text-danger' : it.tone === 'good' ? 'text-accent-strong' : 'text-ink'}`} data-value>{it.value}</span>
          {it.sub && <span className="text-[12px] text-muted">{it.sub}</span>}
        </div>
      ))}
    </section>
  );
}

/** A scrolling table with a "Save CSV" button. Cells are display strings; csv gives raw numbers. */
export function Schedule({ title, head, rows, csv, csvHead, name, right }: { title: ReactNode; head: string[]; rows: string[][]; csv: () => (string | number)[][]; csvHead?: string[]; name: string; right?: ReactNode }) {
  return (
    <section className="card overflow-hidden" data-schedule>
      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2">
        <h2 className="m-0 mr-auto text-[13px] font-semibold">{title}</h2>
        {right}
        <button
          type="button"
          className="icon-quiet h-7 w-auto gap-1 px-2 text-xs font-medium"
          onClick={() => saveText([csvHead ?? head, ...csv()].map((r) => r.map((c) => (typeof c === 'string' && /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n'), name, 'text/csv')}
        >
          <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" size={14} />
          Save CSV
        </button>
      </div>
      <div className="max-h-[340px] overflow-auto">
        <table className="w-full border-collapse text-[13px] tabular-nums">
          <thead className="sticky top-0 bg-surface2">
            <tr>
              {head.map((h, i) => (
                <th key={h} className={`px-3 py-1.5 font-semibold text-ink2 ${i ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((c, j) => (
                  <td key={j} className={`whitespace-nowrap px-3 py-1.5 ${j ? 'text-right' : 'text-left text-ink2'}`}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Inputs laid out in a card grid. */
export function Inputs({ children, cols = 3 }: { children: ReactNode; cols?: number }) {
  return (
    <section className="card grid gap-3 p-3.5" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${cols >= 3 ? 170 : 220}px, 1fr))` }} data-inputs>
      {children}
    </section>
  );
}

/** A labelled text box for things that aren't plain numbers: fractions, huge integers, lists. */
export function TextIn(props: { label: ReactNode; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode; placeholder?: string; mono?: boolean; big?: boolean; area?: boolean; rows?: number }) {
  const id = useId();
  const cls = `w-full min-w-0 rounded-lg border bg-surface px-3 text-ink outline-none focus:border-accent-strong ${props.error ? 'border-danger' : 'border-line-strong'} ${props.mono ? 'font-mono' : ''} ${props.big ? 'h-12 text-[20px] font-semibold' : 'text-[14px]'}`;
  return (
    <div className={labelCls}>
      <label htmlFor={id}>{props.label}</label>
      {props.area ? (
        <textarea id={id} className={`${cls} resize-y py-2 leading-relaxed`} rows={props.rows ?? 4} value={props.value} placeholder={props.placeholder} spellCheck={false} onChange={(e) => props.onChange(e.target.value)} aria-invalid={props.error ? true : undefined} />
      ) : (
        <input id={id} className={`${cls} ${props.big ? '' : 'h-9'} tabular-nums`} value={props.value} placeholder={props.placeholder} spellCheck={false} autoComplete="off" onChange={(e) => props.onChange(e.target.value)} aria-invalid={props.error ? true : undefined} />
      )}
      {props.error ? <span className="text-xs font-normal text-danger" role="alert">{props.error}</span> : props.hint && <span className="text-xs font-normal text-muted">{props.hint}</span>}
    </div>
  );
}
