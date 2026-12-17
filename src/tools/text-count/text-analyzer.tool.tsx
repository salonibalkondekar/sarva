import TextTool, { Card, CopyBtn, fmt, Stats, Table } from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { counts, duration, easeLabel, readability, sentences, wordFrequency, words } from '../../lib/text/stats.ts';
import { TopWords } from './common.tsx';

interface S {
  skipCommon: boolean;
}

function analyse(text: string, skipCommon: boolean) {
  const c = counts(text);
  const r = readability(text);
  const ws = words(text);
  const longest = [...new Set(ws.map((w) => w.text))].sort((a, b) => [...b].length - [...a].length).slice(0, 8);
  const ss = sentences(text);
  const longSent = ss.reduce((m, x) => Math.max(m, x.words), 0);
  return { c, r, longest, longSent, top: wordFrequency(text, { skipStopWords: skipCommon, minLength: 2 }).slice(0, 15), density: c.words ? c.uniqueWords / c.words : 0 };
}

function report(text: string, skip: boolean) {
  const { c, r } = analyse(text, skip);
  const lines = [
    `Words: ${c.words}`,
    `Different words: ${c.uniqueWords}`,
    `Characters: ${c.characters} (${c.charactersNoSpaces} without spaces)`,
    `Sentences: ${c.sentences}`,
    `Paragraphs: ${c.paragraphs}`,
    `Lines: ${c.lines}`,
    `Reading time: ${duration(c.words, 238)}`,
    `Speaking time: ${duration(c.words, 130)}`,
  ];
  if (r) lines.push(`Flesch reading ease: ${r.fleschEase.toFixed(1)} (${easeLabel(r.fleschEase)})`, `Flesch-Kincaid grade: ${r.fleschGrade.toFixed(1)}`, `Gunning fog: ${r.gunningFog.toFixed(1)}`, `SMOG: ${r.smog.toFixed(1)}`, `Coleman-Liau: ${r.colemanLiau.toFixed(1)}`, `Automated readability: ${r.ari.toFixed(1)}`);
  return lines.join('\n');
}

export default function TextAnalyzer() {
  return (
    <TextTool<S>
      initial={{ skipCommon: true }}
      primary={({ deferred, s }) => <CopyBtn primary label="Copy report" text={() => report(deferred, s.skipCommon)} disabled={!deferred} />}
      panel={({ s, set }) => <Check label="Leave out common words" hint="the, and, of… in the word list" checked={s.skipCommon} onChange={(skipCommon) => set({ skipCommon })} />}
      view={({ deferred, s }) => {
        const { c, r, longest, longSent, top, density } = analyse(deferred, s.skipCommon);
        return (
          <>
            <Stats
              items={[
                { label: 'Words', value: fmt(c.words), hint: `${fmt(c.uniqueWords)} different` },
                { label: 'Characters', value: fmt(c.characters), hint: `${fmt(c.charactersNoSpaces)} without spaces` },
                { label: 'Sentences', value: fmt(c.sentences), hint: r ? `${fmt(r.avgSentenceWords, 1)} words on average` : undefined },
                { label: 'Paragraphs', value: fmt(c.paragraphs), hint: `${fmt(c.lines)} lines` },
                { label: 'Reading time', value: duration(c.words, 238), hint: `speaking ${duration(c.words, 130)}` },
                { label: 'Reading ease', value: r ? fmt(r.fleschEase, 0) : '–', hint: r ? easeLabel(r.fleschEase) : 'Flesch score, 0-100' },
              ]}
            />
            <Card title="Readability" right={<span className="text-xs text-muted">school grade, English text</span>}>
              <Table
                label="Readability scores"
                head={['Score', 'Value', 'Means']}
                align={['l', 'r', 'l']}
                rows={
                  r
                    ? [
                        ['Flesch reading ease', fmt(r.fleschEase, 1), easeLabel(r.fleschEase)],
                        ['Flesch-Kincaid grade', fmt(r.fleschGrade, 1), gradeText(r.fleschGrade)],
                        ['Gunning fog', fmt(r.gunningFog, 1), gradeText(r.gunningFog)],
                        ['SMOG', fmt(r.smog, 1), gradeText(r.smog)],
                        ['Coleman-Liau', fmt(r.colemanLiau, 1), gradeText(r.colemanLiau)],
                        ['Automated readability', fmt(r.ari, 1), gradeText(r.ari)],
                      ]
                    : [['No text yet', '', '']]
                }
              />
            </Card>
            <Card title="Words">
              <Table
                label="Word details"
                head={['', '']}
                align={['l', 'r']}
                rows={[
                  ['Average word length', r ? `${fmt(r.avgWordLetters, 1)} letters` : '–'],
                  ['Average syllables per word', r ? fmt(r.avgSyllables, 2) : '–'],
                  ['Long words (3+ syllables)', r ? `${fmt(r.complexWords)} (${fmt((r.complexWords / Math.max(1, c.words)) * 100, 1)}%)` : '–'],
                  ['Longest sentence', `${fmt(longSent)} words`],
                  ['Vocabulary variety', `${fmt(density * 100, 1)}%`],
                  ['Longest words', longest.join(', ') || '–'],
                ]}
              />
            </Card>
            <Card title="Most used words">
              <TopWords rows={top} total={c.words} />
            </Card>
          </>
        );
      }}
    />
  );
}

function gradeText(g: number): string {
  if (g < 6) return 'Easy for most readers';
  if (g < 9) return `Grade ${Math.round(g)}, ages ${Math.round(g) + 5}-${Math.round(g) + 6}`;
  if (g < 13) return `Grade ${Math.round(g)}, secondary school`;
  if (g < 17) return 'University level';
  return 'Specialist';
}
