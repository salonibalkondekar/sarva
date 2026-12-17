import TextTool, { Card, CopyBtn, fmt, Stats, Table } from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { charCount, lines as splitLines } from '../../lib/text/stats.ts';

interface S {
  trimCompare: boolean;
}

function analyse(text: string, trim: boolean) {
  const ls = splitLines(text);
  const blank = ls.filter((l) => !l.trim()).length;
  const lens = ls.map((l) => charCount(l));
  const longestAt = lens.indexOf(Math.max(0, ...lens));
  const seen = new Map<string, number[]>();
  ls.forEach((l, i) => {
    const k = trim ? l.trim() : l;
    if (!k.trim()) return;
    seen.set(k, [...(seen.get(k) ?? []), i + 1]);
  });
  const dupes = [...seen.entries()].filter(([, at]) => at.length > 1).sort((a, b) => b[1].length - a[1].length);
  return { ls, blank, lens, longestAt, unique: seen.size, dupes, avg: lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0 };
}

export default function LineCounter() {
  return (
    <TextTool<S>
      initial={{ trimCompare: true }}
      mono
      primary={({ deferred, s }) => {
        const a = analyse(deferred, s.trimCompare);
        return <CopyBtn primary label="Copy counts" disabled={!deferred} text={() => `Lines: ${a.ls.length}\nWith text: ${a.ls.length - a.blank}\nEmpty: ${a.blank}\nDifferent lines: ${a.unique}\nRepeated lines: ${a.dupes.length}\nLongest line: ${Math.max(0, ...a.lens)} characters (line ${a.longestAt + 1})`} />;
      }}
      panel={({ s, set }) => <Check label="Ignore spaces at line ends" hint="when looking for repeated lines" checked={s.trimCompare} onChange={(trimCompare) => set({ trimCompare })} />}
      view={({ deferred, s }) => {
        const a = analyse(deferred, s.trimCompare);
        return (
          <>
            <Stats
              items={[
                { label: 'Lines', value: fmt(a.ls.length) },
                { label: 'With text', value: fmt(a.ls.length - a.blank) },
                { label: 'Empty', value: fmt(a.blank) },
                { label: 'Different', value: fmt(a.unique), hint: 'lines with text' },
                { label: 'Longest line', value: fmt(Math.max(0, ...a.lens)), hint: a.ls.length ? `characters, line ${a.longestAt + 1}` : 'characters' },
                { label: 'Average length', value: fmt(a.avg, 1), hint: 'characters' },
              ]}
            />
            <Card title={`Repeated lines (${a.dupes.length})`}>
              <Table label="Repeated lines" head={['Line', 'Times', 'Where']} align={['l', 'r', 'l']} rows={a.dupes.length ? a.dupes.slice(0, 100).map(([t, at]) => [<span className="font-mono text-[13px] break-all">{t}</span>, at.length, <span className="text-xs text-muted">{at.slice(0, 12).join(', ')}{at.length > 12 ? '…' : ''}</span>]) : [['No repeated lines', '', '']]} />
            </Card>
          </>
        );
      }}
    />
  );
}
