import TextTool, { Card, CopyBtn, fmt, Stats } from '../../ui/text/kit.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { Check, NumberField } from '../../ui/fields.tsx';
import { counts, duration, wordFrequency } from '../../lib/text/stats.ts';
import { Bar, TopWords } from './common.tsx';

interface S {
  goal: number;
  wpm: number;
  skipCommon: boolean;
}

function report(text: string, wpm: number) {
  const c = counts(text);
  return `Words: ${c.words}\nCharacters: ${c.characters}\nCharacters without spaces: ${c.charactersNoSpaces}\nSentences: ${c.sentences}\nParagraphs: ${c.paragraphs}\nReading time: ${duration(c.words, wpm)}\nSpeaking time: ${duration(c.words, 130)}`;
}

export default function WordCounter() {
  return (
    <TextTool<S>
      initial={{ goal: 0, wpm: 238, skipCommon: true }}
      primary={({ deferred, s }) => <CopyBtn primary label="Copy counts" text={() => report(deferred, s.wpm)} disabled={!deferred} />}
      panel={({ s, set }) => (
        <>
          <NumberField label="Word goal" value={s.goal} min={0} step={50} onChange={(goal) => set({ goal })} hint="0 for no goal" />
          <Segmented label="Reading speed" name="wpm" value={s.wpm} onChange={(wpm) => set({ wpm })} options={[{ value: 200, label: 'Slow' }, { value: 238, label: 'Average' }, { value: 300, label: 'Fast' }]} />
          <Check label="Leave out common words" hint="the, and, of… in the word list" checked={s.skipCommon} onChange={(skipCommon) => set({ skipCommon })} />
        </>
      )}
      view={({ deferred, s }) => {
        const c = counts(deferred);
        const top = wordFrequency(deferred, { skipStopWords: s.skipCommon, minLength: 2 }).slice(0, 12);
        return (
          <>
            <Stats
              items={[
                { label: 'Words', value: fmt(c.words) },
                { label: 'Characters', value: fmt(c.characters), hint: `${fmt(c.charactersNoSpaces)} without spaces` },
                { label: 'Sentences', value: fmt(c.sentences) },
                { label: 'Paragraphs', value: fmt(c.paragraphs) },
                { label: 'Reading time', value: duration(c.words, s.wpm), hint: `at ${s.wpm} words a minute` },
                { label: 'Speaking time', value: duration(c.words, 130), hint: 'at 130 words a minute' },
              ]}
            />
            {s.goal > 0 && (
              <div className="card flex flex-col gap-2 px-3.5 py-3" data-goal>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Goal</span>
                  <span className="tabular-nums text-muted">{fmt(c.words)} of {fmt(s.goal)} · {c.words >= s.goal ? 'reached' : `${fmt(s.goal - c.words)} to go`}</span>
                </div>
                <Bar value={c.words} max={s.goal} />
              </div>
            )}
            <Card title="Most used words" right={<span className="text-xs text-muted">{fmt(c.uniqueWords)} different</span>}>
              <TopWords rows={top} total={c.words} />
            </Card>
          </>
        );
      }}
    />
  );
}
