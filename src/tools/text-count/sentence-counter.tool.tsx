import TextTool, { Card, CopyBtn, fmt, Stats } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { sentences } from '../../lib/text/stats.ts';
import { ItemList } from './common.tsx';

interface S {
  long: number;
  order: 'text' | 'long';
}

export default function SentenceCounter() {
  return (
    <TextTool<S>
      initial={{ long: 25, order: 'text' }}
      primary={({ deferred }) => <CopyBtn primary label="Copy sentences" disabled={!deferred} text={() => sentences(deferred).map((x) => x.text.replace(/\s+/g, ' ')).join('\n')} />}
      panel={({ s, set }) => (
        <>
          <Segmented label="Mark sentences longer than" name="long" value={s.long} onChange={(long) => set({ long })} options={[{ value: 20, label: '20' }, { value: 25, label: '25' }, { value: 30, label: '30' }, { value: 40, label: '40' }]} />
          <Segmented label="List order" name="order" value={s.order} onChange={(order) => set({ order })} options={[{ value: 'text', label: 'As written' }, { value: 'long', label: 'Longest first' }]} />
        </>
      )}
      view={({ deferred, s }) => {
        const ss = sentences(deferred);
        const lens = ss.map((x) => x.words);
        const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
        const long = ss.filter((x) => x.words > s.long).length;
        const list = ss.map((x, i) => ({ ...x, n: i + 1 }));
        if (s.order === 'long') list.sort((a, b) => b.words - a.words);
        return (
          <>
            <Stats
              items={[
                { label: 'Sentences', value: fmt(ss.length) },
                { label: 'Average length', value: `${fmt(avg, 1)}`, hint: 'words per sentence' },
                { label: 'Longest', value: fmt(Math.max(0, ...lens)), hint: 'words' },
                { label: 'Shortest', value: fmt(lens.length ? Math.min(...lens) : 0), hint: 'words' },
                { label: 'Long sentences', value: fmt(long), hint: `over ${s.long} words` },
              ]}
            />
            <Card title={`Sentences (${ss.length})`}>
              <ItemList label="Sentences" empty="No sentences yet." items={list.map((x) => ({ key: x.index, lead: x.n, text: x.text.replace(/\s+/g, ' '), n: `${x.words} words`, flag: x.words > s.long }))} />
            </Card>
          </>
        );
      }}
    />
  );
}
