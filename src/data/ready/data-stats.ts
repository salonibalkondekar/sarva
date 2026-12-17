import type { ReadyInfo } from '../ready.ts';

const nums = { mime: ['text/csv', 'text/plain', 'text/tab-separated-values'], ext: ['csv', 'tsv', 'txt'] };

const tools: Record<string, ReadyInfo> = {
  'statistics-calculator': { impl: 'statistics-calculator', description: 'Paste numbers or a CSV column and get every figure: average, median, mode, spread, quartiles, outliers, skew, with a histogram.', accepts: nums, icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  'standard-deviation-calculator': { impl: 'standard-deviation-calculator', description: 'Standard deviation and variance for a sample or a whole group, with every step of the working shown.', accepts: nums, icon: 'M3 20c4 0 5-14 9-14s5 14 9 14' },
  'percentile-calculator': { impl: 'percentile-calculator', description: 'Find any percentiles of your numbers the way Excel does, see where a value ranks, and view the spread as a box plot.', accepts: nums, icon: 'M4 12h4M16 12h4M8 7h8v10H8zM12 7v10' },
};

export default tools;
