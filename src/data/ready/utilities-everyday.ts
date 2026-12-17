import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const dice = 'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01';
const screen = 'M3 5h18v12H3zM8 21h8M12 17v4';

const tools: Record<string, ReadyInfo> = {
  'random-number-generator': t('random-number-generator', 'Fair random numbers in any range: one or thousands, with or without repeats, decimals, and a seed to repeat a draw.', dice),
  'random-color-generator': t('random-color-generator', 'Random colours: pastel, vivid, dark, greys or a matching set. Keep the ones you like, copy as HEX, RGB, HSL or CSS.', 'M12 21a9 9 0 1 1 9-9c0 2-2 3-4 3h-2a2 2 0 0 0-1 3.7A1.5 1.5 0 0 1 12 21zM7.5 11h.01M10 7.5h.01M15 7.5h.01'),
  'random-name-generator': t('random-name-generator', 'Made-up names from India, the UK and US, Spain or Japan, plus usernames and team names.', 'M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'),
  'random-picker': t('random-picker', 'Pick a winner from a list, split people into fair teams, or shuffle the order. Nobody wins twice if you like.', 'M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3M18 4l2 3-2 3M18 14l2 3-2 3'),
  'dice-roller': t('dice-roller', 'Roll any dice, like 2d6+3 or d20, or flip coins. Every roll is fair and the totals are added up.', dice),
  'aspect-ratio-calculator': t('aspect-ratio-calculator', 'The ratio of any width and height, the nearest standard like 16:9, and new sizes that keep the shape.', 'M4 6h16v12H4zM8 10v4M16 10v4'),
  'dpi-calculator': t('dpi-calculator', 'How big a picture prints at a given DPI, the pixels you need for a print size, and the pixel density of any screen.', 'M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z'),
  'resolution-calculator': t('resolution-calculator', 'Fit a picture inside or across a box, scale by percent, turn megapixels into width and height, and common screen sizes.', screen),
  'bmi-calculator': t('bmi-calculator', 'Body mass index in metric or feet and stone, with WHO or Asian cut-offs and your healthy weight range.', 'M5 20h14M7 20l1-9h8l1 9M12 11V7M9.5 4.5l2.5 2.5 2.5-2.5'),
  'calorie-calculator': t('calorie-calculator', 'Calories a day to keep, lose or gain weight, from your age, size and activity (Mifflin–St Jeor or Katch–McArdle).', 'M12 21c-4 0-7-3-7-7 0-4 4-6 4-10 2 1 3 3 3 5 1-1 2-2 2-4 3 2 5 5 5 9 0 4-3 7-7 7z'),
  'fuel-cost-calculator': t('fuel-cost-calculator', 'What a trip costs in fuel: km per litre, L/100 km or mpg, return trips, and the share for each person.', 'M4 20V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M3 20h12M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M7 8h4'),
  'electricity-cost-calculator': t('electricity-cost-calculator', 'What your appliances cost to run a day, a month and a year, from their watts, hours and your price per unit.', 'M13 3L5 14h6l-1 7 8-11h-6z'),
  'running-pace-calculator': t('running-pace-calculator', 'Pace, finish time or distance for a run, with even splits and estimated times for 5K to marathon.', 'M13 4a1.5 1.5 0 1 0 0 .01M7 21l3-6 3 2v4M10 15l1-5 4 3h3M8 10l3-1'),
};

export default tools;
