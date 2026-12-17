import { useState, type ReactNode } from 'react';
import { Icon, icons } from '../../ui/fields.tsx';
import { copyText } from '../../ui/text/kit.tsx';
import { fmtNum } from '../../lib/calc/format.ts';

export const n = (v: number) => fmtNum(v);
export const plural = (v: number, word: string, many = `${word}s`) => `${fmtNum(v)} ${Math.abs(v) === 1 ? word : many}`;

function CopyIcon({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="icon-quiet h-7 w-7 flex-none"
      aria-label={`Copy ${label}`}
      title="Copy"
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }
      }}
    >
      <Icon d={done ? 'M5 12l5 5L20 7' : icons.copy} size={14} />
    </button>
  );
}

/** Rows of values, each with its own copy button. */
export function CopyRows({ title, rows, right }: { title?: ReactNode; rows: [string, string, string, ReactNode?][]; right?: ReactNode }) {
  return (
    <section className="card overflow-hidden" data-rows>
      {title && (
        <div className="flex items-center gap-2 border-b border-line px-3.5 py-2">
          <h2 className="m-0 text-[13px] font-semibold">{title}</h2>
          {right && <span className="ml-auto">{right}</span>}
        </div>
      )}
      <dl className="m-0 divide-y divide-line">
        {rows.map(([k, v, key, note]) => (
          <div key={key} className="flex items-center gap-3 py-1 pr-1.5 pl-3.5 text-[14px]" data-row={key}>
            <dt className="w-[11rem] flex-none text-ink2 max-sm:w-[7.5rem]">{k}</dt>
            <dd className="m-0 min-w-0 flex-1 font-medium text-ink [overflow-wrap:anywhere]">
              <span data-v>{v}</span>
              {note && <span className="ml-2 text-[12px] font-normal text-muted">{note}</span>}
            </dd>
            <CopyIcon text={v} label={k} />
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A plain note under the inputs (a warning or an explanation). */
export function Note({ children, tone }: { children: ReactNode; tone?: 'warn' }) {
  return (
    <p className={`m-0 rounded-xl p-3 text-[14px] ${tone === 'warn' ? 'bg-[var(--warn-soft)] text-ink' : 'bg-surface2 text-ink2'}`} data-note>
      {children}
    </p>
  );
}

/** "HH:MM[:SS]" → seconds after midnight. */
export function readClock(v: string): number | undefined {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(v.trim());
  if (!m) return undefined;
  const [h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || mi > 59 || s > 59) return undefined;
  return h * 3600 + mi * 60 + s;
}

/** Seconds after midnight → "HH:MM" (or with seconds), 24-hour or 12-hour. */
export function clockText(sec: number, opts: { seconds?: boolean; twelve?: boolean } = {}): string {
  const s = ((Math.round(sec) % 86400) + 86400) % 86400;
  const h = Math.floor(s / 3600);
  const mi = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (x: number) => String(x).padStart(2, '0');
  const tail = `${p(mi)}${opts.seconds ? `:${p(ss)}` : ''}`;
  if (opts.twelve) return `${h % 12 || 12}:${tail} ${h < 12 ? 'am' : 'pm'}`;
  return `${p(h)}:${tail}`;
}

/** "3 years, 2 months, 5 days", leaving out zero parts. */
export function ymdWords(d: { years: number; months: number; days: number }): string {
  const parts = [d.years && plural(d.years, 'year'), d.months && plural(d.months, 'month'), (d.days || (!d.years && !d.months)) && plural(d.days, 'day')].filter(Boolean);
  return parts.join(', ');
}
