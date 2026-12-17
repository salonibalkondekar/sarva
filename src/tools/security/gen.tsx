import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { Icon, icons, NumberField } from '../../ui/fields.tsx';
import { CopyBtn, saveText } from '../../ui/text/kit.tsx';
import { strength, type Strength } from '../../lib/security/random.ts';

export const refreshIcon = 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7';
const eye = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
const eyeOff = 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2';

/** Options remembered on this device between visits (never the generated values). */
function useSaved<S extends object>(key: string, initial: S): [S, (p: Partial<S>) => void, () => void] {
  const [s, setS] = useState<S>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`sarva:gen:${key}`);
      if (raw) setS({ ...initial, ...JSON.parse(raw) });
    } catch {
      /* blocked storage: start from the defaults */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(
    (p: Partial<S>) =>
      setS((prev) => {
        const nextS = { ...prev, ...p };
        try {
          localStorage.setItem(`sarva:gen:${key}`, JSON.stringify(nextS));
        } catch {
          /* fine without it */
        }
        return nextS;
      }),
    [key],
  );
  const reset = useCallback(() => {
    setS(initial);
    try {
      localStorage.removeItem(`sarva:gen:${key}`);
    } catch {
      /* fine */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [s, set, reset];
}

const BAR = ['bg-danger', 'bg-danger', 'bg-warn', 'bg-accent', 'bg-accent'];

export function StrengthCard({ st, note }: { st: Strength; note?: ReactNode }) {
  return (
    <div className="card flex flex-col gap-2 px-4 py-3" data-strength={st.word}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="h-display text-xl font-semibold">{st.word}</span>
        <span className="text-sm tabular-nums text-ink2" data-bits>{Math.round(st.bits * 10) / 10} bits</span>
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`block h-1.5 rounded-full ${i <= st.level ? BAR[st.level] : 'bg-surface2'}`} />
        ))}
      </div>
      <p className="m-0 text-[13px] text-muted">
        Guessing it would take {st.crack} at 100 billion tries a second.{note ? <> {note}</> : null}
      </p>
    </div>
  );
}

export interface GenCtx<S> {
  s: S;
  set: (p: Partial<S>) => void;
}

interface Props<S extends { count: number }> {
  /** Key for remembered options. */
  id: string;
  initial: S;
  /** Makes one value. */
  make: (s: S) => string;
  /** Entropy of one value in bits; null hides the strength card. */
  bits?: (s: S) => number | null;
  /** A reason the options can't make anything, shown instead of results. */
  problem?: (s: S) => string | null;
  /** Load anything the generator needs first (e.g. a word list). */
  ready?: () => Promise<unknown>;
  panel: (c: GenCtx<S>) => ReactNode;
  saveName: string;
  /** Largest "How many". */
  maxCount?: number;
  /** Extra line under the strength readout. */
  note?: (s: S) => ReactNode;
  /** Smaller type for long values such as keys. */
  long?: boolean;
  /** A plain information card instead of the strength readout. */
  info?: (s: S) => ReactNode;
  /** Values that must not repeat within one list (e.g. short PINs): sets an upper bound on how many. */
  distinct?: (s: S) => number;
}

/** The workspace for generators: results with copy buttons, strength, options on the right. */
export default function GenTool<S extends { count: number }>(p: Props<S>) {
  const [s, set, reset] = useSaved(p.id, p.initial);
  const [nonce, setNonce] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [loaded, setLoaded] = useState(!p.ready);
  useEffect(() => {
    if (p.ready) p.ready().then(() => setLoaded(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const problem = p.problem?.(s) ?? null;
  const count = Math.max(1, Math.min(p.maxCount ?? 500, Math.floor(s.count) || 1));
  const values = useMemo(() => {
    if (!loaded || problem) return [];
    const out: string[] = [];
    const limit = p.distinct?.(s);
    if (limit !== undefined && Number.isFinite(limit)) {
      const seen = new Set<string>();
      const want = Math.min(count, limit);
      for (let tries = 0; seen.size < want && tries < want * 50; tries++) seen.add(p.make(s));
      return [...seen];
    }
    for (let i = 0; i < count; i++) out.push(p.make(s));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, nonce, loaded, problem, count]);
  const bits = loaded && !problem ? (p.bits?.(s) ?? null) : null;
  const all = values.join('\n');
  const one = values.length === 1;

  return (
    <ToolLayout
      mainLabel="Results"
      actions={
        <>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" onClick={() => setNonce((n) => n + 1)} disabled={!values.length}>
            <Icon d={refreshIcon} />
            New
          </button>
          <button type="button" className="btn border-0 bg-transparent text-ink hover:bg-surface2" disabled={!values.length} onClick={() => saveText(all + '\n', p.saveName)}>
            <Icon d={icons.download} />
            Save list
          </button>
          <CopyBtn primary label={one ? 'Copy' : `Copy all ${values.length}`} text={() => all} disabled={!values.length} />
        </>
      }
      panelTitle="Options"
      panel={
        <>
          {p.panel({ s, set })}
          <NumberField label="How many" value={s.count} min={1} max={p.maxCount ?? 500} onChange={(count) => set({ count } as Partial<S>)} />
          <button type="button" className="self-start text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={reset}>
            Reset options
          </button>
        </>
      }
    >
      {problem ? (
        <p role="alert" className="m-0 rounded-xl bg-warn-soft p-3 text-sm font-medium text-warn">{problem}</p>
      ) : (
        <>
          {bits !== null && <StrengthCard st={strength(bits)} note={p.note?.(s)} />}
          {p.info && loaded && <div className="card px-4 py-3 text-sm text-ink2" data-info>{p.info(s)}</div>}
          <div className="card flex min-h-0 flex-col overflow-hidden">
            <div className="flex min-h-10 items-center gap-3 border-b border-line px-3 py-1.5">
              <span className="text-[13px] font-semibold">{one ? 'Result' : `${values.length} results`}</span>
              {values.length < count && <span className="text-xs text-muted">only {values.length} different ones are possible</span>}
              <button type="button" className="icon-quiet ml-auto h-7 w-auto gap-1 px-2 text-xs font-medium" aria-pressed={hidden} onClick={() => setHidden((h) => !h)}>
                <Icon d={hidden ? eye : eyeOff} size={14} />
                {hidden ? 'Show' : 'Hide'}
              </button>
            </div>
            <ol className="m-0 max-h-[calc(100vh-330px)] min-h-[120px] list-none overflow-auto p-0" data-values>
              {values.map((v, i) => (
                <li key={i} className="group flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0 hover:bg-surface2">
                  {!one && <span className="w-8 flex-none text-right text-xs tabular-nums text-muted">{i + 1}</span>}
                  <code data-value className={`min-w-0 flex-1 select-all whitespace-pre-wrap font-mono [overflow-wrap:anywhere] ${one ? (p.long ? 'text-base leading-relaxed' : 'text-2xl leading-snug') : p.long ? 'text-[13px]' : 'text-[15px]'} ${hidden ? 'blur-sm' : ''}`}>
                    {v}
                  </code>
                  <CopyBtn small label="Copy" text={() => v} />
                </li>
              ))}
              {!loaded && <li className="px-3 py-4 text-sm text-muted">Loading…</li>}
            </ol>
          </div>
        </>
      )}
    </ToolLayout>
  );
}

/** A set of on/off chips in one row, e.g. character groups. */
export function Chips<K extends string>({ label, items, on, toggle }: { label: string; items: { key: K; label: string }[]; on: (k: K) => boolean; toggle: (k: K) => void }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink2">{label}</legend>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => (
          <button key={it.key} type="button" aria-pressed={on(it.key)} className={`h-9 rounded-lg border px-1 text-[13px] font-medium whitespace-nowrap ${on(it.key) ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-muted'}`} onClick={() => toggle(it.key)}>
            {it.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
