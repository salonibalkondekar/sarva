/// <reference lib="webworker" />
// Reads spreadsheets (XLSX, XLSM, XLSB, XLS, ODS, Numbers, CSV) with SheetJS, away from the page,
// so a broken or hostile file can only stall this worker, which the page then stops.
import * as XLSX from 'xlsx';

export type Value = string | number | boolean | null;
export interface Sheet {
  name: string;
  hidden: boolean;
  /** Typed values; dates become ISO text ("2026-01-02" or "2026-01-02T10:30:00"). */
  values: Value[][];
  /** Text as the spreadsheet shows it (number formats applied). */
  shown: string[][];
  /** Formula per cell ("=SUM(A1:A3)"), or null. Only kept when there is at least one. */
  formulas: (string | null)[][] | null;
  /** Which cells are dates. */
  dates: boolean[][] | null;
  merges: { s: { r: number; c: number }; e: { r: number; c: number } }[];
}
export interface Book {
  sheets: Sheet[];
  kind: string;
}
export type SheetRequest = { bytes: ArrayBuffer; name: string; password?: string };
export type SheetReply = { ok: true; book: Book } | { ok: false; message: string; password?: boolean };

// SheetJS hands dates over as the wall-clock time in UTC, so read the UTC fields.
const iso = (d: Date) => {
  const s = d.toISOString();
  return s.endsWith('T00:00:00.000Z') ? s.slice(0, 10) : s.slice(0, 19);
};

function kindOf(name: string, bytes: Uint8Array): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = { xlsx: 'Excel', xlsm: 'Excel with macros', xlsb: 'Excel binary', xls: 'Excel 97–2003', ods: 'OpenDocument', numbers: 'Apple Numbers', csv: 'CSV', tsv: 'TSV', txt: 'Text' };
  if (map[ext]) return map[ext];
  return bytes[0] === 0x50 && bytes[1] === 0x4b ? 'Excel' : 'Spreadsheet';
}

self.onmessage = (e: MessageEvent<SheetRequest>) => {
  const { bytes, name, password } = e.data;
  const u8 = new Uint8Array(bytes);
  try {
    const wb = XLSX.read(u8, { type: 'array', cellDates: true, UTC: true, cellFormula: true, cellNF: true, dense: true, password });
    const sheets: Sheet[] = wb.SheetNames.map((sn, i) => {
      const ws = wb.Sheets[sn] as XLSX.WorkSheet & { '!data'?: (XLSX.CellObject | undefined)[][] };
      const ref = ws['!ref'];
      const data = ws['!data'] ?? [];
      const range = ref ? XLSX.utils.decode_range(ref) : { s: { r: 0, c: 0 }, e: { r: -1, c: -1 } };
      const h = range.e.r + 1;
      const w = range.e.c + 1;
      const values: Value[][] = [];
      const shown: string[][] = [];
      const formulas: (string | null)[][] = [];
      const dates: boolean[][] = [];
      let anyF = false;
      let anyD = false;
      for (let r = 0; r < h; r++) {
        const row = data[r] ?? [];
        const v: Value[] = new Array(w).fill(null);
        const s: string[] = new Array(w).fill('');
        const f: (string | null)[] = new Array(w).fill(null);
        const d: boolean[] = new Array(w).fill(false);
        for (let c = 0; c < w; c++) {
          const cell = row[c];
          if (!cell) continue;
          if (cell.t === 'd' && cell.v instanceof Date) {
            v[c] = iso(cell.v);
            d[c] = anyD = true;
          } else if (cell.t === 'e') v[c] = cell.w ?? '#ERROR';
          else if (cell.t === 'z') v[c] = null;
          else v[c] = (cell.v as Value) ?? null;
          s[c] = cell.w ?? (v[c] === null ? '' : d[c] ? String(v[c]).replace('T', ' ') : String(v[c]));
          if (cell.f) {
            f[c] = `=${cell.f}`;
            anyF = true;
          }
        }
        values.push(v);
        shown.push(s);
        formulas.push(f);
        dates.push(d);
      }
      const hidden = !!wb.Workbook?.Sheets?.[i]?.Hidden;
      return { name: sn, hidden, values, shown, formulas: anyF ? formulas : null, dates: anyD ? dates : null, merges: ws['!merges'] ?? [] };
    });
    (self as unknown as Worker).postMessage({ ok: true, book: { sheets, kind: kindOf(name, u8) } } satisfies SheetReply);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const pw = /password|encrypt/i.test(msg);
    (self as unknown as Worker).postMessage({ ok: false, password: pw, message: pw ? 'This file is protected with a password.' : `This file could not be read as a spreadsheet (${msg}).` } satisfies SheetReply);
  }
};
