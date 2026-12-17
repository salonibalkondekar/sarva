import type { ReadyInfo } from '../ready.ts';
import { textFiles } from './text-count.ts';
import { images } from './images-filters.ts';

const t = (impl: string, description: string, icon?: string, accepts: ReadyInfo['accepts'] = textFiles): ReadyInfo => ({ impl, description, accepts, icon });

const tools: Record<string, ReadyInfo> = {
  'extract-urls': t('extract-urls', 'Pull every web link out of any text, email or document, with repeats removed and a CSV to save.', 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'),
  'extract-emails': t('extract-emails', 'Find every email address in a text, remove repeats and group them by domain.', 'M4 6h16v12H4zM4 7l8 6 8-6'),
  'extract-hashtags': t('extract-hashtags', 'List the hashtags in a post or caption, in any language, with how often each one is used.', 'M4 9h16M4 15h16M10 3L8 21M16 3l-2 18'),
  'extract-mentions': t('extract-mentions', 'List every @mention in a text, leaving email addresses out.', 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1'),
  'extract-numbers': t('extract-numbers', 'Pull out every number, with thousands separators and decimals understood, plus the sum, average, smallest and largest.', 'M4 9h16M4 15h16M10 3L8 21M16 3l-2 18'),
  'extract-phone-numbers': t('extract-phone-numbers', 'Find phone numbers from any country, check that they are real and write them in one clean format.', 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z'),
  'image-to-text': t('image-to-text', 'Read the text in photos, scans and screenshots and copy it out. Runs on your device; pictures are never uploaded.', 'M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 9h8M8 12h8M8 15h5', images),
};

export default tools;
