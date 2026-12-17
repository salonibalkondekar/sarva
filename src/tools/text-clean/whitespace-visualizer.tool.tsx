import type { ReactNode } from 'react';
import TextTool, { Card, CopyBtn, Pane, Table } from '../../ui/text/kit.tsx';
import { Check } from '../../ui/fields.tsx';
import { INVISIBLE } from '../../lib/text/transform.ts';

interface S {
  spaces: boolean;
  trailing: boolean;
}

function render(text: string, s: S): ReactNode[] {
  const out: ReactNode[] = [];
  const lines = text.split(/(\r\n|\r|\n)/);
  let k = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const part = lines[i];
    if (/^(\r\n|\r|\n)$/.test(part)) {
      out.push(<span key={k++} className="text-accent-strong opacity-70">{part === '\r\n' ? '↵¶' : part === '\r' ? '↵' : '¶'}</span>, '\n');
      continue;
    }
    const trailAt = s.trailing ? part.search(/[ \t ]+$/) : -1;
    [...part].forEach((ch, j) => {
      const trail = trailAt >= 0 && j >= trailAt;
      const cls = trail ? 'bg-danger-soft text-danger' : '';
      if (ch === ' ') out.push(s.spaces || trail ? <span key={k++} className={`text-muted ${cls}`}>·</span> : ' ');
      else if (ch === '\t') out.push(<span key={k++} className={`inline-block w-[2ch] text-accent-strong ${cls}`}>→</span>);
      else {
        const inv = INVISIBLE.find((x) => new RegExp(x.re.source).test(ch));
        if (inv) out.push(<span key={k++} title={`${inv.name} U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`} className="rounded bg-[#fde68a] px-0.5 text-[#92400e]">{inv.show}</span>);
        else out.push(ch);
      }
    });
  }
  return out;
}

function tally(text: string) {
  const rows: [string, number][] = [
    ['Spaces', (text.match(/ /g) ?? []).length],
    ['Tabs', (text.match(/\t/g) ?? []).length],
    ['Line breaks', (text.match(/\r\n|\r|\n/g) ?? []).length],
    ['Windows line ends (CR LF)', (text.match(/\r\n/g) ?? []).length],
    ['Lines with spaces at the end', text.split(/\r?\n/).filter((l) => /[ \t]+$/.test(l)).length],
    ['Double spaces', (text.match(/ {2,}/g) ?? []).length],
  ];
  for (const inv of INVISIBLE) rows.push([inv.name, (text.match(inv.re) ?? []).length]);
  return rows;
}

export default function WhitespaceVisualizer() {
  return (
    <TextTool<S>
      mono
      initial={{ spaces: true, trailing: true }}
      primary={({ deferred }) => (
        <CopyBtn
          primary
          label="Copy cleaned text"
          disabled={!deferred}
          text={() => {
            let t = deferred.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '');
            for (const inv of INVISIBLE) t = t.replace(inv.re, inv.name.includes('space') ? ' ' : '');
            return t;
          }}
        />
      )}
      panel={({ s, set }) => (
        <>
          <Check label="Show every space as ·" checked={s.spaces} onChange={(spaces) => set({ spaces })} />
          <Check label="Mark spaces at line ends" checked={s.trailing} onChange={(trailing) => set({ trailing })} />
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs text-muted">
            <li><span className="font-mono text-ink">·</span> space · <span className="font-mono text-ink">→</span> tab · <span className="font-mono text-ink">¶</span> line break</li>
            <li><span className="rounded bg-[#fde68a] px-0.5 font-mono text-[#92400e]">⍽ ¤</span> hidden character (point at it for its name)</li>
          </ul>
        </>
      )}
      view={({ deferred, s }) => {
        const rows = tally(deferred);
        return (
          <>
            <Pane title="Shown">
              <div aria-label="Text with whitespace shown" className="max-h-[480px] min-h-[200px] overflow-auto whitespace-pre-wrap break-all p-3.5 font-mono text-[13px] leading-relaxed">
                {deferred ? render(deferred.slice(0, 100_000), s) : <span className="text-muted">Type or paste text to see its spaces, tabs and hidden characters.</span>}
              </div>
            </Pane>
            <Card title="Found">
              <Table label="Whitespace counts" head={['Kind', 'Count']} align={['l', 'r']} rows={rows.filter(([n, c], i) => i < 4 || c > 0 || n === 'Zero-width character').map(([n, c]) => [n, <span className={c && rows.findIndex((r) => r[0] === n) >= 4 ? 'font-semibold text-danger' : ''}>{c.toLocaleString()}</span>])} />
            </Card>
          </>
        );
      }}
    />
  );
}
