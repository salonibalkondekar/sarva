import type { ReadyInfo } from '../ready.ts';
import { textFiles } from './text-count.ts';

const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: textFiles, icon });

const tools: Record<string, ReadyInfo> = {
  'remove-duplicate-lines': t('remove-duplicate-lines', 'Remove repeated lines from a list, keeping the first or last copy, or only the lines that appear once.', 'M8 6h13M8 12h13M8 18h6M3 6h.01M3 12h.01M17 18h4'),
  'sort-lines': t('sort-lines', 'Sort lines A to Z, Z to A, by number or by length, with 2 placed before 10 and optional duplicate removal.', 'M3 6h11M3 12h7M3 18h4M17 4v16M14 17l3 3 3-3'),
  'reverse-lines': t('reverse-lines', 'Turn a list upside down, or reverse the words or letters in each line.', 'M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3'),
  'shuffle-lines': t('shuffle-lines', 'Put lines in a fair random order, for draws, quizzes and test data. Shuffle again as often as you like.', 'M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5'),
  'remove-empty-lines': t('remove-empty-lines', 'Remove blank lines, keep at most one between paragraphs, or trim them only from the start and end.', 'M4 6h16M4 12h16M4 18h16'),
};

export default tools;
