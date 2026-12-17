import TextTool, { Card, CopyBtn, fmt, Stats } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { paragraphs } from '../../lib/text/stats.ts';
import { ItemList } from './common.tsx';

interface S {
  split: 'blank' | 'line';
}

export default function ParagraphCounter() {
  return (
    <TextTool<S>
      initial={{ split: 'blank' }}
      primary={({ deferred, s }) => {
        const ps = paragraphs(deferred, s.split === 'line');
        return <CopyBtn primary label="Copy counts" disabled={!deferred} text={() => `Paragraphs: ${ps.length}\n${ps.map((p, i) => `${i + 1}. ${p.words} words, ${p.sentences} sentences`).join('\n')}`} />;
      }}
      panel={({ s, set }) => <Segmented label="A new paragraph starts at" name="split" value={s.split} onChange={(split) => set({ split })} options={[{ value: 'blank', label: 'Empty line' }, { value: 'line', label: 'Every new line' }]} />}
      view={({ deferred, s }) => {
        const ps = paragraphs(deferred, s.split === 'line');
        const ws = ps.map((p) => p.words);
        const avg = ws.length ? ws.reduce((a, b) => a + b, 0) / ws.length : 0;
        return (
          <>
            <Stats
              items={[
                { label: 'Paragraphs', value: fmt(ps.length) },
                { label: 'Average length', value: fmt(avg, 1), hint: 'words per paragraph' },
                { label: 'Longest', value: fmt(Math.max(0, ...ws)), hint: 'words' },
                { label: 'Shortest', value: fmt(ws.length ? Math.min(...ws) : 0), hint: 'words' },
              ]}
            />
            <Card title={`Paragraphs (${ps.length})`}>
              <ItemList label="Paragraphs" empty="No paragraphs yet." items={ps.map((p, i) => ({ key: p.index, lead: i + 1, text: <span className="line-clamp-3">{p.text}</span>, n: `${p.words} words · ${p.sentences} sent.` }))} />
            </Card>
          </>
        );
      }}
    />
  );
}
