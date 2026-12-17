import { useMemo } from 'react';
import TextTool, { Pane } from '../../ui/text/kit.tsx';
import { Check, Icon, icons } from '../../ui/fields.tsx';
import { Highlight, type Range } from '../text-count/common.tsx';

interface Rule {
  find: string;
  replace: string;
}

interface S {
  rules: Rule[];
  regex: boolean;
  caseSensitive: boolean;
  wholeWord: boolean;
}

function patternOf(r: Rule, s: S): RegExp | null {
  if (!r.find) return null;
  let src = s.regex ? r.find : r.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (s.wholeWord) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  return new RegExp(src, `g${s.caseSensitive ? '' : 'i'}mu`);
}

/** Replacement text: \n and \t work in both modes; $1 and $<name> work with patterns. */
function replacement(r: Rule, s: S): string {
  const unescaped = r.replace.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
  return s.regex ? unescaped : unescaped.replace(/\$/g, '$$$$');
}

function run(text: string, s: S): { text: string; count: number; error?: string } {
  let out = text;
  let count = 0;
  for (const [i, r] of s.rules.entries()) {
    let re: RegExp | null;
    try {
      re = patternOf(r, s);
    } catch (e) {
      return { text: '', count: 0, error: `Rule ${i + 1}: ${(e as Error).message.replace(/^Invalid regular expression: /, '')}` };
    }
    if (!re) continue;
    count += [...out.matchAll(re)].filter((m) => m[0] !== '' || s.regex).length;
    out = out.replace(re, replacement(r, s));
  }
  return { text: out, count };
}

function matches(text: string, s: S): Range[] {
  const out: Range[] = [];
  s.rules.forEach((r, i) => {
    try {
      const re = patternOf(r, s);
      if (!re) return;
      for (const m of text.matchAll(re)) {
        if (!m[0]) continue;
        const start = m.index ?? 0;
        if (out.length > 5000) return;
        if (!out.some((o) => start < o.end && start + m[0].length > o.start)) out.push({ start, end: start + m[0].length, tone: i });
      }
    } catch {
      /* shown as an error in the result */
    }
  });
  return out;
}

function Matches({ text, s }: { text: string; s: S }) {
  const ranges = useMemo(() => matches(text, s), [text, s]);
  return (
    <Pane title="Matches" info={`${ranges.length.toLocaleString()} found`}>
      <Highlight text={text} ranges={ranges} label="Text with matches marked" />
    </Pane>
  );
}

export default function FindAndReplace() {
  return (
    <TextTool<S>
      initial={{ rules: [{ find: '', replace: '' }], regex: false, caseSensitive: false, wholeWord: false }}
      wide
      output={(t, s) => {
        const r = run(t, s);
        if (r.error) return { text: '', error: r.error };
        return { text: r.text, info: s.rules.some((x) => x.find) ? `${r.count.toLocaleString()} replaced` : undefined };
      }}
      view={({ deferred, s }) => (s.rules.some((r) => r.find) && deferred ? <div><Matches text={deferred} s={s} /></div> : null)}
      saveName="replaced.txt"
      panelTitle="Find and replace"
      panel={({ s, set }) => (
        <>
          {s.rules.map((r, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-xl border border-line p-2.5" data-rule={i}>
              <div className="flex items-center justify-between text-[12px] font-semibold text-muted">
                <span>{s.rules.length > 1 ? `Rule ${i + 1}` : 'Rule'}</span>
                {s.rules.length > 1 && (
                  <button type="button" className="icon-quiet h-6 w-6" aria-label={`Remove rule ${i + 1}`} onClick={() => set({ rules: s.rules.filter((_, j) => j !== i) })}>
                    <Icon d={icons.x} size={14} />
                  </button>
                )}
              </div>
              <input className="field font-mono text-[13px]" aria-label={`Find ${i + 1}`} placeholder={s.regex ? 'Pattern, e.g. (\\d+)-(\\d+)' : 'Find'} value={r.find} onChange={(e) => set({ rules: s.rules.map((x, j) => (j === i ? { ...x, find: e.target.value } : x)) })} />
              <input className="field font-mono text-[13px]" aria-label={`Replace ${i + 1}`} placeholder={s.regex ? 'Replace, e.g. $2-$1' : 'Replace with (empty deletes)'} value={r.replace} onChange={(e) => set({ rules: s.rules.map((x, j) => (j === i ? { ...x, replace: e.target.value } : x)) })} />
            </div>
          ))}
          <button type="button" className="btn btn-ghost" onClick={() => set({ rules: [...s.rules, { find: '', replace: '' }] })}>
            <Icon d={icons.plus} />
            Add a rule
          </button>
          <Check label="Match case" checked={s.caseSensitive} onChange={(caseSensitive) => set({ caseSensitive })} />
          <Check label="Whole words only" checked={s.wholeWord} onChange={(wholeWord) => set({ wholeWord })} />
          <Check label="Use patterns (regular expressions)" hint="$1 puts back a group; \n is a new line" checked={s.regex} onChange={(regex) => set({ regex })} />
        </>
      )}
    />
  );
}
