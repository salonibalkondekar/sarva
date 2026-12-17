import type { ReadyInfo } from '../ready.ts';
import { SHEET_EXT, SHEET_MIME } from '../../lib/data/sheets.ts';

const csv = { mime: ['text/csv', 'text/tab-separated-values', 'text/plain'], ext: ['csv', 'tsv', 'txt', 'tab'] };
const table = { mime: [...csv.mime, ...SHEET_MIME], ext: [...csv.ext, ...SHEET_EXT] };
const grid = 'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16';

const tools: Record<string, ReadyInfo> = {
  'csv-studio': { impl: 'csv-studio', description: 'Edit a CSV like a spreadsheet: change cells, add or remove rows and columns, sort, find and replace, undo. Save as CSV, Excel or JSON.', accepts: table, icon: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4' },
  'csv-analyzer': { impl: 'csv-analyzer', description: 'See what a CSV holds: each column’s kind, gaps, unique values, range, average and most common entries.', accepts: table, icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  'csv-cleaner': { impl: 'csv-cleaner', description: 'Tidy messy data: trim spaces, drop empty rows and repeats, fix number and date formats, clean up headings.', accepts: table, icon: 'M5 19l4-1 10-10-3-3L6 15zM14 6l3 3M3 21h18' },
  'csv-charts': { impl: 'csv-charts', description: 'Turn columns into a bar, line, pie or scatter chart, with totals or averages per group. Save as PNG or SVG.', accepts: table, icon: 'M4 20V12M9 20V6M14 20v-9M19 20V9M3 20h18' },
  'duplicate-row-finder': { impl: 'csv-duplicates', description: 'Find repeated rows across every column or the ones you pick, ignoring case or spaces if you like. Keep the first or last copy.', accepts: table, icon: 'M9 9h11v11H9zM5 15H4V4h11v1' },
  'missing-value-analyzer': { impl: 'csv-missing', description: 'See where data is missing, column by column, then fill the gaps or drop those rows.', accepts: table, icon: grid },
  'csv-split-column': { impl: 'csv-split-column', description: 'Split one column into several by a comma, space, any text or a fixed width. "Ada Lovelace" becomes "Ada" and "Lovelace".', accepts: table, icon: 'M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4' },
  'csv-merge-columns': { impl: 'csv-merge-columns', description: 'Join two or more columns into one, with a space, comma or any text between them.', accepts: table, icon: 'M4 8l4 4-4 4M20 8l-4 4 4 4M8 12h8' },
  'csv-sort-filter': { impl: 'csv-sort-filter', description: 'Sort by several columns and keep only the rows that match your rules. Numbers and dates sort properly.', accepts: table, icon: 'M3 6h18M6 12h12M10 18h4' },
  'csv-validator': { impl: 'csv-validator', description: 'Check a CSV for broken quotes, uneven rows and blank headings, plus your own rules per column. Jump to each problem.', accepts: table, icon: 'M5 12l5 5L20 7' },
  'csv-formatter': { impl: 'csv-formatter', description: 'Rewrite a CSV with the quoting, separator and line endings you need, or as a lined-up text or Markdown table.', accepts: table, icon: 'M4 6h16M4 10h10M4 14h16M4 18h10' },
  'csv-delimiter-converter': { impl: 'csv-delimiter-converter', description: 'Change the separator of CSV files: comma, semicolon, tab, pipe or anything else. Quotes and line breaks stay correct.', accepts: csv, icon: 'M7 7h10M7 7l3-3M7 7l3 3M17 17H7M17 17l-3-3M17 17l-3 3' },
  'tsv-to-csv': { impl: 'csv-delimiter-converter', description: 'Turn tab-separated files into CSV, with quotes added wherever a value needs them. Many at once.', accepts: { mime: ['text/tab-separated-values', 'text/plain'], ext: ['tsv', 'tab', 'txt'] }, icon: grid },
  'csv-to-tsv': { impl: 'csv-delimiter-converter', description: 'Turn CSV files into tab-separated text that pastes neatly into any spreadsheet. Many at once.', accepts: csv, icon: grid },
};

export default tools;
