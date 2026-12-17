import { CalcLayout, CopyBtn, Inputs, PickGrid, Rows, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { asCommand, buildCommit, COMMIT_TYPES, impliedBump, lintCommit, type CommitParts, type Lint } from '../../lib/dev/commit.ts';

interface S extends CommitParts {
  mode: 'write' | 'check';
  wrap: boolean;
  pasted: string;
}

const BUMP_TEXT = { major: 'Calls for a major release', minor: 'Calls for a minor release', patch: 'Calls for a patch release', none: 'No release needed on its own' };

function Issues({ list }: { list: Lint[] }) {
  if (!list.length)
    return (
      <p className="m-0 text-[13px] text-accent-strong" data-clean>
        ✓ Follows Conventional Commits.
      </p>
    );
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0" data-issues>
      {list.map((i) => (
        <li key={i.text} className={`text-[13px] ${i.level === 'error' ? 'text-danger' : 'text-[var(--warn)]'}`} data-issue={i.level}>
          {i.level === 'error' ? '✗' : '!'} {i.text}
        </li>
      ))}
    </ul>
  );
}

export default function ConventionalCommitBuilder() {
  const [s, set, reset] = useSaved<S>('dev-commit', {
    mode: 'write',
    type: 'feat',
    scope: 'auth',
    breaking: false,
    subject: 'sign in with a magic link',
    body: '',
    breakingNote: '',
    closes: '',
    coauthors: '',
    wrap: true,
    pasted: 'Fix(api): Fixed the timeout.\nThe client now retries.',
  });
  const msg = buildCommit(s, s.wrap);
  const check = lintCommit(s.mode === 'write' ? msg : s.pasted);
  const head = msg.split('\n')[0];
  const p = check.parsed;
  return (
    <CalcLayout
      onReset={reset}
      copy={s.mode === 'write' ? () => msg : undefined}
      copyLabel="Copy message"
      actions={s.mode === 'write' ? <CopyBtn label="Copy as command" text={() => asCommand(msg)} /> : undefined}
      panel={
        <>
          <Segmented label="Mode" name="cc-mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: 'write', label: 'Write' }, { value: 'check', label: 'Check' }]} />
          {s.mode === 'write' && (
            <>
              <PickGrid label="Type" value={s.type} onChange={(type) => set({ type })} options={COMMIT_TYPES.map((t) => ({ value: t.value, label: t.label }))} columns={3} />
              <p className="-mt-2 m-0 text-[12.5px] text-muted" data-type-help>{COMMIT_TYPES.find((t) => t.value === s.type)?.what}</p>
              <Check label="Breaking change" checked={s.breaking} onChange={(breaking) => set({ breaking })} />
              <Check label="Wrap body at 72" checked={s.wrap} onChange={(wrap) => set({ wrap })} />
            </>
          )}
        </>
      }
    >
      {s.mode === 'write' ? (
        <>
          <section className="card grid gap-3 p-3.5 sm:grid-cols-[1fr_2fr]" data-inputs>
            <TextIn label="Scope" value={s.scope} onChange={(scope) => set({ scope })} mono placeholder="api, ui (optional)" />
            <TextIn label="Summary" value={s.subject} onChange={(subject) => set({ subject })} placeholder="add paging to the users list" hint={<span className={head.length > 72 ? 'text-[var(--warn)]' : ''}>{head.length} of 72 on the first line</span>} />
            <div className="sm:col-span-2">
              <TextIn label="Body" value={s.body} onChange={(body) => set({ body })} area rows={3} placeholder="Why the change, and what it does (optional)" />
            </div>
            {s.breaking && (
              <div className="sm:col-span-2">
                <TextIn label="What breaks" value={s.breakingNote} onChange={(breakingNote) => set({ breakingNote })} area rows={2} placeholder="The page option replaces offset." />
              </div>
            )}
            <TextIn label="Closes issues" value={s.closes} onChange={(closes) => set({ closes })} mono placeholder="12, 31 or PROJ-9" />
            <TextIn label="Co-authors" value={s.coauthors} onChange={(coauthors) => set({ coauthors })} placeholder="Name <email>; Name <email>" />
          </section>
          <section className="card flex flex-col gap-3 p-4">
            <pre className="m-0 overflow-auto rounded-lg bg-surface2 px-3.5 py-3 font-mono text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink" data-message>
              {msg}
            </pre>
            <Issues list={check.issues} />
            <p className="m-0 text-[13px] text-ink2" data-bump={impliedBump(p)}>
              {BUMP_TEXT[impliedBump(p)]}
            </p>
          </section>
        </>
      ) : (
        <>
          <Inputs cols={1}>
            <TextIn label="Commit message" value={s.pasted} onChange={(pasted) => set({ pasted })} area rows={6} mono placeholder="feat(api): add paging" />
          </Inputs>
          {s.pasted.trim() && (
            <section className="card flex flex-col gap-2 p-4">
              <Issues list={check.issues} />
              {p.type && (
                <p className="m-0 text-[13px] text-ink2" data-bump={impliedBump(p)}>
                  {BUMP_TEXT[impliedBump(p)]}
                </p>
              )}
            </section>
          )}
          {p.type && (
            <Rows
              title="Read as"
              rows={[
                ['Type', <code className="font-mono">{p.type}</code>, 'type'],
                ['Scope', p.scope ? <code className="font-mono">{p.scope}</code> : '—', 'scope'],
                ['Breaking', p.breaking ? 'Yes' : 'No', 'breaking'],
                ['Summary', p.subject || '—', 'subject'],
                ['Body', p.body ? (p.body.split('\n').length === 1 ? '1 line' : `${p.body.split('\n').length} lines`) : '—', 'body'],
                ...p.footers.map((f, i): [string, string, string] => [f.key, f.value, `footer-${i}`]),
              ]}
            />
          )}
        </>
      )}
    </CalcLayout>
  );
}
