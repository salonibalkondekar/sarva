import { useMemo, useState } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, Pane, SaveBtn } from '../../ui/text/kit.tsx';
import { ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { check, combine, parseRules, TEMPLATES, type Template } from '../../lib/dev/gitignore.ts';

const KINDS: Template['kind'][] = ['Language', 'Framework', 'Editor', 'System', 'Tool'];
const KIND_NAME: Record<Template['kind'], string> = { Language: 'Languages', Framework: 'Frameworks', Editor: 'Editors', System: 'Systems', Tool: 'Other' };

const areaCls = 'w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-accent-strong';

export default function GitignoreGenerator() {
  const [s, set, reset] = useSaved('dev-gitignore', { ids: ['node', 'macos', 'vscode', 'env'], extra: '', test: 'node_modules/react/index.js\nsrc/app.ts\n.env\n.env.example\n.vscode/settings.json\n.vscode/tasks.json\nlogs/' });
  const [q, setQ] = useState('');
  const text = useMemo(() => combine(s.ids, s.extra), [s.ids, s.extra]);
  const rules = useMemo(() => parseRules(text), [text]);
  const verdicts = s.test.split('\n').map((l) => l.trim()).filter(Boolean).map((p) => check(rules, p));
  const toggle = (id: string) => set((o) => ({ ids: o.ids.includes(id) ? o.ids.filter((x) => x !== id) : [...o.ids, id] }));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = TEMPLATES.filter((t) => words.every((w) => `${t.name} ${t.id} ${t.kind}`.toLowerCase().includes(w)));
  const lineCount = text.split('\n').filter((l) => l && !l.startsWith('#')).length;
  return (
    <ToolLayout
      mainLabel=".gitignore"
      actions={
        <>
          <ResetBtn onClick={reset} />
          <SaveBtn text={() => text} name=".gitignore" type="application/octet-stream" label="Download" disabled={!text} />
          <CopyBtn primary label="Copy" text={() => text} disabled={!text} />
        </>
      }
    >
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <input className="field h-10 text-[14px]" type="search" aria-label="Search templates" placeholder="Search: python, unity, mac…" value={q} onChange={(e) => setQ(e.target.value)} />
          {KINDS.map((k) => {
            const list = shown.filter((t) => t.kind === k);
            if (!list.length) return null;
            return (
              <div key={k} role="group" aria-label={KIND_NAME[k]} className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-muted">{KIND_NAME[k]}</span>
                <div className="flex flex-wrap gap-1.5">
                  {list.map((t) => {
                    const on = s.ids.includes(t.id);
                    return (
                      <button key={t.id} type="button" aria-pressed={on} data-template={t.id} className={`h-8 rounded-full border px-3 text-[13px] whitespace-nowrap ${on ? 'border-accent-strong bg-accent-soft text-ink' : 'border-line-strong bg-surface text-ink2 hover:text-ink'}`} onClick={() => toggle(t.id)}>
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {!shown.length && <p className="m-0 text-sm text-muted">No template matches. Add your own lines below.</p>}
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink2">
            Your own lines
            <textarea className={areaCls} rows={3} value={s.extra} spellCheck={false} placeholder={'uploads/\n*.sqlite'} onChange={(e) => set({ extra: e.target.value })} />
          </label>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <Pane title=".gitignore" info={`${lineCount} rules`} className="max-h-[420px]">
            <pre className="m-0 min-h-[160px] flex-1 overflow-auto p-3.5 font-mono text-[13px] leading-relaxed text-ink" data-output>
              {text || <span className="text-muted">Pick a template or add lines.</span>}
            </pre>
          </Pane>
          <Pane title="Test paths" info="End folders with /">
            <textarea className="block min-h-[84px] w-full resize-y border-0 bg-transparent p-3.5 font-mono text-[13px] leading-relaxed text-ink outline-none" aria-label="Paths to test" rows={3} value={s.test} spellCheck={false} placeholder="src/app.ts" onChange={(e) => set({ test: e.target.value })} />
            {verdicts.length > 0 && (
              <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
                {verdicts.map((v, i) => (
                  <li key={i} className="flex items-baseline gap-2 px-3.5 py-1.5 text-[13px]" data-verdict={v.ignored ? 'ignored' : 'kept'}>
                    <span className={`w-16 flex-none font-medium ${v.ignored ? 'text-ink2' : 'text-accent-strong'}`}>{v.ignored ? 'Ignored' : 'Kept'}</span>
                    <code className="min-w-0 flex-1 truncate font-mono">{v.path}</code>
                    {v.rule && (
                      <span className="flex-none text-[12px] text-muted" data-rule>
                        {v.via ? `folder ${v.via} · ` : ''}
                        <code className="font-mono">{v.rule.text}</code> line {v.rule.line}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Pane>
        </div>
      </div>
    </ToolLayout>
  );
}
