import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn } from '../../ui/text/kit.tsx';
import { useSaved } from '../../ui/calc/kit.tsx';
import { fillIn, GIT_GROUPS, PLACEHOLDERS, type Holder } from '../../lib/dev/gitref.ts';

const fieldCls = 'h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent-strong';

export default function GitCommandReference() {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const [vals, setVals, reset] = useSaved<Record<Holder, string>>('dev-git-ref', { branch: '', remote: '', file: '', commit: '' });
  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return GIT_GROUPS.filter((g) => group === 'all' || g.id === group)
      .map((g) => ({ ...g, cmds: g.cmds.filter((c) => words.every((w) => `${c.task} ${c.cmd} ${c.note ?? ''} ${c.also ?? ''} ${g.name}`.toLowerCase().includes(w))) }))
      .filter((g) => g.cmds.length);
  }, [q, group]);
  const filled = Object.values(vals).some((v) => v.trim());
  return (
    <ToolLayout
      mainLabel="Git commands"
      panelTitle="Fill in"
      panel={
        <>
          {PLACEHOLDERS.map((p) => (
            <label key={p.key} className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
              {p.label}
              <input className={fieldCls} value={vals[p.key]} placeholder={p.start} spellCheck={false} autoComplete="off" onChange={(e) => setVals({ [p.key]: e.target.value })} />
            </label>
          ))}
          {filled && (
            <button type="button" className="self-start text-[13px] text-ink2 underline hover:text-ink" onClick={reset}>
              Clear
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <input className="field h-11 text-[15px]" type="search" aria-label="Search git commands" placeholder="What do you want to do? “undo commit”, “rename branch”…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind">
          {[{ id: 'all', name: 'All' }, ...GIT_GROUPS].map((g) => (
            <button key={g.id} type="button" aria-pressed={group === g.id} className={`h-8 rounded-full border px-3 text-[13px] whitespace-nowrap ${group === g.id ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => setGroup(g.id)}>
              {g.name}
            </button>
          ))}
        </div>
        {groups.map((g) => (
          <section key={g.id} className="card overflow-hidden" data-group={g.id}>
            <h2 className="m-0 border-b border-line px-3.5 py-2 text-[13px] font-semibold">{g.name}</h2>
            <ul className="m-0 list-none divide-y divide-line p-0">
              {g.cmds.map((c) => {
                const cmd = fillIn(c.cmd, vals);
                return (
                  <li key={c.cmd} className="grid gap-x-4 gap-y-1 px-3.5 py-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]" data-cmd>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-[13.5px] text-ink">
                        {c.task}
                        {c.risky && (
                          <span className="ml-2 rounded bg-[color-mix(in_oklab,var(--warn)_14%,transparent)] px-1.5 py-px text-[11px] font-semibold whitespace-nowrap text-[var(--warn)]" data-risky>
                            Careful
                          </span>
                        )}
                      </span>
                      {c.note && <span className="text-[12px] text-muted">{c.note}</span>}
                    </div>
                    <div className="flex min-w-0 items-start gap-2">
                      <code className="min-w-0 flex-1 rounded-md bg-surface2 px-2 py-1 font-mono text-[12.5px] break-words text-ink" data-code>
                        {cmd}
                      </code>
                      <CopyBtn small label="Copy" text={() => cmd} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {!groups.length && <p className="m-0 text-sm text-muted">Nothing matches. Try fewer words.</p>}
      </div>
    </ToolLayout>
  );
}
