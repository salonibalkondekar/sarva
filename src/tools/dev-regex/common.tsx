import { useEffect, useState } from 'react';
import { FLAGS, runRegex, splitLiteral, type RxRes } from '../../lib/dev/regex.ts';

/** The pattern follows you between the regex tools in this tab. */
const KEY = 'sarva:regex';
export function sharedPattern(fallback: { pattern: string; flags: string }): { pattern: string; flags: string } {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (v && typeof v.pattern === 'string') return { pattern: v.pattern, flags: v.flags ?? 'g' };
  } catch {
    /* fall back */
  }
  return fallback;
}
export function keepPattern(pattern: string, flags: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ pattern, flags }));
  } catch {
    /* private mode: fine */
  }
}

/** /pattern/ with its flags as small on/off buttons. */
export function RegexInput({ pattern, flags, onChange, error, only }: { pattern: string; flags: string; onChange: (p: { pattern?: string; flags?: string }) => void; error?: string; only?: string }) {
  const change = (p: { pattern?: string; flags?: string }) => {
    keepPattern(p.pattern ?? pattern, p.flags ?? flags);
    onChange(p);
  };
  return (
    <div className="card flex flex-col gap-2 p-3" data-regex>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
        Regular expression
        <span className={`flex items-center rounded-lg border bg-surface font-mono text-[14px] ${error ? 'border-danger' : 'border-line-strong focus-within:border-accent-strong'}`}>
          <span className="pl-3 text-muted">/</span>
          <input
            className="min-w-0 flex-1 border-0 bg-transparent px-1 py-2 font-mono text-ink outline-none"
            aria-label="Regular expression"
            spellCheck={false}
            value={pattern}
            placeholder="\b\w+@\w+\.\w+\b"
            onChange={(e) => {
              const lit = splitLiteral(e.target.value);
              change(lit.flags !== undefined ? { pattern: lit.pattern, flags: lit.flags } : { pattern: e.target.value });
            }}
          />
          <span className="pr-3 text-muted">/{flags}</span>
        </span>
      </label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Flags">
        {FLAGS.filter((f) => !only || only.includes(f.f)).map((f) => {
          const on = flags.includes(f.f);
          return (
            <button key={f.f} type="button" aria-pressed={on} title={f.name} className={`h-7 rounded-md border px-2 text-[12px] whitespace-nowrap ${on ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => change({ flags: on ? flags.replace(f.f, '') : [...flags + f.f].sort((a, b) => 'dgimsuvy'.indexOf(a) - 'dgimsuvy'.indexOf(b)).join('') })}>
              <span className="font-mono font-semibold">{f.f}</span> {f.name}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger" data-regex-error>
          {error}
        </p>
      )}
    </div>
  );
}

/** Runs a regex in the background whenever its inputs change; slow patterns are stopped. */
export function useRegex(req: { pattern: string; flags: string; text: string; op: 'match' | 'replace' | 'split'; replace?: string; limit?: number } | null) {
  const [state, setState] = useState<{ res: RxRes | null; error: string; busy: boolean }>({ res: null, error: '', busy: false });
  const key = req ? JSON.stringify(req) : '';
  useEffect(() => {
    if (!req || !req.pattern) {
      setState({ res: null, error: '', busy: false });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, busy: true }));
    const t = setTimeout(() => {
      runRegex(req).then(
        (res) => live && setState({ res, error: res.error ?? '', busy: false }),
        (e: Error) => live && setState({ res: null, error: e.message, busy: false }),
      );
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}
