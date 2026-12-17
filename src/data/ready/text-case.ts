import type { ReadyInfo } from '../ready.ts';
import { textFiles } from './text-count.ts';

const c = (description: string): ReadyInfo => ({ impl: 'case-converter', description, accepts: textFiles, icon: 'M3 18l4-12 4 12M4.5 14h5M14 12.5a3 3 0 1 1 6 0V18M20 15c-4 0-6 .5-6 2s1 1.5 2.5 1.5S20 17 20 15' });
const f = (description: string, impl = 'fancy-text-generator'): ReadyInfo => ({ impl, description, accepts: textFiles, icon: 'M12 3l2.4 5.6L20 9l-4.5 3.9L17 19l-5-3-5 3 1.5-6.1L4 9l5.6-.4z' });

const tools: Record<string, ReadyInfo> = {
  'case-converter': c('Change text to lowercase, UPPERCASE, Title Case, Sentence case, camelCase, snake_case and more, with every case shown at once.'),
  'camel-case': c('Turn words or phrases into camelCase names for code, one name per line.'),
  'pascal-case': c('Turn words or phrases into PascalCase names for classes and components, one name per line.'),
  'snake-case': c('Turn words or phrases into snake_case names for code and databases, one name per line.'),
  'kebab-case': c('Turn words or phrases into kebab-case for CSS classes, file names and web addresses.'),
  'constant-case': c('Turn words or phrases into CONSTANT_CASE names for settings and constants.'),
  'dot-case': c('Turn words or phrases into dot.case, as used for keys and settings.'),
  'path-case': c('Turn words or phrases into path/case for folder and route names.'),
  lowercase: c('Make any text lowercase in one click, in any language.'),
  uppercase: c('Make any text UPPERCASE in one click, in any language.'),
  'title-case': c('Capitalise titles and headings properly, with small words like "of" and "the" kept lowercase (Chicago, AP or APA).'),
  'sentence-case': c('Fix text typed in capitals: lowercase with a capital at the start of each sentence, keeping "I" and acronyms.'),
  'fancy-text-generator': f('Turn plain text into 30 fancy styles (bold, cursive, gothic, bubbles, upside down and more) to paste into bios and posts.'),
  'bold-text-generator': f('Make bold text you can paste where formatting is not allowed: social bios, posts, comments and names.'),
  'italic-text-generator': f('Make italic text you can paste anywhere, in serif and sans styles.'),
  'cursive-text-generator': f('Turn text into flowing cursive letters you can copy and paste into bios and posts.'),
  'strikethrough-text': f('Cross out, underline or overline text with lines that stay when you paste it anywhere.'),
  'upside-down-text': f('Flip text upside down, or write it backwards, and paste it anywhere.'),
  'small-caps-text': f('Write in small capital letters, or tiny raised letters, that you can paste anywhere.'),
  'bubble-text': f('Put letters in bubbles and squares, light or dark, to paste into posts and names.'),
  'fancy-text-to-plain-text': f('Turn fancy Unicode text back into plain letters: bold, cursive, bubbles, small caps and upside-down text.', 'fancy-to-plain-text'),
};

export default tools;
