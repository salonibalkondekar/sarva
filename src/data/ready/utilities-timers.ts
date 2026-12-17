import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const timer = 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M10 2h4';

const tools: Record<string, ReadyInfo> = {
  countdown: t('countdown', 'Count down the days, hours and minutes to any date: birthdays, festivals, launches. Keep several at once.', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 13v3l2 1'),
  'countdown-timer': t('countdown', 'A timer with quick presets, a soft chime at the end and the time in the tab title. Keeps going if you reload.', timer),
  stopwatch: t('stopwatch', 'A stopwatch to the hundredth of a second, with laps, fastest and slowest lap, and keyboard shortcuts.', timer),
  'pomodoro-timer': t('pomodoro-timer', 'Focus and break sessions with a long break every few rounds, a chime, and a count of today’s sessions.', 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 5c0-2 2-3 3-3M12 9v4h3'),
};

export default tools;
