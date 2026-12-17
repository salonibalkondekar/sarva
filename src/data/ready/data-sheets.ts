import type { ReadyInfo } from '../ready.ts';
import { SHEET_EXT, SHEET_MIME } from '../../lib/data/sheets.ts';

const sheets = { mime: SHEET_MIME, ext: SHEET_EXT };
const csv = { mime: ['text/csv', 'text/tab-separated-values', 'text/plain'], ext: ['csv', 'tsv', 'txt', 'tab'] };
const json = { mime: ['application/json', 'text/plain'], ext: ['json', 'jsonl', 'ndjson'] };
const grid = 'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16';

const tools: Record<string, ReadyInfo> = {
  'excel-to-csv': { impl: 'excel-to-csv', description: 'Turn Excel, ODS or Numbers sheets into CSV: one sheet or all, any separator, values as shown or plain.', accepts: sheets, icon: grid },
  'csv-to-excel': { impl: 'csv-to-excel', description: 'Turn CSV files into a real Excel workbook with numbers, dates and bold, frozen headings. Codes like 007 stay intact.', accepts: csv, icon: grid },
  'excel-to-json': { impl: 'excel-to-json', description: 'Turn spreadsheet rows into JSON objects or lists, one sheet or all, with numbers and dates kept.', accepts: sheets, icon: 'M8 4H6a2 2 0 00-2 2v4l-2 2 2 2v4a2 2 0 002 2h2M16 4h2a2 2 0 012 2v4l2 2-2 2v4a2 2 0 01-2 2h-2' },
  'json-to-excel': { impl: 'json-to-excel', description: 'Turn JSON or JSON Lines into Excel. Nested fields get their own columns; each list becomes a sheet.', accepts: json, icon: grid },
  'excel-viewer': { impl: 'excel-viewer', description: 'Open Excel, ODS, Numbers and CSV files in the browser: every sheet, formulas, search. Nothing uploaded.', accepts: sheets, icon: grid },
  'numbers-to-excel': { impl: 'sheet-convert', description: 'Turn Apple Numbers files into Excel workbooks on any computer, every sheet included. Many at once.', accepts: { mime: ['application/vnd.apple.numbers'], ext: ['numbers'] }, icon: grid },
  'excel-to-numbers': { impl: 'sheet-convert', description: 'Turn Excel workbooks into Apple Numbers files, every sheet included. Many at once.', accepts: sheets, icon: grid },
  'ods-to-excel': { impl: 'sheet-convert', description: 'Turn OpenDocument (LibreOffice) spreadsheets into Excel, with formulas and every sheet. Many at once.', accepts: { mime: ['application/vnd.oasis.opendocument.spreadsheet'], ext: ['ods', 'fods'] }, icon: grid },
};

export default tools;
