import TextTool, { Card, CopyBtn, fmt, Pane, Stats } from '../../ui/text/kit.tsx';
import { Check, Slider } from '../../ui/fields.tsx';
import { STOP_WORDS, words } from '../../lib/text/stats.ts';
import { Highlight, TopWords, type Range } from './common.tsx';

interface S {
  skipCommon: boolean;
  caseSensitive: boolean;
  min: number;
}

function find(text: string, s: S) {
  const ws = words(text);
  const key = (w: string) => (s.caseSensitive ? w : w.toLowerCase());
  // Doubled words: the same word twice in a row ("the the"), with only spaces between.
  const doubled: Range[] = [];
  for (let i = 1; i < ws.length; i += 1) {
    const a = ws[i - 1];
    const b = ws[i];
    if (key(a.text) === key(b.text) && /^\s+$/.test(text.slice(a.index + a.text.length, b.index)) && !/^\p{N}+$/u.test(b.text)) doubled.push({ start: a.index, end: b.index + b.text.length, tone: 3, title: 'Doubled word' });
  }
  const freq = new Map<string, number>();
  for (const w of ws) {
    const k = key(w.text);
    if (s.skipCommon && STOP_WORDS.has(k.toLowerCase())) continue;
    if ([...k].length < 2 || /^\p{N}+$/u.test(k)) continue;
    freq.set(k, (freq.get(k) ?? 0) + 1);
  }
  const repeated = [...freq.entries()].filter(([, n]) => n >= s.min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const rep = new Set(repeated.slice(0, 6).map(([w]) => w));
  const order = [...rep];
  const marks: Range[] = [...doubled];
  for (const w of ws) {
    const k = key(w.text);
    if (rep.has(k) && !doubled.some((d) => w.index >= d.start && w.index < d.end)) marks.push({ start: w.index, end: w.index + w.text.length, tone: order.indexOf(k) % 3 === 0 ? 0 : order.indexOf(k) % 3 === 1 ? 1 : 2, title: `${k}: ${freq.get(k)} times` });
  }
  return { ws, doubled, repeated, marks };
}

export default function DuplicateWordFinder() {
  return (
    <TextTool<S>
      initial={{ skipCommon: true, caseSensitive: false, min: 2 }}
      layout="side"
      primary={({ deferred, s }) => <CopyBtn primary label="Copy list" disabled={!deferred} text={() => find(deferred, s).repeated.map(([w, n]) => `${w}\t${n}`).join('\n')} />}
      panel={({ s, set }) => (
        <>
          <Slider label="Shown when used at least" value={s.min} min={2} max={10} onChange={(min) => set({ min })} format={(v) => `${v} times`} />
          <Check label="Leave out common words" hint="the, and, of…" checked={s.skipCommon} onChange={(skipCommon) => set({ skipCommon })} />
          <Check label="Match case" hint="Word and word count apart" checked={s.caseSensitive} onChange={(caseSensitive) => set({ caseSensitive })} />
        </>
      )}
      view={({ deferred, s }) => {
        const r = find(deferred, s);
        return (
          <>
            <Stats
              items={[
                { label: 'Repeated words', value: fmt(r.repeated.length), hint: `used ${s.min}+ times` },
                { label: 'Doubled words', value: fmt(r.doubled.length), hint: 'like "the the"' },
                { label: 'Words', value: fmt(r.ws.length) },
              ]}
            />
            <Pane title="Marked" info="the top six repeated words, doubled words in pink">
              <Highlight text={deferred} ranges={r.marks} />
            </Pane>
            <Card title={`Repeated words (${r.repeated.length})`}>
              <TopWords rows={r.repeated.slice(0, 50)} total={r.ws.length} empty="No word is repeated that often." />
            </Card>
          </>
        );
      }}
    />
  );
}
