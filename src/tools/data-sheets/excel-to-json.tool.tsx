import { useMemo } from 'react';
import Segmented from '../../ui/Segmented.tsx';
import SheetTool, { type SheetCtx } from '../../ui/data/SheetTool.tsx';
import { trimEmpty, type Sheet, type Value } from '../../lib/data/sheets.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  which: 'this' | 'all';
  shape: 'objects' | 'arrays';
  types: 'typed' | 'text';
  empty: 'skip' | 'null';
  indent: 0 | 2 | 4;
}

/** Column names from the first row: blank ones become "Column 3", repeats get " 2". */
export function keysFrom(row: Value[]): string[] {
  const seen = new Map<string, number>();
  return row.map((v, i) => {
    const base = v === null || v === '' ? `Column ${i + 1}` : String(v).trim();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n > 1 ? `${base} ${n}` : base;
  });
}

export function sheetJson(sh: Sheet, s: Pick<S, 'shape' | 'types' | 'empty'>): unknown[] {
  const src = trimEmpty(s.types === 'text' ? sh.shown : sh.values).filter((r) => r.some((v) => v !== null && v !== ''));
  if (s.shape === 'arrays') return src.map((r) => r.map((v) => (v === '' ? null : v)));
  const [head, ...body] = src;
  if (!head) return [];
  const keys = keysFrom(head);
  return body.map((r) => {
    const o: Record<string, Value> = {};
    keys.forEach((k, i) => {
      const v = r[i] ?? null;
      if (v === null || v === '') {
        if (s.empty === 'null') o[k] = null;
      } else o[k] = v;
    });
    return o;
  });
}

const build = ({ s, book, sh }: SheetCtx<S>) => {
  const data = s.which === 'all' && book.sheets.length > 1 ? Object.fromEntries(book.sheets.map((x) => [x.name, sheetJson(x, s)])) : sheetJson(sh, s);
  return JSON.stringify(data, null, s.indent || undefined);
};

function Preview({ ctx }: { ctx: SheetCtx<S> }) {
  const text = useMemo(() => build(ctx), [ctx.s, ctx.sh, ctx.book]); // eslint-disable-line react-hooks/exhaustive-deps
  const lines = text.split('\n');
  const shown = lines.length > 400 ? `${lines.slice(0, 400).join('\n')}\n…` : text.length > 200000 ? `${text.slice(0, 200000)}…` : text;
  return (
    <>
      <pre className="card m-0 max-h-[60vh] overflow-auto p-3 font-mono text-[12.5px] leading-relaxed" aria-label="JSON preview" data-preview>{shown}</pre>
      <p className="m-0 text-xs text-muted">{lines.length.toLocaleString()} lines · {(new Blob([text]).size / 1024).toFixed(1)} KB</p>
    </>
  );
}

export default function ExcelToJson() {
  return (
    <SheetTool<S>
      dropTitle="Drop a spreadsheet to turn into JSON"
      initial={{ which: 'this', shape: 'objects', types: 'typed', empty: 'skip', indent: 2 }}
      action={() => 'Save .json'}
      run={async (ctx) => ({
        name: `${baseName(ctx.file.name)}${ctx.s.which === 'this' && ctx.book.sheets.length > 1 ? ` - ${ctx.sh.name.replace(/[\\/:*?"<>|]/g, '_')}` : ''}.json`,
        blob: new Blob([build(ctx)], { type: 'application/json' }),
      })}
      preview={(ctx) => <Preview ctx={ctx} />}
      panel={({ s, set, book }) => (
        <>
          {book.sheets.length > 1 && <Segmented label="Sheets" name="which" value={s.which} onChange={(which) => set({ which })} options={[{ value: 'this', label: 'This sheet' }, { value: 'all', label: `All ${book.sheets.length}` }]} />}
          <Segmented label="Each row as" name="shape" value={s.shape} onChange={(shape) => set({ shape })} options={[{ value: 'objects', label: 'Object' }, { value: 'arrays', label: 'List' }]} />
          <Segmented label="Values" name="types" value={s.types} onChange={(types) => set({ types })} options={[{ value: 'typed', label: 'Keep types' }, { value: 'text', label: 'All text' }]} />
          {s.shape === 'objects' && <Segmented label="Empty cells" name="empty" value={s.empty} onChange={(empty) => set({ empty })} options={[{ value: 'skip', label: 'Leave out' }, { value: 'null', label: 'null' }]} />}
          <Segmented label="Indent" name="indent" value={s.indent} onChange={(indent) => set({ indent })} options={[{ value: 2, label: '2' }, { value: 4, label: '4' }, { value: 0, label: 'None' }]} />
        </>
      )}
    />
  );
}
