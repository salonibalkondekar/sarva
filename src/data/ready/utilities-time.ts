import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const clockIcon = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2';
const cal = 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4';
const globe = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18';

const tools: Record<string, ReadyInfo> = {
  'unix-timestamp': t('unix-timestamp', 'Turn Unix timestamps into dates and back. Seconds, milliseconds, micro- or nanoseconds are spotted for you, and the current time ticks along.', 'M4 7h16M4 12h10M4 17h6M17 14v3l2 1'),
  'time-calculator': t('time-calculator', 'Add up hours and minutes like a timesheet, add time to a clock, or find the time between two clock times less a break.', clockIcon),
  'date-difference': t('date-difference', 'Years, months and days between two dates, with total days, weeks, weekdays and hours.', cal),
  'time-zone-converter': t('time-zone-converter', 'Change a date and time in any row and see it in every other place, with daylight saving handled.', globe),
  'world-clock': t('world-clock', 'Live clocks for the places you choose, and an hour-by-hour planner that shows when working hours overlap.', globe),
  'week-number': t('week-number', 'ISO and US week numbers for any date, the dates of any week, and every week of the year as a list.', cal),
  'iso-8601-formatter': t('iso-8601-formatter', 'Read a date written almost any way and get it in ISO 8601, RFC 3339, RFC 2822, Unix time or your own pattern.', 'M4 6h16v14H4zM4 10h16M8 14h3M13 14h3M8 17h3'),
  'relative-time': t('relative-time', '“In 3 days” or “2 hours ago” for any date, live against now, in a dozen languages.', 'M12 21a9 9 0 1 0-9-9M3 12l3-3M3 12l3 3M12 7v5h4'),
  'duration-calculator': t('duration-calculator', 'The exact time between two moments, or any duration in days, hours, minutes, seconds and ISO 8601.', 'M7 3h10M7 21h10M8 3c0 6 8 6 8 9s-8 3-8 9M16 3c0 6-8 6-8 9s8 3 8 9'),
  'working-days-calculator': t('working-days-calculator', 'Count working days between dates, or add working days to a date. Choose your days off and add holidays.', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14l2 2 4-4'),
  'add-days': t('add-days', 'Add or subtract days, weeks, months or years from a date, with month ends handled properly.', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 13v5M9.5 15.5h5'),
  'age-calculator': t('age-calculator', 'Exact age in years, months and days, the next birthday, and milestones like 10,000 days old.', 'M12 3v3M9 6h6M5 21v-8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8M3 21h18M5 15c2 1.5 4 1.5 7 0s5-1.5 7 0'),
};

export default tools;
