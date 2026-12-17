import SinglePdfTool from '../../ui/pdf/SinglePdfTool.tsx';
import { pageText } from '../../lib/pdfjs.ts';
import { Async, Card, CopyButton, csvFile, fmtNum, Note, Stats, Table, useAsync } from './common.tsx';
import { cached } from './common.tsx';
import type { LoadedPdf } from '../../ui/pdf/load.ts';

interface PageCount {
  n: number;
  words: number;
  chars: number;
  charsNoSpace: number;
  lines: number;
  text: string;
}

const STOP = new Set(
  'a an and are as at be but by for from has have he her his i if in into is it its of on or our she so than that the their them then there these they this to was we were what when which who will with you your not no can do does did been being also more most other some such only own same too very just over under about after before between both each few up down out off again further once here why how all any would could should may might must shall um'.split(' '),
);

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;

function wordsOf(text: string): string[] {
  if (segmenter) return [...segmenter.segment(text)].filter((s) => s.isWordLike).map((s) => s.segment);
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
}

function countPages(pdf: LoadedPdf): Promise<PageCount[]> {
  return cached(pdf, 'words', async () => {
    const out: PageCount[] = [];
    for (let i = 1; i <= pdf.pages; i += 1) {
      const text = await pageText(await pdf.doc.getPage(i));
      out.push({
        n: i,
        words: wordsOf(text).length,
        chars: text.replace(/\n/g, '').length,
        charsNoSpace: text.replace(/\s/g, '').length,
        lines: text ? text.split('\n').filter((l) => l.trim()).length : 0,
        text,
      });
    }
    return out;
  });
}

function totals(rows: PageCount[]) {
  const words = rows.reduce((s, r) => s + r.words, 0);
  const freq = new Map<string, number>();
  for (const r of rows) {
    for (const w of wordsOf(r.text)) {
      const k = w.toLowerCase();
      if (k.length < 3 || STOP.has(k) || /^\d+$/.test(k)) continue;
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }
  }
  return {
    words,
    chars: rows.reduce((s, r) => s + r.chars, 0),
    charsNoSpace: rows.reduce((s, r) => s + r.charsNoSpace, 0),
    lines: rows.reduce((s, r) => s + r.lines, 0),
    unique: new Set(rows.flatMap((r) => wordsOf(r.text).map((w) => w.toLowerCase()))).size,
    top: [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15),
  };
}

const minutes = (words: number, wpm: number) => {
  const m = words / wpm;
  if (m < 1) return `${Math.max(1, Math.round(m * 60))} sec`;
  if (m < 60) return `${Math.round(m)} min`;
  return `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
};

export default function WordCounter() {
  return (
    <SinglePdfTool
      dropTitle="Drop a PDF to count its words"
      dropHint="Words, characters and reading time, page by page."
      action="Download CSV"
      pick="keep"
      pickInitial="all"
      pickLabel="Pages to count"
      initial={{}}
      panel={({ pdf, sel }) => (
        <CopyButton
          text={async () => {
            const t = totals((await countPages(pdf)).filter((r) => sel.set.has(r.n - 1)));
            return `Words: ${t.words}\nCharacters: ${t.chars}\nCharacters without spaces: ${t.charsNoSpace}\nLines: ${t.lines}\nReading time: ${minutes(t.words, 238)}`;
          }}
          label="Copy counts"
        />
      )}
      main={({ pdf, sel }) => <View pdf={pdf} pages={sel.set} />}
      run={async ({ pdf, sel }) => {
        const rows = (await countPages(pdf)).filter((r) => sel.set.has(r.n - 1));
        const t = totals(rows);
        return csvFile(`${pdf.name} word count.csv`, [['Page', 'Words', 'Characters', 'Characters without spaces', 'Lines'], ...rows.map((r) => [r.n, r.words, r.chars, r.charsNoSpace, r.lines]), ['Total', t.words, t.chars, t.charsNoSpace, t.lines]]);
      }}
      blocked={({ sel }) => (sel.list.length ? null : 'Pick at least one page.')}
    />
  );
}

function View({ pdf, pages }: { pdf: LoadedPdf; pages: Set<number> }) {
  const state = useAsync(pdf, 'words-view', () => countPages(pdf));
  return (
    <Async state={state} text="Reading the text of every page…">
      {(all) => {
        const rows = all.filter((r) => pages.has(r.n - 1));
        const t = totals(rows);
        const max = Math.max(1, ...rows.map((r) => r.words));
        return (
          <div className="flex flex-col gap-3">
            <Stats
              items={[
                { label: 'Words', value: fmtNum(t.words) },
                { label: 'Characters', value: fmtNum(t.chars), hint: `${fmtNum(t.charsNoSpace)} without spaces` },
                { label: 'Lines', value: fmtNum(t.lines) },
                { label: 'Different words', value: fmtNum(t.unique) },
                { label: 'Reading time', value: minutes(t.words, 238), hint: 'at 238 words a minute' },
                { label: 'Speaking time', value: minutes(t.words, 130), hint: 'at 130 words a minute' },
              ]}
            />
            {all.every((r) => !r.words) && <Note tone="warn">No text found. This PDF may be scanned pictures of pages. Run OCR on it first to make the text readable.</Note>}
            <div className="grid gap-3 xl:grid-cols-[1fr_300px]">
              <Card title={`Pages (${rows.length})`}>
                <Table
                  label="Words per page"
                  head={['Page', 'Words', '', 'Characters', 'Lines']}
                  align={['r', 'r', 'l', 'r', 'r']}
                  rows={rows.map((r) => [
                    r.n,
                    fmtNum(r.words),
                    <span className="block h-1.5 min-w-16 rounded-full bg-surface2"><span className="block h-1.5 rounded-full bg-accent" style={{ width: `${(r.words / max) * 100}%` }} /></span>,
                    fmtNum(r.chars),
                    fmtNum(r.lines),
                  ])}
                />
              </Card>
              <Card title="Most used words">
                {t.top.length ? (
                  <ol className="m-0 flex list-none flex-col p-0">
                    {t.top.map(([w, c]) => (
                      <li key={w} className="flex items-center justify-between border-b border-line px-4 py-1.5 text-sm last:border-b-0">
                        <span className="truncate">{w}</span>
                        <span className="tabular-nums text-muted">{c}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="m-0 px-4 py-3 text-sm text-muted">No words yet.</p>
                )}
              </Card>
            </div>
          </div>
        );
      }}
    </Async>
  );
}
