import type { ToolProps } from '../ToolHost.tsx';
import FileBatchTool from '../../ui/data/FileBatchTool.tsx';
import { readBook, trimEmpty, writeBook, type Book, type BookType } from '../../lib/data/sheets.ts';
import { baseName } from '../../lib/format.ts';

const TARGET: Record<string, { to: BookType; label: string; from: string; accept: string; title: string }> = {
  'numbers-to-excel': { to: 'xlsx', label: 'Excel', from: 'Numbers', accept: '.numbers', title: 'Drop Numbers files to turn into Excel' },
  'excel-to-numbers': { to: 'numbers', label: 'Numbers', from: 'Excel', accept: '.xlsx,.xlsm,.xlsb,.xls,.ods,.csv', title: 'Drop Excel files to turn into Numbers' },
  'ods-to-excel': { to: 'xlsx', label: 'Excel', from: 'OpenDocument', accept: '.ods,.fods', title: 'Drop ODS files to turn into Excel' },
};

/** Moves every sheet across, with values, dates, formulas and hidden sheets. */
export async function convertBook(book: Book, to: BookType): Promise<Blob> {
  return writeBook(
    book.sheets.map((sh) => {
      const rows = trimEmpty(sh.values);
      const h = rows.length;
      const w = rows[0]?.length ?? 0;
      return {
        name: sh.name,
        rows,
        dates: sh.dates?.slice(0, h).map((r) => r.slice(0, w)) ?? null,
        // Numbers files can't carry formulas through this route; their results are kept.
        formulas: to === 'numbers' ? null : sh.formulas?.slice(0, h).map((r) => r.slice(0, w)) ?? null,
        hidden: sh.hidden,
      };
    }),
    to,
  );
}

export default function SheetConvert({ slug }: ToolProps) {
  const t = TARGET[slug] ?? TARGET['numbers-to-excel'];
  return (
    <FileBatchTool<Record<string, never>, Book>
      dropTitle={t.title}
      dropHint={`${t.from} files in, ${t.label} files out. Many at once.`}
      accept={t.accept}
      initial={{}}
      noun={['spreadsheet', 'spreadsheets']}
      zipName={`${t.label} files.zip`}
      action={`Convert to ${t.label}`}
      read={async (file) => {
        const book = await readBook(file);
        const rows = book.sheets.reduce((n, s) => n + trimEmpty(s.values).length, 0);
        const formulas = book.sheets.some((s) => s.formulas);
        return { info: `${book.kind} · ${book.sheets.length} sheet${book.sheets.length === 1 ? '' : 's'} · ${rows.toLocaleString()} rows${formulas ? ' · formulas' : ''}`, data: book };
      }}
      convert={async (it) => ({ name: `${baseName(it.file.name)}.${t.to}`, blob: await convertBook(it.probe.data, t.to), note: `${it.probe.data.sheets.length} sheet${it.probe.data.sheets.length === 1 ? '' : 's'}` })}
      footer={`Values, dates${t.to === 'numbers' ? '' : ', formulas'} and every sheet come across. Colours, charts and pictures do not.`}
    />
  );
}
