import type { ReadyInfo } from '../ready.ts';
import { textFiles } from './text-count.ts';

const t = (impl: string, description: string, icon?: string, accepts = textFiles): ReadyInfo => ({ impl, description, accepts, icon });

const tools: Record<string, ReadyInfo> = {
  'text-cleaner': t('text-cleaner', 'Clean messy text in one go: HTML tags, invisible characters, extra spaces, broken lines, duplicate lines, emoji and more.', 'M3 21l9-9M12.2 6.2L17.8 12l3.2-3.2-5.8-5.6zM8 12l4 4'),
  'find-and-replace': t('find-and-replace', 'Find and replace text with several rules at once, whole words, case matching and regular expressions, with every match marked.', 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3'),
  'text-diff': t('text-diff', 'Compare two texts side by side or in one view, with changed words marked and a .diff file to save.', 'M12 3v18M5 8h4M7 6v4M15 16h4'),
  'trim-whitespace': t('trim-whitespace', 'Remove spaces and tabs from the start and end of every line, and empty lines from the top and bottom.', 'M4 6h16M8 12h8M4 18h16'),
  'remove-extra-spaces': t('remove-extra-spaces', 'Turn double spaces into single ones, remove spaces before commas and full stops, and tidy tabs and special spaces.', 'M3 12h4M17 12h4M10 8v8M14 8v8'),
  'strip-html-tags': t('strip-html-tags', 'Get the readable text out of HTML, keeping paragraphs, list bullets and, if you like, link addresses.', 'M16 18l6-6-6-6M8 6l-6 6 6 6M14 4l-4 16'),
  'smart-quotes-to-straight': t('smart-quotes-to-straight', 'Change curly quotes, long dashes and ellipses into plain keyboard characters, or the other way round.', 'M7 7h3v5c0 2-1 3-3 4M14 7h3v5c0 2-1 3-3 4'),
  'whitespace-visualizer': t('whitespace-visualizer', 'See every space, tab and line break, and find hidden characters like zero-width spaces that break code and forms.', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'),
  'line-numbers': t('line-numbers', 'Add line numbers in the style you need, or remove numbers from copied code and lists.', 'M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1'),
  'lorem-ipsum': t('lorem-ipsum', 'Make placeholder text: paragraphs, sentences, words or list items, as plain text, HTML or Markdown.', 'M4 6h16M4 10h16M4 14h10M4 18h12'),
  'slug-generator': t('slug-generator', 'Turn titles into clean web addresses: lowercase, accents removed, words joined with dashes. One title or a whole list.', 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'),
};

export default tools;
