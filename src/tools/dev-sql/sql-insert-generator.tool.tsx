import { useMemo, type ClipboardEvent } from 'react';
import ToolLayout from '../../ui/ToolLayout.tsx';
import { CopyBtn, Pane, SaveBtn } from '../../ui/text/kit.tsx';
import { ResetBtn, useSaved } from '../../ui/calc/kit.tsx';
import { Icon, icons } from '../../ui/fields.tsx';
import { SQL_START, SqlPanel, sqlName, toSql, type SqlS } from './common.tsx';

interface S extends SqlS {
  cols: string[];
  rows: string[][];
}

const START: S = {
  ...SQL_START,
  table: 'products',
  cols: ['sku', 'name', 'price', 'in_stock'],
  rows: [
    ['A-100', 'Desk lamp', '24.50', 'true'],
    ['A-101', 'Notebook, ruled', '3.20', 'true'],
    ['B-200', 'Ergonomic chair', '189.00', 'false'],
  ],
};

const cellCls = 'h-8 w-full min-w-[90px] border-0 bg-transparent px-2 font-mono text-[13px] text-ink outline-none focus:bg-accent-soft/50';
const TYPE_NAME = { int: 'whole number', bigint: 'big number', decimal: 'decimal', bool: 'yes/no', date: 'date', timestamp: 'date & time', text: 'text', json: 'JSON' } as const;

export default function SqlInsertGenerator() {
  const [s, set, reset] = useSaved<S>('dev-sql-grid', START);
  const width = s.cols.length;
  const out = useMemo(() => toSql(s.cols, s.rows.filter((r) => r.some((c) => c.trim() !== '')), s), [s]);

  const setCell = (r: number, c: number, v: string) => set((o) => ({ rows: o.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)) }));
  const setCol = (c: number, v: string) => set((o) => ({ cols: o.cols.map((x, j) => (j === c ? v : x)) }));
  const addRow = () => set((o) => ({ rows: [...o.rows, Array(o.cols.length).fill('')] }));
  const addCol = () => set((o) => ({ cols: [...o.cols, `column_${o.cols.length + 1}`], rows: o.rows.map((r) => [...r, '']) }));
  const dropRow = (r: number) => set((o) => ({ rows: o.rows.length > 1 ? o.rows.filter((_, i) => i !== r) : [Array(o.cols.length).fill('')] }));
  const dropCol = (c: number) => set((o) => (o.cols.length > 1 ? { cols: o.cols.filter((_, j) => j !== c), rows: o.rows.map((r) => r.filter((_, j) => j !== c)) } : {}));

  /** Pasting rows copied from a spreadsheet fills the grid from that cell, growing it as needed. */
  const paste = (r0: number, c0: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const t = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(t.trim())) return;
    e.preventDefault();
    const block = t.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
    set((o) => {
      const w = Math.max(o.cols.length, c0 + Math.max(...block.map((b) => b.length)));
      const cols = [...o.cols];
      while (cols.length < w) cols.push(`column_${cols.length + 1}`);
      const rows = o.rows.map((r) => [...r, ...Array(w - r.length).fill('')]);
      if (r0 < 0) {
        // pasted into the headings: first line names the columns
        block[0].forEach((v, j) => (cols[c0 + j] = v.trim()));
        block.shift();
        r0 = 0;
        rows.length = 0;
      }
      block.forEach((line, i) => {
        while (rows.length <= r0 + i) rows.push(Array(w).fill(''));
        line.forEach((v, j) => (rows[r0 + i][c0 + j] = v));
      });
      return { cols, rows: rows.length ? rows : [Array(w).fill('')] };
    });
  };

  return (
    <ToolLayout
      mainLabel="Rows"
      actions={
        <>
          <ResetBtn onClick={reset} />
          <SaveBtn text={() => out.text} name={sqlName(s)} label="Save .sql" />
          <CopyBtn primary label="Copy SQL" text={() => out.text} />
        </>
      }
      panelTitle="Options"
      panel={<SqlPanel s={s} set={set} headers={s.cols.filter(Boolean)} />}
    >
      <section className="card overflow-x-auto" data-grid>
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line-strong bg-surface2">
              <th className="w-8" />
              {s.cols.map((c, j) => (
                <th key={j} className="border-l border-line p-0 text-left font-normal">
                  <div className="flex items-center">
                    <input className={`${cellCls} font-semibold`} value={c} aria-label={`Column ${j + 1} name`} spellCheck={false} onChange={(e) => setCol(j, e.target.value)} onPaste={paste(-1, j)} />
                    {width > 1 && (
                      <button type="button" className="mr-1 flex-none rounded p-1 text-muted hover:bg-surface hover:text-ink" aria-label={`Remove column ${c || j + 1}`} onClick={() => dropCol(j)}>
                        <Icon d={icons.x} size={12} />
                      </button>
                    )}
                  </div>
                  <span className="block px-2 pb-1 text-[11px] text-muted" data-type={out.types[j]?.type}>
                    {out.types[j] ? `${TYPE_NAME[out.types[j].type]} · ${out.types[j].sql}` : ''}
                  </span>
                </th>
              ))}
              <th className="w-10 border-l border-line p-0">
                <button type="button" className="flex h-full w-full items-center justify-center p-2 text-ink2 hover:text-ink" aria-label="Add column" onClick={addCol}>
                  <Icon d={icons.plus} size={14} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {s.rows.map((row, i) => (
              <tr key={i} className="group border-b border-line last:border-b-0">
                <td className="w-8 text-center text-[11px] tabular-nums text-muted">
                  <span className="group-hover:hidden">{i + 1}</span>
                  <button type="button" className="hidden rounded p-1 text-muted group-hover:inline-flex hover:text-ink" aria-label={`Remove row ${i + 1}`} onClick={() => dropRow(i)}>
                    <Icon d={icons.x} size={12} />
                  </button>
                </td>
                {row.map((v, j) => (
                  <td key={j} className="border-l border-line p-0">
                    <input className={cellCls} value={v} aria-label={`Row ${i + 1} ${s.cols[j] || `column ${j + 1}`}`} spellCheck={false} onChange={(e) => setCell(i, j, e.target.value)} onPaste={paste(i, j)} />
                  </td>
                ))}
                <td className="border-l border-line" />
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="flex w-full items-center gap-1.5 border-t border-line px-3 py-2 text-[13px] text-ink2 hover:bg-surface2 hover:text-ink" onClick={addRow}>
          <Icon d={icons.plus} size={14} /> Add row
        </button>
      </section>
      <Pane title="SQL" info={out.info} className="min-h-[200px] flex-1">
        <pre className="m-0 flex-1 overflow-auto p-3.5 font-mono text-[13px] leading-relaxed text-ink" data-sql>
          {out.text}
        </pre>
      </Pane>
    </ToolLayout>
  );
}
