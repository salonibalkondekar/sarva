import { useEffect, useMemo, useState } from 'react';
import { CalcLayout, TextIn, useSaved } from '../../ui/calc/kit.tsx';
import { Icon } from '../../ui/fields.tsx';
import Segmented from '../../ui/Segmented.tsx';
import { downloadBlob } from '../../lib/download.ts';
import { toCsv } from '../../lib/data/csv.ts';
import { loadNames } from '../../lib/dev/unicode.ts';
import { forms, matches, score, shown, table, UPPER, type Entry, type Upper } from '../../lib/dev/ascii.ts';
import { CopyRows } from '../dev-net/common.tsx';

type Range = 'ascii' | 'upper' | 'all';
const RANGES: { value: Range; label: string }[] = [
  { value: 'ascii', label: '0–127' },
  { value: 'upper', label: '128–255' },
  { value: 'all', label: '0–255' },
];
const span = (r: Range): [number, number] => (r === 'ascii' ? [0, 127] : r === 'upper' ? [128, 255] : [0, 255]);
const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

type Names = (cp: number) => string | undefined;

function Detail({ e }: { e: Entry }) {
  return (
    <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-start" data-detail>
      <div className="flex h-[88px] w-[88px] flex-none items-center justify-center rounded-xl border border-line bg-surface2 font-mono text-[34px] font-semibold text-ink" data-glyph>
        {e.cp < 0 ? '—' : e.abbr || e.n === 32 ? <span className="text-[20px]">{shown(e)}</span> : e.ch}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h2 className="m-0 text-[17px] font-semibold" data-name>
            {e.name || '…'}
          </h2>
          {e.note && (
            <p className="m-0 text-[13px] text-ink2" data-note>
              {e.note}
            </p>
          )}
        </div>
        <CopyRows rows={forms(e)} />
      </div>
    </section>
  );
}

function Chart({ rows, sel, hits, onPick }: { rows: Entry[]; sel: number; hits: Set<number> | null; onPick: (n: number) => void }) {
  const start = rows[0].n;
  const lines = Array.from({ length: rows.length / 16 }, (_, i) => rows.slice(i * 16, i * 16 + 16));
  return (
    <section className="card overflow-x-auto p-2" data-chart>
      <table className="w-full min-w-[640px] border-separate border-spacing-0.5 font-mono text-[13px]">
        <thead>
          <tr>
            <th />
            {Array.from({ length: 16 }, (_, i) => (
              <th key={i} className="py-1 text-[11px] font-medium text-muted">{`_${i.toString(16).toUpperCase()}`}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr key={i}>
              <th className="pr-1.5 text-right text-[11px] font-medium text-muted">{`${((start >> 4) + i).toString(16).toUpperCase()}_`}</th>
              {line.map((e) => {
                const on = e.n === sel;
                const dim = hits && !hits.has(e.n);
                return (
                  <td key={e.n} className="p-0">
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={`${e.n}: ${e.name}`}
                      data-cell={e.n}
                      onClick={() => onPick(e.n)}
                      className={`flex h-11 w-full flex-col items-center justify-center rounded-md border leading-tight ${on ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface hover:border-line-strong'} ${dim ? 'opacity-30' : ''}`}
                    >
                      <span className={`whitespace-nowrap ${e.abbr || e.n === 32 || e.cp === 0xa0 || e.cp === 0xad ? 'text-[10px] text-ink2' : 'text-[15px] text-ink'}`}>{shown(e)}</span>
                      <span className="text-[9.5px] text-muted">{e.n}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function List({ rows, sel, onPick }: { rows: Entry[]; sel: number; onPick: (n: number) => void }) {
  return (
    <section className="card overflow-hidden" data-list>
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full border-collapse text-[13px] tabular-nums">
          <thead className="sticky top-0 z-[1] bg-surface2">
            <tr>
              {['Dec', 'Hex', 'Oct', 'Binary', 'Char', 'Name', 'HTML'].map((h) => (
                <th key={h} className="px-3 py-1.5 text-left font-semibold whitespace-nowrap text-ink2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr
                key={e.n}
                data-n={e.n}
                aria-selected={e.n === sel}
                onClick={() => onPick(e.n)}
                className={`cursor-pointer border-t border-line ${e.n === sel ? 'bg-accent-soft' : 'hover:bg-surface2'}`}
              >
                <td className="px-3 py-1">{e.n}</td>
                <td className="px-3 py-1 font-mono">{hex2(e.n)}</td>
                <td className="px-3 py-1 font-mono">{e.n.toString(8).padStart(3, '0')}</td>
                <td className="px-3 py-1 font-mono text-ink2">{e.n.toString(2).padStart(8, '0')}</td>
                <td className={`px-3 py-1 font-mono ${e.abbr || e.n === 32 ? 'text-[11px] text-ink2' : 'text-[15px]'}`} data-char>{shown(e)}</td>
                <td className="px-3 py-1 text-ink2">{e.name}</td>
                <td className="px-3 py-1 font-mono text-ink2">{e.entity ? `&${e.entity};` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="m-0 p-4 text-[13px] text-muted">Nothing matches.</p>}
      </div>
    </section>
  );
}

export default function AsciiTable() {
  const [s, set, reset] = useSaved('dev-ascii', { q: '', range: 'ascii' as Range, upper: 'latin1' as Upper, view: 'table' as 'table' | 'chart', sel: 65 });
  const [names, setNames] = useState<Names | undefined>(undefined);
  const needNames = s.range !== 'ascii';
  useEffect(() => {
    if (needNames && !names) loadNames().then((d) => setNames(() => (cp: number) => d.names.get(cp)?.[0])).catch(() => {});
  }, [needNames, names]);

  const [from, to] = span(s.range);
  const all = useMemo(() => table(from, to, s.upper, names), [from, to, s.upper, names]);
  const found = useMemo(() => all.filter((e) => matches(e, s.q)), [all, s.q]);
  const hits = s.q ? new Set(found.map((e) => e.n)) : null;
  const sel = all.find((e) => e.n === s.sel) ?? all[0];

  const search = (q: string) => {
    let first: Entry | undefined;
    let best = 0;
    for (const e of all) {
      const sc = score(e, q);
      if (sc > best) [first, best] = [e, sc];
    }
    set(q && first ? { q, sel: first.n } : { q });
  };
  const saveCsv = () => {
    const rows = all.map((e) => [e.n, hex2(e.n), e.n.toString(8).padStart(3, '0'), e.n.toString(2).padStart(8, '0'), e.cp < 0 ? '' : e.abbr ?? (e.n === 32 ? ' ' : e.ch), e.cp < 0 ? '' : `U+${e.cp.toString(16).toUpperCase().padStart(4, '0')}`, e.name, e.entity ? `&${e.entity};` : '']);
    const head = ['Dec', 'Hex', 'Oct', 'Binary', 'Char', 'Unicode', 'Name', 'HTML'];
    downloadBlob(new Blob([toCsv([head, ...rows.map((r) => r.map(String))], { delimiter: ',' })], { type: 'text/csv' }), s.range === 'ascii' ? 'ascii-table.csv' : `ascii-table-${s.upper}.csv`);
  };

  return (
    <CalcLayout
      onReset={reset}
      actions={
        <button type="button" className="btn" onClick={saveCsv}>
          <Icon d="M12 4v12M6 10l6 6 6-6M4 20h16" />
          Save CSV
        </button>
      }
      panel={
        <>
          <Segmented label="Codes" name="ascii-range" value={s.range} options={RANGES} onChange={(range) => set({ range, sel: span(range)[0] === 0 ? 65 : 0xe9 })} />
          {s.range !== 'ascii' && <Segmented label="128–255 as" name="ascii-upper" value={s.upper} options={UPPER} columns={1} onChange={(upper) => set({ upper })} />}
          <Segmented label="View" name="ascii-view" value={s.view} options={[{ value: 'table', label: 'Table' }, { value: 'chart', label: 'Chart' }]} onChange={(view) => set({ view })} />
        </>
      }
    >
      <TextIn label="Find" value={s.q} onChange={search} placeholder="A, 65, 0x41, esc, &amp;, ^[ or a name" />
      {sel && <Detail e={sel} />}
      {s.view === 'chart' ? <Chart rows={all} sel={sel?.n ?? -1} hits={hits} onPick={(n) => set({ sel: n })} /> : <List rows={found} sel={sel?.n ?? -1} onPick={(n) => set({ sel: n })} />}
    </CalcLayout>
  );
}
