import Segmented from '../../ui/Segmented.tsx';
import { Check } from '../../ui/fields.tsx';
import SheetTool from '../../ui/data/SheetTool.tsx';
import { DELIMITERS, toCsv, type Delimiter } from '../../lib/data/csv.ts';
import { trimEmpty, type Sheet } from '../../lib/data/sheets.ts';
import { baseName } from '../../lib/format.ts';

interface S {
  which: 'this' | 'all';
  delimiter: Delimiter;
  values: 'shown' | 'raw';
  bom: boolean;
  blankRows: boolean;
}

/** One sheet as CSV text. "Shown" keeps the look (12.50 €, 02/01/2026); "raw" keeps plain values (12.5, 2026-01-02). */
export function sheetCsv(sh: Sheet, s: Pick<S, 'delimiter' | 'values' | 'bom' | 'blankRows'>): string {
  let rows: (string | number | boolean | null)[][] = trimEmpty(s.values === 'raw' ? sh.values : sh.shown);
  if (!s.blankRows) rows = rows.filter((r) => r.some((v) => v !== null && v !== ''));
  return toCsv(rows, { delimiter: s.delimiter, bom: s.bom, eol: '\r\n' });
}

export default function ExcelToCsv() {
  return (
    <SheetTool<S>
      dropTitle="Drop a spreadsheet to turn into CSV"
      initial={{ which: 'this', delimiter: ',', values: 'shown', bom: true, blankRows: false }}
      action={({ s, book }) => (s.which === 'all' && book.sheets.length > 1 ? `Save ${book.sheets.length} CSVs` : 'Save .csv')}
      zipName={({ file }) => `${baseName(file.name)} CSV.zip`}
      run={async ({ s, book, sh, file }) => {
        const make = (x: Sheet, name: string) => ({ name, blob: new Blob([sheetCsv(x, s)], { type: 'text/csv;charset=utf-8' }) });
        if (s.which === 'all' && book.sheets.length > 1) return book.sheets.map((x) => make(x, `${baseName(file.name)} - ${x.name.replace(/[\\/:*?"<>|]/g, '_')}.csv`));
        return make(sh, book.sheets.length > 1 ? `${baseName(file.name)} - ${sh.name.replace(/[\\/:*?"<>|]/g, '_')}.csv` : `${baseName(file.name)}.csv`);
      }}
      panel={({ s, set, book }) => (
        <>
          {book.sheets.length > 1 && <Segmented label="Sheets" name="which" value={s.which} onChange={(which) => set({ which })} options={[{ value: 'this', label: 'This sheet' }, { value: 'all', label: `All ${book.sheets.length}` }]} />}
          <Segmented label="Separator" name="delimiter" value={s.delimiter} onChange={(delimiter) => set({ delimiter })} options={DELIMITERS} />
          <Segmented label="Values" name="values" value={s.values} onChange={(values) => set({ values })} options={[{ value: 'shown', label: 'As shown' }, { value: 'raw', label: 'Plain' }]} />
          <Check label="Opens cleanly in Excel" hint="Adds a byte-order mark so accents and other scripts show correctly" checked={s.bom} onChange={(bom) => set({ bom })} />
          <Check label="Keep empty rows" checked={s.blankRows} onChange={(blankRows) => set({ blankRows })} />
        </>
      )}
    />
  );
}
