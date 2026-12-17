import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const browser = 'M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01';
const keys = 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8';
const table = 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14';

const tools: Record<string, ReadyInfo> = {
  'user-agent-inspector': t('user-agent-inspector', 'Read a User-Agent string: browser, engine, system, device and processor, plus bots and command-line tools. Paste a log to count them all.', browser),
  'browser-info': t('browser-info', 'See what your browser tells websites: screen and window size, settings like dark mode, languages, time zone, hardware and which features work. Copy it as a report.', browser),
  'keyboard-inspector': t('keyboard-inspector', 'Press a key to see its key, code and keyCode, the shortcut name and a line of JavaScript that checks for it. Light up a keyboard to test every key.', keys),
  'ascii-table': t('ascii-table', 'All 128 ASCII codes in decimal, hex, octal and binary, with control codes explained, HTML entities and escapes. The upper half as Latin-1, Windows-1252 or Mac Roman.', table),
};

export default tools;
