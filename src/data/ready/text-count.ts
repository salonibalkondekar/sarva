import type { ReadyInfo } from '../ready.ts';

export const textFiles = { mime: ['text/plain', 'text/markdown', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ext: ['txt', 'md', 'docx'] };

const t = (impl: string, description: string, icon?: string): ReadyInfo => ({ impl, description, accepts: textFiles, icon });

const tools: Record<string, ReadyInfo> = {
  'word-counter': t('word-counter', 'Count words, characters, sentences and paragraphs as you type, with reading time, a word goal and your most used words.', 'M4 6h16M4 12h10M4 18h7M17 15l2 2 3-4'),
  'text-analyzer': t('text-analyzer', 'A full report on any text: counts, reading and speaking time, six readability scores, word lengths and most used words.', 'M4 19V9M10 19V5M16 19v-7M22 19H2'),
  'character-counter': t('character-counter', 'Count characters with and without spaces, letters, digits and bytes, and check limits for posts, text messages and page titles.', 'M4 7V5h16v2M9 20h6M12 5v15'),
  'sentence-counter': t('sentence-counter', 'Count sentences, see each one with its length and spot sentences that run too long.', 'M4 6h16M4 12h16M4 18h9'),
  'paragraph-counter': t('paragraph-counter', 'Count paragraphs and see the words and sentences in each one.', 'M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13'),
  'line-counter': t('line-counter', 'Count lines, empty lines and different lines, find the longest line and every line that repeats.', 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'),
  'reading-time': t('reading-time', 'Work out how long a text takes to read or say aloud, at your own speed, with a ready "min read" badge.', 'M12 7v5l3 3M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'),
  'duplicate-word-finder': t('duplicate-word-finder', 'Find words you use too often and doubled words like "the the", marked right in your text.', 'M8 8h12v12H8zM4 16V4h12'),
  'repeated-phrase-finder': t('repeated-phrase-finder', 'Find phrases of two to eight words that you repeat, marked in your text so you can vary them.', 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3'),
};

export default tools;
