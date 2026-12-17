import TextTool, { Card, CopyBtn, fmt, Stats, Table } from '../../ui/text/kit.tsx';
import { NumberField } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { counts, duration } from '../../lib/text/stats.ts';

interface S {
  wpm: number;
  speak: number;
  images: number;
}

export default function ReadingTime() {
  return (
    <TextTool<S>
      initial={{ wpm: 238, speak: 130, images: 0 }}
      primary={({ deferred, s }) => {
        const w = counts(deferred).words;
        return <CopyBtn primary label="Copy time" disabled={!deferred} text={() => `${duration(w, s.wpm)} read · ${w} words`} />;
      }}
      panel={({ s, set }) => (
        <>
          <Segmented label="Reading speed" name="wpm" value={s.wpm} onChange={(wpm) => set({ wpm })} columns={4} options={[{ value: 180, label: 'Slow' }, { value: 238, label: 'Average' }, { value: 300, label: 'Fast' }, { value: 450, label: 'Skim' }]} />
          <NumberField label="Words a minute" value={s.wpm} min={50} max={1500} step={10} onChange={(wpm) => set({ wpm })} />
          <Segmented label="Speaking speed" name="speak" value={s.speak} onChange={(speak) => set({ speak })} options={[{ value: 110, label: 'Slow' }, { value: 130, label: 'Normal' }, { value: 160, label: 'Fast' }]} />
          <NumberField label="Pictures in the article" value={s.images} min={0} max={200} onChange={(images) => set({ images })} hint="Adds 12 s for the first, less for each after" />
        </>
      )}
      view={({ deferred, s }) => {
        const c = counts(deferred);
        // Medium-style: 12 s for the first picture, one second less for each next one, down to 3 s.
        let imgSec = 0;
        for (let i = 0; i < s.images; i += 1) imgSec += Math.max(3, 12 - i);
        const readMin = c.words / s.wpm + imgSec / 60;
        return (
          <>
            <Stats
              items={[
                { label: 'Reading time', value: duration(readMin * s.wpm, s.wpm), hint: `at ${s.wpm} words a minute` },
                { label: 'Speaking time', value: duration(c.words, s.speak), hint: `at ${s.speak} words a minute` },
                { label: 'Words', value: fmt(c.words) },
                { label: 'Badge', value: `${Math.max(c.words ? 1 : 0, Math.round(readMin))} min read` },
              ]}
            />
            <Card title="At other speeds">
              <Table
                label="Reading time at other speeds"
                head={['Reader', 'Words a minute', 'Time']}
                align={['l', 'r', 'r']}
                rows={[
                  ['Read aloud, slowly', 110, duration(c.words, 110)],
                  ['Presentation', 130, duration(c.words, 130)],
                  ['Careful reader', 180, duration(c.words, 180)],
                  ['Average adult', 238, duration(c.words, 238)],
                  ['Fast reader', 300, duration(c.words, 300)],
                  ['Skimming', 450, duration(c.words, 450)],
                ]}
              />
            </Card>
          </>
        );
      }}
    />
  );
}
