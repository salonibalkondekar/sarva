import { useEffect, useState, type ReactNode } from 'react';
import { copyText } from '../../lib/clipboard.ts';
import type { LoadedPdf } from '../../ui/pdf/load.ts';
import { errorText } from '../../ui/run.tsx';

// Results worked out once per opened file and shared by the view and the report download.
const cache = new WeakMap<LoadedPdf, Map<string, Promise<unknown>>>();
export function cached<T>(pdf: LoadedPdf, key: string, fn: () => Promise<T>): Promise<T> {
  let m = cache.get(pdf);
  if (!m) cache.set(pdf, (m = new Map()));
  let p = m.get(key) as Promise<T> | undefined;
  if (!p) {
    p = fn();
    m.set(key, p);
  }
  return p;
}

export function useAsync<T>(pdf: LoadedPdf, key: string, fn: () => Promise<T>): { data: T | null; error: string } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setData(null);
    setError('');
    cached(pdf, key, fn)
      .then((d) => live && setData(d))
      .catch((e) => {
        console.error(e);
        if (live) setError(errorText(e, 'This PDF could not be read.'));
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, key]);
  return { data, error };
}

export function Loading({ text = 'Reading the PDF…' }: { text?: string }) {
  return (
    <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink2">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-strong border-t-transparent" aria-hidden="true" />
      {text}
    </p>
  );
}

export function Failed({ error }: { error: string }) {
  return <p role="alert" className="m-0 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>;
}

/** Shows loading / error / content for an async result. */
export function Async<T>({ state, children, text }: { state: { data: T | null; error: string }; children: (d: T) => ReactNode; text?: string }) {
  if (state.error) return <Failed error={state.error} />;
  if (!state.data) return <Loading text={text} />;
  return <>{children(state.data)}</>;
}

export function Stats({ items }: { items: { label: string; value: ReactNode; hint?: string }[] }) {
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
      {items.map((it) => (
        <div key={it.label} className="card flex flex-col gap-0.5 px-3.5 py-3" data-stat={it.label}>
          <span className="text-xs font-medium text-muted">{it.label}</span>
          <span className="h-display text-xl font-semibold tabular-nums text-ink">{it.value}</span>
          {it.hint && <span className="text-xs text-muted">{it.hint}</span>}
        </div>
      ))}
    </div>
  );
}

export function Card({ title, children, right }: { title?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card overflow-hidden">
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h3 className="m-0 text-sm font-semibold">{title}</h3>
          {right}
        </div>
      )}
      <div>{children}</div>
    </section>
  );
}

export function Table({ head, rows, align, label }: { head: ReactNode[]; rows: ReactNode[][]; align?: ('l' | 'r')[]; label?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm" aria-label={label}>
        {head.some((h) => h !== '') && <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className={`whitespace-nowrap border-b border-line bg-surface2 px-3 py-2 text-xs font-semibold text-ink2 ${align?.[i] === 'r' ? 'text-right' : 'text-left'}`}>{h}</th>
            ))}
          </tr>
        </thead>}
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-line last:border-b-0">
              {r.map((c, ci) => (
                <td key={ci} className={`px-3 py-1.5 align-top ${align?.[ci] === 'r' ? 'text-right tabular-nums' : ''}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pill({ tone = 'neutral', children }: { tone?: 'ok' | 'warn' | 'bad' | 'neutral'; children: ReactNode }) {
  const cls = tone === 'ok' ? 'bg-accent-soft text-accent-strong' : tone === 'warn' ? 'bg-[#f59e0b26] text-[color:light-dark(#b45309,#fbbf24)]' : tone === 'bad' ? 'bg-danger-soft text-danger' : 'bg-surface2 text-ink2';
  return <span className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

export function Note({ tone = 'neutral', children }: { tone?: 'ok' | 'warn' | 'neutral'; children: ReactNode }) {
  const cls = tone === 'warn' ? 'border-[#f59e0b66] bg-[#f59e0b14]' : tone === 'ok' ? 'border-accent-strong/30 bg-accent-soft' : 'border-line bg-surface';
  return <div className={`rounded-xl border px-3.5 py-2.5 text-[13px] leading-relaxed text-ink ${cls}`}>{children}</div>;
}

export function CopyButton({ text, label = 'Copy report' }: { text: () => Promise<string> | string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost"
      onClick={async () => {
        try {
          if (!(await copyText(await text()))) throw new Error('copy refused');
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard refused */
        }
      }}
    >
      {done ? 'Copied' : label}
    </button>
  );
}

export const jsonFile = (name: string, data: unknown) => ({ name, blob: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }) });

export function csvFile(name: string, rows: (string | number | boolean | undefined)[][]) {
  const esc = (v: string | number | boolean | undefined) => {
    const s = v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return { name, blob: new Blob([`﻿${rows.map((r) => r.map(esc).join(',')).join('\n')}\n`], { type: 'text/csv' }) };
}

export const fmtNum = (n: number, d = 0) => n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
