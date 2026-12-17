import { Answer, CalcLayout, CopyBtn, Inputs, PickGrid, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import { branchName, refProblems } from '../../lib/dev/commit.ts';

interface S {
  prefix: string;
  ticket: string;
  text: string;
  joiner: '-' | '_';
  sep: '/' | '-';
  maxLen: number;
  dropFiller: boolean;
  lower: boolean;
}

const KINDS = ['feature', 'fix', 'hotfix', 'chore', 'docs', 'refactor', 'release', 'test'].map((k) => ({ value: k, label: k })).concat([{ value: '', label: 'none' }]);

export default function GitBranchNameGenerator() {
  const [s, set, reset] = useSaved<S>('dev-branch', { prefix: 'feature', ticket: 'PROJ-142', text: 'Let users sign in with a magic link', joiner: '-', sep: '/', maxLen: 60, dropFiller: true, lower: true });
  const lines = s.text.split('\n').map((l) => l.trim()).filter(Boolean);
  // a line may start with its own ticket ("PROJ-7 fix login"); otherwise one branch uses the Ticket box
  const names = (lines.length ? lines : ['']).map((line) => {
    const m = /^([A-Za-z][A-Za-z0-9]*-\d+|#\d+)[:\s]+(.*)$/.exec(line);
    return branchName({ ...s, text: m ? m[2] : line, ticket: m ? m[1].replace('#', '') : lines.length > 1 ? '' : s.ticket });
  });
  const main = names[0];
  const problems = refProblems(main);
  return (
    <CalcLayout
      onReset={reset}
      copy={() => (names.length > 1 ? names.join('\n') : main)}
      copyLabel={names.length > 1 ? 'Copy names' : 'Copy name'}
      panel={
        <>
          <PickGrid label="Kind" value={s.prefix} onChange={(prefix) => set({ prefix })} options={KINDS} columns={3} />
          <Segmented label="After the kind" name="br-sep" value={s.sep} onChange={(sep) => set({ sep })} options={[{ value: '/', label: 'feature/…' }, { value: '-', label: 'feature-…' }]} />
          <Segmented label="Between words" name="br-join" value={s.joiner} onChange={(joiner) => set({ joiner })} options={[{ value: '-', label: 'dash-case' }, { value: '_', label: 'snake_case' }]} />
          <Slider label="Longest" value={s.maxLen} onChange={(maxLen) => set({ maxLen })} min={20} max={100} step={5} format={(v) => `${v} characters`} />
          <Check label="Drop small words" checked={s.dropFiller} onChange={(dropFiller) => set({ dropFiller })} />
          <Check label="Lower case" checked={s.lower} onChange={(lower) => set({ lower })} />
        </>
      }
    >
      <Inputs cols={2}>
        <TextIn label="Ticket" value={s.ticket} onChange={(ticket) => set({ ticket })} mono placeholder="PROJ-142 or #88" />
        <TextIn label="What it’s for" value={s.text} onChange={(text) => set({ text })} area rows={2} placeholder="Fix crash when the cart is empty" hint="One per line for several branches." />
      </Inputs>
      {names.length === 1 ? (
        <Answer
          label={`${main.length} characters`}
          tone={problems.length ? 'bad' : undefined}
          value={<span className="font-mono text-[clamp(1.1rem,2.4vw,1.7rem)]" data-branch>{main || '—'}</span>}
          sub={problems.length ? <span data-problems>{problems.join(' ')}</span> : undefined}
        >
          {main && !problems.length && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-surface2 px-3 py-2">
              <code className="min-w-0 flex-1 truncate font-mono text-[13px]" data-command>git switch -c {main}</code>
              <CopyBtn small label="Copy command" text={() => `git switch -c ${main}`} />
            </div>
          )}
        </Answer>
      ) : (
        <section className="card overflow-hidden" data-branches>
          <ul className="m-0 list-none divide-y divide-line p-0">
            {names.map((n, i) => (
              <li key={i} className="flex items-center gap-3 px-3.5 py-2" data-branch>
                <code className="min-w-0 flex-1 truncate font-mono text-[14px]">{n}</code>
                <span className="text-xs tabular-nums text-muted">{n.length}</span>
                <CopyBtn small label="Copy" text={() => n} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </CalcLayout>
  );
}
