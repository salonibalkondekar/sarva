import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const db = 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3';
const dice = 'M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01';

const tools: Record<string, ReadyInfo> = {
  'csv-to-sql-insert': t('csv-to-sql-insert', 'Turn CSV into INSERT statements for Postgres, MySQL, SQLite, SQL Server or Oracle, with a CREATE TABLE whose types are worked out from your data.', db),
  'json-to-sql-insert': t('json-to-sql-insert', 'Turn a JSON list of records into INSERT statements, keeping nested objects as JSON columns or flattening them. Five databases, upserts included.', db),
  'sql-insert-generator': t('sql-insert-generator', 'Type or paste rows into a grid and get INSERT statements and a matching CREATE TABLE. Paste straight from a spreadsheet.', db),
  'sql-in-clause-generator': t('sql-in-clause-generator', 'Turn a list of IDs or emails into WHERE id IN (…), quoted properly, repeats dropped, and split into 1000s for Oracle.', db),
  'mock-data-generator': t('mock-data', 'Make realistic test data: names, emails, addresses, companies, dates and 40 more kinds, as JSON, CSV or SQL. Same seed, same data.', dice),
  'mock-json-generator': t('mock-data', 'Make a JSON list of fake records with the fields you choose, nested where names have dots. Up to 100,000 rows.', dice),
  'mock-csv-generator': t('mock-data', 'Make a CSV file of fake rows for testing imports and spreadsheets: people, places, money, dates and more.', dice),
};

export default tools;
