import type { ReadyInfo } from '../ready.ts';

const json = { mime: ['application/json', 'text/plain'], ext: ['json', 'jsonl', 'ndjson', 'geojson', 'txt'] };
const csv = { mime: ['text/csv', 'text/tab-separated-values', 'text/plain'], ext: ['csv', 'tsv', 'txt'] };
const braces = 'M8 4H6a2 2 0 00-2 2v4l-2 2 2 2v4a2 2 0 002 2h2M16 4h2a2 2 0 012 2v4l2 2-2 2v4a2 2 0 01-2 2h-2';

const tools: Record<string, ReadyInfo> = {
  'json-studio': { impl: 'json-studio', description: 'Edit JSON with a live tree beside it: check it as you type, mend mistakes, format, minify, sort keys and pick out values by path.', accepts: json, icon: braces },
  'json-formatter': { impl: 'json-formatter', description: 'Make JSON readable with the indent you like, or minify it. Big numbers stay exact, and comments or trailing commas get mended.', accepts: json, icon: 'M4 6h16M8 10h12M8 14h12M4 18h16' },
  'json-validator': { impl: 'json-validator', description: 'Check JSON and see each mistake in plain words with its line and column. Repeated keys and numbers too big to read exactly are flagged.', accepts: json, icon: 'M5 12l5 5L20 7' },
  'json-viewer': { impl: 'json-viewer', description: 'Explore JSON as a folding tree. Search keys and values, and copy any value or its path. Fast on big files.', accepts: json, icon: 'M4 5h6M7 5v14h5M12 12h6M12 19h6' },
  'json-schema-generator': { impl: 'json-schema-generator', description: 'Turn example JSON into a JSON Schema, with required keys, formats like dates and emails, and allowed values.', accepts: json, icon: braces },
  'json-diff': { impl: 'json-diff', description: 'Compare two JSON files by meaning, not by line: see what was added, removed or changed, match list items by id, and save a JSON Patch.', accepts: json, icon: 'M9 4v16M15 4v16M4 9h5M15 15h5' },
  'csv-to-json': { impl: 'csv-to-json', description: 'Turn CSV into JSON objects, lists or JSON Lines, with real numbers, true and false, and nested keys from dotted headings.', accepts: csv, icon: braces },
  'json-to-csv': { impl: 'json-to-csv', description: 'Turn JSON into CSV, with nested data in its own columns. Finds the table inside wrappers like {"data": [...]}.', accepts: json, icon: 'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16' },
};

export default tools;
