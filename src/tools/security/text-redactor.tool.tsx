import { useMemo } from 'react';
import TextTool, { Pane } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, TextArea } from '../../ui/fields.tsx';
import { Chips } from './gen.tsx';
import { findAll, KINDS, redact, TAG, type Hit, type Kind, type Style } from '../../lib/security/redact.ts';

interface S {
  kinds: Kind[];
  style: Style;
  numbered: boolean;
  words: string;
  caseSensitive: boolean;
  keep: string[];
}

const ALL = KINDS.map((k) => k.key);
const wordsOf = (s: S) => s.words.split(/[\n,]/).map((w) => w.trim()).filter(Boolean);
const hitsOf = (text: string, s: S) => findAll(text, new Set(s.kinds), wordsOf(s), s.caseSensitive);
const LABEL: Record<Kind, string> = { ...Object.fromEntries(KINDS.map((k) => [k.key, k.label])), custom: 'Your words' } as Record<Kind, string>;

function Found({ text, s, set }: { text: string; s: S; set: (p: Partial<S>) => void }) {
  const hits = useMemo(() => hitsOf(text, s), [text, s.kinds, s.words, s.caseSensitive]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => {
    const g = new Map<Kind, Map<string, number>>();
    for (const h of hits) {
      const m = g.get(h.kind) ?? new Map<string, number>();
      m.set(h.text, (m.get(h.text) ?? 0) + 1);
      g.set(h.kind, m);
    }
    return [...g.entries()];
  }, [hits]);
  const keep = new Set(s.keep);
  const hidden = hits.filter((h: Hit) => !keep.has(h.text)).length;
  const toggle = (t: string) => set({ keep: keep.has(t) ? s.keep.filter((k) => k !== t) : [...s.keep, t] });
  return (
    <Pane title="Found" info={hits.length ? `${hidden.toLocaleString()} of ${hits.length.toLocaleString()} hidden · click one to leave it showing` : 'Nothing found'}>
      {groups.length > 0 && (
        <div className="flex max-h-[260px] flex-col gap-3 overflow-auto p-3" data-found>
          {groups.map(([kind, m]) => (
            <div key={kind} className="flex flex-col gap-1.5" data-group={kind}>
              <span className="text-[12px] font-semibold text-muted">{LABEL[kind]} · {m.size}</span>
              <div className="flex flex-wrap gap-1.5">
                {[...m.entries()].map(([t, n]) => {
                  const kept = keep.has(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      data-hit={t}
                      aria-pressed={!kept}
                      title={kept ? 'Showing. Click to hide it again' : 'Hidden. Click to leave it showing'}
                      className={`max-w-full truncate rounded-lg border px-2 py-1 font-mono text-[12.5px] ${kept ? 'border-line bg-surface text-muted line-through' : 'border-accent-strong bg-accent-soft text-ink'}`}
                      onClick={() => toggle(t)}
                    >
                      {t.length > 60 ? `${t.slice(0, 57)}…` : t}
                      {n > 1 && <span className="ml-1 text-muted">×{n}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </Pane>
  );
}

export default function TextRedactor() {
  return (
    <TextTool<S>
      initial={{ kinds: ALL, style: 'label', numbered: true, words: '', caseSensitive: false, keep: [] }}
      storageKey="sarva:redact"
      wide
      placeholder="Paste text with emails, phone numbers, card numbers, keys…"
      resultLabel="Redacted"
      saveName="redacted.txt"
      output={(t, s) => {
        const hits = hitsOf(t, s);
        const keep = new Set(s.keep);
        const n = hits.filter((h) => !keep.has(h.text)).length;
        return { text: redact(t, hits, s.style, s.numbered, keep), info: t ? `${n.toLocaleString()} hidden` : undefined };
      }}
      view={({ deferred, s, set }) => (deferred ? <Found text={deferred} s={s} set={set} /> : null)}
      panelTitle="What to hide"
      panel={({ s, set }) => {
        const on = (k: Kind) => s.kinds.includes(k);
        const toggle = (k: Kind) => set({ kinds: on(k) ? s.kinds.filter((x) => x !== k) : [...s.kinds, k] });
        return (
          <>
            <Chips label="Contact" items={KINDS.slice(0, 2).map((k) => ({ key: k.key, label: k.label }))} on={on} toggle={toggle} />
            <Chips label="Money" items={KINDS.slice(2, 4).map((k) => ({ key: k.key, label: k.label }))} on={on} toggle={toggle} />
            <Chips label="Online" items={KINDS.slice(4, 6).map((k) => ({ key: k.key, label: k.key === 'ip' ? 'IPs' : k.label }))} on={on} toggle={toggle} />
            <Chips label="Private" items={KINDS.slice(6, 8).map((k) => ({ key: k.key, label: k.key === 'id' ? 'IDs' : 'Secrets' }))} on={on} toggle={toggle} />
            <TextArea label="Also hide these words" rows={3} placeholder={'Names, places, one per line'} value={s.words} onChange={(words) => set({ words })} />
            <Check label="Match case" checked={s.caseSensitive} onChange={(caseSensitive) => set({ caseSensitive })} />
            <Segmented label="Replace with" name="style" value={s.style} onChange={(style) => set({ style: style as Style })} options={[{ value: 'label', label: 'Labels' }, { value: 'block', label: 'Blocks' }, { value: 'partial', label: 'Partly' }]} />
            {s.style === 'label' && <Check label={`Same thing, same number`} hint={`[${TAG.email} 1] each time the same email appears`} checked={s.numbered} onChange={(numbered) => set({ numbered })} />}
            {s.keep.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => set({ keep: [] })}>
                Hide all again ({s.keep.length} showing)
              </button>
            )}
          </>
        );
      }}
    />
  );
}
