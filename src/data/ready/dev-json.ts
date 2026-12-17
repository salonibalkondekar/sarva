import type { ReadyInfo } from '../ready.ts';

const json = { ext: ['json', 'jsonl'], mime: ['application/json'] };
const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon, accepts: json });
const braces = 'M8 4H7a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h1M16 4h1a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-1';

const tools: Record<string, ReadyInfo> = {
  'json-minifier': t('json-minifier', 'Squeeze JSON onto one line and see how much smaller it got. Big numbers stay exact; comments and trailing commas are mended.', braces),
  'json-sort-keys': t('json-sort-keys', 'Sort every key A to Z (or Z to A) at every depth, with item2 before item10. Lists of plain values too if you like.', 'M4 6h8M4 12h6M4 18h4M17 5v14M14 16l3 3 3-3'),
  'json-flatten': t('json-flatten', 'Turn nested JSON into one level of "user.address.city" keys, with dots, slashes or a[0] for lists.', 'M4 6h16M4 12h16M4 18h16'),
  'json-unflatten': t('json-flatten', 'Turn "user.address.city" keys back into nested JSON; number keys become lists.', 'M4 6h16M8 12h12M12 18h8'),
  'json-escape': t('json-escape', 'Put text or JSON inside a JSON string: quotes, line breaks and backslashes escaped.', 'M9 7 5 12l4 5M15 7l4 5-4 5'),
  'json-unescape': t('json-escape', 'Turn an escaped JSON string back into plain text or JSON, even when it was escaped twice.', 'M9 7 5 12l4 5M15 7l4 5-4 5'),
  'jsonpath-tester': t('jsonpath-tester', 'Try JSONPath on your JSON and see every match with its path: filters, slices, .. and functions included.', 'M11 11a4 4 0 1 0 0 .01M14 14l6 6'),
  'json-to-typescript': t('json-to-typescript', 'TypeScript interfaces or Zod schemas from sample JSON: optional keys, unions and shared shapes worked out.', 'M4 4h16v16H4zM9 10h4M11 10v7M15 13.5c0-1 2.5-1 2.5 0s-2.5 1-2.5 2.5 2.5 1 2.5 0'),
};

export default tools;
