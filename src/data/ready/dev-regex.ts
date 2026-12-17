import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const rx = 'M17 3v10M12.7 5.5l8.6 5M12.7 10.5l8.6-5M4 16h5v5H4z';

const tools: Record<string, ReadyInfo> = {
  'regex-tester': t('regex-tester', 'Try a regular expression on your text: matches marked, every group in a table, replace with $1, and the pattern explained piece by piece.', rx),
  'regex-patterns': t('regex-patterns', '39 ready patterns (email, URL, IP, dates, UUID, GSTIN, PAN, postcodes…) with examples, written for JavaScript, Python, PHP, Go or Java.', rx),
  'regex-escape': t('regex-escape', 'Escape text so a regex matches it exactly, for JavaScript, Python, grep or Java strings; or take the escapes off.', 'M9 7 5 12l4 5M15 7l4 5-4 5'),
  'regex-splitter': t('regex-splitter', 'Split text wherever a regex matches, keeping or dropping the separators, as lines or a JSON list.', 'M12 3v18M5 8l-3 4 3 4M19 8l3 4-3 4'),
  'regex-match-extractor': t('regex-match-extractor', 'Pull every match out of text: whole matches or one group, different ones only, as lines, CSV or JSON; groups as columns.', 'M4 6h16M4 12h10M4 18h6M17 15l3 3-3 3'),
  'diff-checker': t('text-diff', 'Compare two versions of code or text side by side, with changed words marked, spacing ignored if you like, and a .diff to copy.', 'M12 3v18M5 8h4M7 6v4M15 16h4'),
};

export default tools;
