import TextTool, { Card, CopyBtn, fmt } from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { Highlight } from '../text-count/common.tsx';
import { explain, groupNames } from '../../lib/dev/regex.ts';
import { RegexInput, sharedPattern, useRegex } from './common.tsx';

interface S {
  pattern: string;
  flags: string;
  replaceOn: boolean;
  replace: string;
  explain: boolean;
}

function View({ text, s, set }: { text: string; s: S; set: (p: Partial<S>) => void }) {
  const m = useRegex(s.pattern ? { pattern: s.pattern, flags: s.flags, text, op: 'match', limit: 5000 } : null);
  const r = useRegex(s.pattern && s.replaceOn ? { pattern: s.pattern, flags: s.flags, text, op: 'replace', replace: s.replace } : null);
  const matches = m.res?.matches ?? [];
  const total = m.res?.total ?? 0;
  const groups = Math.max(0, ...matches.map((x) => x.groups.length));
  const names = groupNames(s.pattern);
  return (
    <>
      <RegexInput pattern={s.pattern} flags={s.flags} onChange={set} error={m.error} />
      {s.replaceOn && (
        <label className="card flex flex-col gap-1.5 p-3 text-[13px] font-medium text-ink2">
          Replace with
          <input className="field font-mono" aria-label="Replace with" spellCheck={false} value={s.replace} placeholder="$1, $<name> or $& for the whole match" onChange={(e) => set({ replace: e.target.value })} />
        </label>
      )}
      <Card title={m.error ? 'Matches' : `${fmt(total)} match${total === 1 ? '' : 'es'}${!s.flags.includes('g') && total ? ' (add g for all)' : ''}`} right={m.busy ? <span className="text-xs text-muted">working…</span> : null}>
        <div data-marked>
          <Highlight text={text} ranges={matches.filter((x) => x.end > x.index).map((x, i) => ({ start: x.index, end: x.end, tone: i % 2, title: `Match ${i + 1}` }))} label="Text with matches marked" />
        </div>
      </Card>
      {matches.length > 0 && (
        <Card title="Matches">
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full border-collapse text-left text-[13px]" aria-label="Matches">
              <thead className="sticky top-0 bg-surface text-xs text-muted">
                <tr>
                  <th className="border-b border-line px-3 py-2 font-medium">#</th>
                  <th className="border-b border-line px-3 py-2 font-medium">Match</th>
                  <th className="border-b border-line px-3 py-2 font-medium">At</th>
                  {[...Array(groups).keys()].map((g) => (
                    <th key={g} className="border-b border-line px-3 py-2 font-medium">
                      {names[g] ?? `Group ${g + 1}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matches.slice(0, 500).map((x, i) => (
                  <tr key={i} className="border-b border-line last:border-b-0" data-match>
                    <td className="px-3 py-1.5 text-xs text-muted">{i + 1}</td>
                    <td className="px-3 py-1.5 font-mono whitespace-pre-wrap break-all">{x.text || <span className="text-muted">(empty)</span>}</td>
                    <td className="px-3 py-1.5 text-xs tabular-nums text-muted">{x.index}</td>
                    {[...Array(groups).keys()].map((g) => (
                      <td key={g} className="px-3 py-1.5 font-mono break-all" data-group={g + 1}>
                        {x.groups[g] ?? <span className="text-muted">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {s.replaceOn && r.res?.result !== undefined && (
        <Card title="After replacing" right={<CopyBtn small text={() => r.res?.result ?? ''} />}>
          <pre className="m-0 max-h-[300px] overflow-auto p-3.5 font-mono text-[13px] whitespace-pre-wrap break-words" data-replaced>
            {r.res.result}
          </pre>
        </Card>
      )}
      {s.explain && s.pattern && !m.error && (
        <Card title="What the pattern means">
          <ol className="m-0 list-none p-0" aria-label="Pattern explained">
            {explain(s.pattern).map((p, i) => (
              <li key={i} className="flex gap-3 border-b border-line px-4 py-1.5 text-[13px] last:border-b-0" style={{ paddingLeft: 16 + p.depth * 18 }}>
                <code className="min-w-[80px] font-mono font-semibold text-accent-strong">{p.token}</code>
                <span className="text-ink2">{p.meaning}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </>
  );
}

export default function RegexTester() {
  return (
    <TextTool<S>
      inputLabel="Test text"
      placeholder="Paste the text to search in…"
      initial={{ ...sharedPattern({ pattern: '\\b(\\w+)@(\\w+)\\.com\\b', flags: 'gi' }), replaceOn: false, replace: '', explain: true }}
      primary={({ s }) => <CopyBtn primary label="Copy regex" disabled={!s.pattern} text={() => `/${s.pattern.replace(/(^|[^\\])\//g, '$1\\/')}/${s.flags}`} />}
      panel={({ s, set }) => (
        <>
          <Check label="Replace too" checked={s.replaceOn} onChange={(replaceOn) => set({ replaceOn })} />
          <Check label="Explain the pattern" checked={s.explain} onChange={(explain) => set({ explain })} />
        </>
      )}
      view={({ deferred, s, set }) => <View text={deferred} s={s} set={set} />}
    />
  );
}
