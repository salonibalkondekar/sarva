// Reading and writing spreadsheets. Reading happens in a worker (see sheet.worker.ts);
// writing is done here, from data the page already holds.
import type { Book, Sheet, SheetReply, SheetRequest, Value } from './sheet.worker.ts';
export type { Book, Sheet, Value };

export const SHEET_EXT = ['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods', 'numbers', 'csv', 'tsv', 'txt'];
export const SHEET_MIME = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.ms-excel.sheet.macroEnabled.12',
  'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.apple.numbers',
  'text/csv',
  'text/tab-separated-values',
];
export const SHEET_ACCEPT = SHEET_EXT.map((e) => `.${e}`).join(',');

/** Opens a spreadsheet. Gives up after `timeout` ms so a broken file can't freeze the tool. */
export function readBook(file: Blob & { name?: string }, password?: string, timeout = 60000): Promise<Book> {
  return file.arrayBuffer().then(
    (bytes) =>
      new Promise<Book>((ok, bad) => {
        const w = new Worker(new URL('./sheet.worker.ts', import.meta.url), { type: 'module' });
        const t = setTimeout(() => {
          w.terminate();
          bad(new Error('This file took too long to read. It may be damaged.'));
        }, timeout);
        w.onmessage = (e: MessageEvent<SheetReply>) => {
          clearTimeout(t);
          w.terminate();
          if (e.data.ok) ok(e.data.book);
          else bad(Object.assign(new Error(e.data.message), { password: e.data.password }));
        };
        w.onerror = () => {
          clearTimeout(t);
          w.terminate();
          bad(new Error('This file could not be read as a spreadsheet.'));
        };
        const req: SheetRequest = { bytes, name: file.name ?? 'file', password };
        w.postMessage(req, [bytes]);
      }),
  );
}

export type BookType = 'xlsx' | 'xls' | 'ods' | 'numbers' | 'csv';
export const BOOK_MIME: Record<BookType, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  numbers: 'application/vnd.apple.numbers',
  csv: 'text/csv',
};

export interface OutSheet {
  name: string;
  rows: Value[][];
  /** Make the first row bold and keep it in view while scrolling. */
  header?: boolean;
  /** Cells that hold dates as ISO text, so they become real dates. */
  dates?: boolean[][] | null;
  formulas?: (string | null)[][] | null;
  hidden?: boolean;
}

/** Sheet names Excel accepts: 31 characters, none of : \ / ? * [ ], and unique. */
export function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n) => {
    const base = (n.replace(/[:\\/?*[\]]/g, ' ').trim() || 'Sheet').slice(0, 31);
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
    used.add(name.toLowerCase());
    return name;
  });
}

const toDate = (s: string) => {
  const [d, t = '00:00:00'] = s.split('T');
  const [y, m, dd] = d.split('-').map(Number);
  const [hh, mm, ss] = t.split(':').map(Number);
  return new Date(y, m - 1, dd, hh, mm, ss || 0);
};

/** Builds a workbook file. Column widths fit the content; header rows are frozen and bold. */
export async function writeBook(sheets: OutSheet[], type: BookType): Promise<Blob> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const names = sheetNames(sheets.map((s) => s.name));
  sheets.forEach((s, i) => {
    const aoa = s.rows.map((r, ri) => r.map((v, ci) => (s.dates?.[ri]?.[ci] && typeof v === 'string' ? toDate(v) : v)));
    // Dates go in as Excel date numbers with a date format, which every spreadsheet reads the same way.
    // (Numbers counts date numbers from 1904, so it gets real dates instead.)
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: type === 'numbers', dateNF: 'yyyy-mm-dd' });
    s.dates?.forEach((r, ri) =>
      r.forEach((isDate, ci) => {
        const v = s.rows[ri]?.[ci];
        if (!isDate || typeof v !== 'string' || !v.includes('T')) return;
        const cell = ws[XLSX.utils.encode_cell({ r: ri, c: ci })];
        if (cell) cell.z = 'yyyy-mm-dd hh:mm:ss';
      }),
    );
    if (s.formulas) {
      s.formulas.forEach((r, ri) =>
        r.forEach((f, ci) => {
          if (!f) return;
          const a = XLSX.utils.encode_cell({ r: ri, c: ci });
          ws[a] = { ...(ws[a] ?? { t: 'n' }), f: f.replace(/^=/, '') };
        }),
      );
    }
    const widths: number[] = [];
    s.rows.slice(0, 2000).forEach((r) => r.forEach((v, c) => (widths[c] = Math.max(widths[c] ?? 6, Math.min(60, String(v ?? '').length + 2)))));
    ws['!cols'] = widths.map((wch) => ({ wch }));
    if (s.header && s.rows.length > 1) {
      ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, s.rows.length - 1), c: Math.max(0, (s.rows[0]?.length ?? 1) - 1) } }) };
    }
    XLSX.utils.book_append_sheet(wb, ws, names[i]);
    if (s.hidden) {
      wb.Workbook ??= { Sheets: [] };
      wb.Workbook.Sheets ??= [];
      wb.Workbook.Sheets[i] = { ...(wb.Workbook.Sheets[i] ?? {}), Hidden: 1 };
    }
  });
  const opts: Record<string, unknown> = { type: 'array', bookType: type, compression: true, cellStyles: true };
  if (type === 'numbers') opts.numbers = (await import('xlsx/dist/xlsx.zahl.mjs')).default;
  let out: Uint8Array = new Uint8Array(XLSX.write(wb, opts as unknown as Parameters<typeof XLSX.write>[1]) as ArrayBuffer);
  const heads = sheets.map((s, i) => (s.header && s.rows.length > 1 ? i : -1)).filter((i) => i >= 0);
  if (type === 'xlsx' && heads.length) out = await boldFrozenHeaders(out, heads);
  return new Blob([out as Uint8Array<ArrayBuffer>], { type: BOOK_MIME[type] });
}

/** Trailing empty rows and columns that spreadsheets often carry, removed. */
export function trimEmpty(rows: Value[][]): Value[][] {
  const empty = (v: Value) => v === null || v === '';
  let h = rows.length;
  while (h && rows[h - 1].every(empty)) h--;
  let w = 0;
  for (let r = 0; r < h; r++) for (let c = rows[r].length - 1; c >= w; c--) if (!empty(rows[r][c])) { w = c + 1; break; }
  return rows.slice(0, h).map((r) => r.slice(0, w));
}

/**
 * SheetJS's free edition can't style cells or freeze panes, so for .xlsx files we add both
 * ourselves: a bold font for the first row, and the first row frozen in view.
 */
async function boldFrozenHeaders(bytes: Uint8Array, sheets: number[]): Promise<Uint8Array> {
  const { unzipSync, zipSync, strFromU8, strToU8 } = await import('fflate');
  const files = unzipSync(bytes);
  const stylesPath = 'xl/styles.xml';
  let styles = strFromU8(files[stylesPath]);
  const fonts = Number(styles.match(/<fonts count="(\d+)"/)?.[1] ?? 1);
  const xfs = Number(styles.match(/<cellXfs count="(\d+)"/)?.[1] ?? 1);
  styles = styles
    .replace(/<fonts count="\d+">([\s\S]*?)<\/fonts>/, (_m, inner) => `<fonts count="${fonts + 1}">${inner}<font><b/><sz val="12"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font></fonts>`)
    .replace(/<cellXfs count="\d+">([\s\S]*?)<\/cellXfs>/, (_m, inner) => `<cellXfs count="${xfs + 1}">${inner}<xf numFmtId="0" fontId="${fonts}" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>`);
  files[stylesPath] = strToU8(styles);
  for (const i of sheets) {
    const path = `xl/worksheets/sheet${i + 1}.xml`;
    if (!files[path]) continue;
    let x = strFromU8(files[path]);
    x = x.replace(/<sheetView ([^>]*?)\/>/, '<sheetView $1><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>');
    x = x.replace(/<row r="1"([^>]*)>([\s\S]*?)<\/row>/, (_m, attrs, cells: string) => `<row r="1"${attrs}>${cells.replace(/<c r="([A-Z]+1)"((?:(?! s=)[^>])*?)(\/?)>/g, `<c r="$1"$2 s="${xfs}"$3>`)}</row>`);
    files[path] = strToU8(x);
  }
  return zipSync(files, { level: 6 });
}
