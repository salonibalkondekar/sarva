import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const steps = 'M4 20h4M4 20V8M10 20v-6M10 14h4M16 20V4M16 4h4';
const pair = 'M4 19L8.5 5h1L14 19M6 14h6M15 19c0-3 1.5-5 3.5-5S22 16 22 19M22 14v5';
const aa = 'M3 18L7.5 6h1L13 18M5 14h6M16 12.5a3 3 0 1 1 0 5.5 3 3 0 0 1 0-5.5zM19 12v6';
const resp = 'M3 5h12v9H3zM7 18h4M18 9h3v10h-3z';

const tools: Record<string, ReadyInfo> = {
  'type-scale': t('type-scale', 'Build a type scale from a base size and a ratio, fixed or growing with the screen, and copy it as CSS variables, Tailwind, SCSS or JSON.', steps),
  'font-pairing': t('font-pairing', 'Try heading and body fonts together on an article, a landing page or a card. Start from good pairs or pick any two, then copy the code.', pair),
  'font-preview': t('font-preview', 'See your own words in many fonts at once, or one font in every size and weight with all its letters. Try your own font files too.', aa),
  'responsive-font-calculator': t('responsive-font-calculator', 'Set a font size for each screen width and get one smooth clamp() or media queries, with a zoom check and letters per line.', resp),
};

export default tools;
