import TextTool, { Card, CopyBtn, fmt, Pane, Stats, Table } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import { STOP_WORDS, words } from '../../lib/text/stats.ts';
import { Highlight, type Range } from './common.tsx';

interface S {
  min: number;
  max: number;
  times: number;
  skipCommonOnly: boolean;
}

interface Phrase {
  text: string;
  n: number;
  len: number;
  at: { start: number; end: number }[];
}

function find(text: string, s: S): Phrase[] {
  const ws = words(text);
  const lower = ws.map((w) => w.text.toLowerCase());
  const map = new Map<string, Phrase>();
  for (let len = s.max; len >= s.min; len -= 1) {
    for (let i = 0; i + len <= ws.length; i += 1) {
      // A phrase must not run across a sentence end or a line break.
      const span = text.slice(ws[i].index, ws[i + len - 1].index + ws[i + len - 1].text.length);
      if (/[.!?;:。！？]\s|\n/.test(span)) continue;
      const parts = lower.slice(i, i + len);
      if (s.skipCommonOnly && parts.every((p) => STOP_WORDS.has(p) || /^\p{N}+$/u.test(p))) continue;
      const k = parts.join(' ');
      const p = map.get(k) ?? { text: k, n: 0, len, at: [] };
      const start = ws[i].index;
      if (p.at.length && p.at[p.at.length - 1].end > start) continue;
      p.n += 1;
      p.at.push({ start, end: start + span.length });
      map.set(k, p);
    }
  }
  let list = [...map.values()].filter((p) => p.n >= s.times);
  // Drop a shorter phrase when it only ever appears inside one longer repeated phrase.
  list = list.filter((p) => !list.some((q) => q.len > p.len && q.n >= p.n && ` ${q.text} `.includes(` ${p.text} `)));
  return list.sort((a, b) => b.n * b.len - a.n * a.len || b.n - a.n);
}

export default function RepeatedPhraseFinder() {
  return (
    <TextTool<S>
      initial={{ min: 2, max: 6, times: 2, skipCommonOnly: true }}
      primary={({ deferred, s }) => <CopyBtn primary label="Copy list" disabled={!deferred} text={() => find(deferred, s).map((p) => `${p.text}\t${p.n}`).join('\n')} />}
      panel={({ s, set }) => (
        <>
          <Segmented label="Shortest phrase" name="min" value={s.min} onChange={(min) => set({ min, max: Math.max(min, s.max) })} options={[2, 3, 4, 5].map((v) => ({ value: v, label: `${v} words` }))} columns={4} />
          <Segmented label="Longest phrase" name="max" value={s.max} onChange={(max) => set({ max, min: Math.min(max, s.min) })} options={[3, 4, 6, 8].map((v) => ({ value: v, label: `${v}` }))} columns={4} />
          <Segmented label="Used at least" name="times" value={s.times} onChange={(times) => set({ times })} options={[2, 3, 4, 5].map((v) => ({ value: v, label: `${v}×` }))} columns={4} />
          <Check label="Skip phrases of only common words" hint={'like "of the" or "in a"'} checked={s.skipCommonOnly} onChange={(skipCommonOnly) => set({ skipCommonOnly })} />
        </>
      )}
      view={({ deferred, s }) => {
        const list = find(deferred, s);
        const marks: Range[] = [];
        list.slice(0, 6).forEach((p, i) => p.at.forEach((a) => {
          if (!marks.some((m) => a.start < m.end && a.end > m.start)) marks.push({ ...a, tone: i, title: `${p.text}: ${p.n} times` });
        }));
        return (
          <>
            <Stats items={[{ label: 'Repeated phrases', value: fmt(list.length) }, { label: 'Most repeated', value: list.length ? `${Math.max(...list.map((p) => p.n))}×` : '–' }]} />
            <Pane title="Marked" info="the top six phrases, one colour each">
              <Highlight text={deferred} ranges={marks} />
            </Pane>
            <Card title={`Phrases (${list.length})`}>
              <Table label="Repeated phrases" head={['Phrase', 'Words', 'Times']} align={['l', 'r', 'r']} rows={list.length ? list.slice(0, 100).map((p) => [p.text, p.len, p.n]) : [['No repeated phrases', '', '']]} />
            </Card>
          </>
        );
      }}
    />
  );
}
