// Calendar dates, weeks, durations and time zones.
// Calendar maths uses plain day numbers (no clock), so daylight saving can never shift a date by one.

export interface Ymd {
  y: number;
  m: number; // 1–12
  d: number;
}

export const DAY = 86_400_000;
export const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** Day number: days since 1970-01-01. Works for years 1–9999 (and beyond). */
export function dayNum({ y, m, d }: Ymd): number {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return Math.round(t.getTime() / DAY);
}

export function fromDayNum(n: number): Ymd {
  const t = new Date(n * DAY);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (y: number, m: number) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
/** 0 = Sunday … 6 = Saturday. */
export const weekday = (a: Ymd) => (((dayNum(a) + 4) % 7) + 7) % 7;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12-14" → Ymd. Strict: the date must exist. */
export function readYmd(s: string): Ymd | undefined {
  const m = /^\s*([+-]?\d{4,6})-(\d{1,2})-(\d{1,2})\s*$/.exec(s);
  if (!m) return undefined;
  const a = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  if (a.m < 1 || a.m > 12 || a.d < 1 || a.d > daysInMonth(a.y, a.m)) return undefined;
  return a;
}

export const ymdStr = ({ y, m, d }: Ymd) => `${y < 0 ? '-' : ''}${pad(y, 4)}-${pad(m)}-${pad(d)}`;

/** Today's date where the reader is (or in another zone). */
export function today(zone?: string): Ymd {
  if (zone) {
    const p = zoneParts(zone, Date.now());
    return { y: p.y, m: p.m, d: p.d };
  }
  const t = new Date();
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
}

/** Add months, keeping the day but clamping to the month's end (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(a: Ymd, n: number): Ymd {
  const total = a.y * 12 + (a.m - 1) + n;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  return { y, m, d: Math.min(a.d, daysInMonth(y, m)) };
}

export function addDays(a: Ymd, n: number): Ymd {
  return fromDayNum(dayNum(a) + n);
}

/** Years, months then days, the way people count ages and anniversaries. */
export function diffYmd(a: Ymd, b: Ymd): { years: number; months: number; days: number; sign: 1 | -1 } {
  let sign: 1 | -1 = 1;
  if (dayNum(b) < dayNum(a)) {
    [a, b] = [b, a];
    sign = -1;
  }
  const B = dayNum(b);
  let months = (b.y - a.y) * 12 + (b.m - a.m);
  while (months > 0 && dayNum(addMonths(a, months)) > B) months--;
  while (dayNum(addMonths(a, months + 1)) <= B) months++;
  const days = B - dayNum(addMonths(a, months));
  return { years: Math.floor(months / 12), months: months % 12, days, sign };
}

export const dayOfYear = (a: Ymd) => dayNum(a) - dayNum({ y: a.y, m: 1, d: 1 }) + 1;

/** ISO 8601 week: weeks start on Monday, week 1 holds the year's first Thursday. */
export function isoWeek(a: Ymd): { year: number; week: number; day: number } {
  const day = weekday(a) || 7;
  const thursday = fromDayNum(dayNum(a) + 4 - day);
  const week = Math.floor((dayOfYear(thursday) - 1) / 7) + 1;
  return { year: thursday.y, week, day };
}

/** Monday of an ISO week. */
export function isoWeekStart(year: number, week: number): Ymd {
  const jan4 = { y: year, m: 1, d: 4 };
  const monday1 = dayNum(jan4) - ((weekday(jan4) || 7) - 1);
  return fromDayNum(monday1 + (week - 1) * 7);
}

export const weeksInYear = (y: number) => isoWeek({ y, m: 12, d: 28 }).week;

/** Week number with Sunday starts, week 1 holding 1 January (US calendars). */
export function sundayWeek(a: Ymd): number {
  return Math.floor((dayOfYear(a) - 1 + weekday({ y: a.y, m: 1, d: 1 })) / 7) + 1;
}

export const quarter = (a: Ymd) => Math.floor((a.m - 1) / 3) + 1;

// ── Working days ──

/** Count days from a to b that aren't weekend days or holidays. Both ends optional. */
export function countWorkdays(a: Ymd, b: Ymd, weekend: number[], holidays: Set<number>, includeStart: boolean, includeEnd: boolean) {
  let A = dayNum(a);
  let B = dayNum(b);
  const sign = B < A ? -1 : 1;
  if (sign < 0) [A, B] = [B, A];
  const from = includeStart || sign < 0 ? A : A + 1;
  const to = includeEnd || sign < 0 ? B : B - 1;
  // Fewer-than-whole ends when counting backwards are already handled by swapping: keep it simple and symmetric.
  const off = new Set(weekend);
  let work = 0;
  let weekendDays = 0;
  let holidayDays = 0;
  for (let n = from; n <= to; n++) {
    const wd = (((n + 4) % 7) + 7) % 7;
    if (off.has(wd)) weekendDays++;
    else if (holidays.has(n)) holidayDays++;
    else work++;
  }
  return { work, weekendDays, holidayDays, total: Math.max(0, to - from + 1), sign };
}

/** Move n working days on (or back, when n < 0). Start day itself isn't counted. */
export function addWorkdays(a: Ymd, n: number, weekend: number[], holidays: Set<number>): Ymd | undefined {
  if (weekend.length >= 7) return undefined;
  const off = new Set(weekend);
  let d = dayNum(a);
  const step = n < 0 ? -1 : 1;
  let left = Math.abs(n);
  while (left > 0) {
    d += step;
    const wd = (((d + 4) % 7) + 7) % 7;
    if (!off.has(wd) && !holidays.has(d)) left--;
  }
  return fromDayNum(d);
}

/** Holiday list: one date per line or comma, as 2026-12-25 or 25/12/2026 (day first). Bad lines are reported. */
export function readHolidays(text: string): { days: Set<number>; bad: string[] } {
  const days = new Set<number>();
  const bad: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const t = raw.replace(/#.*$/, '').trim();
    if (!t) continue;
    const word = t.match(/^(\S+)/)![1];
    let a = readYmd(word);
    const dm = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(word);
    if (!a && dm) {
      const c = { y: Number(dm[3]), m: Number(dm[2]), d: Number(dm[1]) };
      if (c.m >= 1 && c.m <= 12 && c.d >= 1 && c.d <= daysInMonth(c.y, c.m)) a = c;
    }
    if (a) days.add(dayNum(a));
    else bad.push(t);
  }
  return { days, bad };
}

// ── Durations (in seconds) ──

const UNIT: Record<string, number> = {
  w: 604800, wk: 604800, wks: 604800, week: 604800, weeks: 604800,
  d: 86400, day: 86400, days: 86400,
  h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600,
  m: 60, min: 60, mins: 60, minute: 60, minutes: 60,
  s: 1, sec: 1, secs: 1, second: 1, seconds: 1,
  ms: 0.001,
};

/**
 * "1:30" (h:mm), "1:30:15", "-0:45", "2h 30m", "1.5 hours", "1d 4h", "PT1H30M", or a plain number in `plain` units.
 */
export function readDuration(text: string, plain: 'h' | 'm' | 's' = 'm'): number | undefined {
  let t = text.trim().toLowerCase().replace(/−/g, '-');
  if (!t) return undefined;
  let sign = 1;
  if (/^[-+]/.test(t)) {
    if (t[0] === '-') sign = -1;
    t = t.slice(1).trim();
  }
  const iso = /^p(?:(\d+(?:[.,]\d+)?)w)?(?:(\d+(?:[.,]\d+)?)d)?(?:t(?:(\d+(?:[.,]\d+)?)h)?(?:(\d+(?:[.,]\d+)?)m)?(?:(\d+(?:[.,]\d+)?)s)?)?$/.exec(t);
  if (iso && t !== 'p' && t !== 'pt') {
    const n = (i: number) => Number((iso[i] ?? '0').replace(',', '.'));
    return sign * (n(1) * 604800 + n(2) * 86400 + n(3) * 3600 + n(4) * 60 + n(5));
  }
  const clock = /^(?:(\d+)[d.]\s*)?(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(t);
  if (clock) {
    const [, d, h, m, s] = clock;
    if (Number(m) >= 60 || (s && Number(s) >= 60)) return undefined;
    return sign * (Number(d ?? 0) * 86400 + Number(h) * 3600 + Number(m) * 60 + Number(s ?? 0));
  }
  if (/^\d*\.?\d+$/.test(t)) return sign * Number(t) * (plain === 'h' ? 3600 : plain === 'm' ? 60 : 1);
  const re = /(\d*\.?\d+)\s*([a-z]+)\s*(?:and\s*|,\s*)?/gy;
  let total = 0;
  let used = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const u = UNIT[m[2]];
    if (u === undefined) return undefined;
    total += Number(m[1]) * u;
    used = re.lastIndex;
  }
  if (used !== t.length || used === 0) return undefined;
  return sign * total;
}

const tidySec = (s: number) => Math.round(s * 1000) / 1000;

/** 1:05:09 (hours can pass 24). */
export function clock(sec: number, seconds = true): string {
  const neg = sec < 0;
  let s = Math.abs(tidySec(sec));
  if (!seconds) s = Math.round(s / 60) * 60;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const ss = Number.isInteger(r) ? pad(r) : pad(Math.floor(r)) + (r % 1).toFixed(3).slice(1).replace(/0+$/, '');
  return `${neg ? '−' : ''}${h}:${pad(m)}${seconds ? `:${ss}` : ''}`;
}

/** 1 day 3 hours 46 minutes, or 1d 3h 46m when short. Zero parts are left out. */
export function spell(sec: number, short = false, withWeeks = false): string {
  const neg = sec < 0;
  let s = Math.round(Math.abs(sec));
  const parts: string[] = [];
  const units: [number, string, string][] = [
    ...(withWeeks ? ([[604800, 'week', 'w']] as [number, string, string][]) : []),
    [86400, 'day', 'd'],
    [3600, 'hour', 'h'],
    [60, 'minute', 'm'],
    [1, 'second', 's'],
  ];
  for (const [u, name, ab] of units) {
    const n = Math.floor(s / u);
    s -= n * u;
    if (n) parts.push(short ? `${n.toLocaleString('en')}${ab}` : `${n.toLocaleString('en')} ${name}${n === 1 ? '' : 's'}`);
  }
  if (!parts.length) parts.push(short ? '0s' : '0 seconds');
  return (neg ? '−' : '') + parts.join(short ? ' ' : ', ');
}

/** ISO 8601 duration, e.g. P1DT3H46M40S (a day here is 24 hours). */
export function isoDuration(sec: number): string {
  const neg = sec < 0;
  let s = Math.abs(tidySec(sec));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s = tidySec(s - m * 60);
  const time = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${s}S` : ''}`;
  const out = `P${d ? `${d}D` : ''}${time ? `T${time}` : ''}`;
  return (neg ? '-' : '') + (out === 'P' ? 'PT0S' : out);
}

// ── Time zones ──

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function partsFmt(zone: string) {
  let f = fmtCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', era: 'short' });
    fmtCache.set(zone, f);
  }
  return f;
}

export interface Parts extends Ymd {
  h: number;
  mi: number;
  s: number;
}

/** Wall-clock date and time in a zone at an instant. */
export function zoneParts(zone: string, ms: number): Parts {
  const out: Record<string, string> = {};
  for (const p of partsFmt(zone).formatToParts(new Date(ms))) out[p.type] = p.value;
  let y = Number(out.year);
  if (/^b/i.test(out.era ?? '')) y = 1 - y;
  return { y, m: Number(out.month), d: Number(out.day), h: Number(out.hour) % 24, mi: Number(out.minute), s: Number(out.second) };
}

const wallMs = (p: Parts) => dayNum(p) * DAY + p.h * 3600000 + p.mi * 60000 + p.s * 1000;

/** Minutes ahead of UTC. */
export function offsetMin(zone: string, ms: number): number {
  const whole = Math.floor(ms / 1000) * 1000;
  return Math.round((wallMs(zoneParts(zone, whole)) - whole) / 60000);
}

/**
 * The instant a wall-clock time happens in a zone.
 * 'gap': that time is skipped when clocks go forward (we move it on by the jump).
 * 'twice': it happens twice when clocks go back (ms is the first, later the second).
 */
export function fromZoned(p: Parts, zone: string): { ms: number; status: 'ok' | 'gap' | 'twice'; later?: number } {
  const local = wallMs(p);
  const offs = [...new Set([offsetMin(zone, local - DAY), offsetMin(zone, local), offsetMin(zone, local + DAY)])];
  const hits = [...new Set(offs.map((o) => local - o * 60000).filter((t) => offsetMin(zone, t) * 60000 === local - t))].sort((x, y) => x - y);
  if (hits.length >= 2) return { ms: hits[0], status: 'twice', later: hits[hits.length - 1] };
  if (hits.length === 1) return { ms: hits[0], status: 'ok' };
  return { ms: local - offsetMin(zone, local - DAY) * 60000, status: 'gap' };
}

/** "UTC+5:30", "UTC−8", "UTC". */
export function fmtOffset(min: number): string {
  if (min === 0) return 'UTC';
  const a = Math.abs(min);
  return `UTC${min < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${pad(a % 60)}` : ''}`;
}

/** Difference between two offsets, as "+5:30 h" or "same time". */
export function fmtGap(min: number): string {
  if (min === 0) return 'same time';
  const a = Math.abs(min);
  return `${min < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${pad(a % 60)}` : ''} h`;
}

export function localZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function zoneName(zone: string, ms: number, style: 'short' | 'long' = 'long', locale = 'en-GB'): string {
  try {
    const p = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: style }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName');
    return p?.value ?? zone;
  } catch {
    return zone;
  }
}

// Old names some browsers still hand out, mapped to today's.
const RENAMED: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
};

export const tidyZone = (z: string) => RENAMED[z] ?? z;

export function isZone(z: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

let zoneList: string[] | undefined;
export function allZones(): string[] {
  if (zoneList) return zoneList;
  let list: string[] = [];
  try {
    list = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone');
  } catch {
    /* older browsers: the extra list below */
  }
  const set = new Set(list.map(tidyZone));
  for (const z of Object.values(EXTRA)) set.add(z);
  set.add('UTC');
  zoneList = [...set].filter(isZone).sort();
  return zoneList;
}

/** City name from a zone id: "America/New_York" → "New York". */
export function cityOf(zone: string): string {
  if (zone === 'UTC') return 'UTC';
  const z = tidyZone(zone);
  return z.slice(z.lastIndexOf('/') + 1).replace(/_/g, ' ');
}

/** Places people search for that aren't in a zone id. */
export const EXTRA: Record<string, string> = {
  india: 'Asia/Kolkata', ist: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', delhi: 'Asia/Kolkata', 'new delhi': 'Asia/Kolkata', bengaluru: 'Asia/Kolkata', bangalore: 'Asia/Kolkata', chennai: 'Asia/Kolkata', hyderabad: 'Asia/Kolkata', pune: 'Asia/Kolkata',
  uk: 'Europe/London', britain: 'Europe/London', england: 'Europe/London', gmt: 'Europe/London', bst: 'Europe/London', manchester: 'Europe/London', edinburgh: 'Europe/London',
  usa: 'America/New_York', 'east coast': 'America/New_York', est: 'America/New_York', edt: 'America/New_York', eastern: 'America/New_York', boston: 'America/New_York', washington: 'America/New_York', miami: 'America/New_York',
  'west coast': 'America/Los_Angeles', pst: 'America/Los_Angeles', pdt: 'America/Los_Angeles', pacific: 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', seattle: 'America/Los_Angeles', 'silicon valley': 'America/Los_Angeles',
  cst: 'America/Chicago', central: 'America/Chicago', dallas: 'America/Chicago', houston: 'America/Chicago', mst: 'America/Denver', mountain: 'America/Denver',
  uae: 'Asia/Dubai', 'abu dhabi': 'Asia/Dubai', gst: 'Asia/Dubai', sharjah: 'Asia/Dubai',
  china: 'Asia/Shanghai', beijing: 'Asia/Shanghai', japan: 'Asia/Tokyo', jst: 'Asia/Tokyo', osaka: 'Asia/Tokyo', korea: 'Asia/Seoul', germany: 'Europe/Berlin', france: 'Europe/Paris', cet: 'Europe/Paris', cest: 'Europe/Paris', spain: 'Europe/Madrid', italy: 'Europe/Rome', netherlands: 'Europe/Amsterdam', ireland: 'Europe/Dublin',
  australia: 'Australia/Sydney', aest: 'Australia/Sydney', canberra: 'Australia/Sydney', 'new zealand': 'Pacific/Auckland', wellington: 'Pacific/Auckland', canada: 'America/Toronto', ottawa: 'America/Toronto', brazil: 'America/Sao_Paulo', 'sao paulo': 'America/Sao_Paulo', mexico: 'America/Mexico_City',
  pakistan: 'Asia/Karachi', karachi: 'Asia/Karachi', lahore: 'Asia/Karachi', islamabad: 'Asia/Karachi', bangladesh: 'Asia/Dhaka', nepal: 'Asia/Kathmandu', 'sri lanka': 'Asia/Colombo', colombo: 'Asia/Colombo',
  'saudi arabia': 'Asia/Riyadh', qatar: 'Asia/Qatar', doha: 'Asia/Qatar', kuwait: 'Asia/Kuwait', oman: 'Asia/Muscat', bahrain: 'Asia/Bahrain', israel: 'Asia/Jerusalem', 'tel aviv': 'Asia/Jerusalem', turkey: 'Europe/Istanbul', egypt: 'Africa/Cairo', kenya: 'Africa/Nairobi', nigeria: 'Africa/Lagos', 'south africa': 'Africa/Johannesburg', 'cape town': 'Africa/Johannesburg',
  singapore: 'Asia/Singapore', sgt: 'Asia/Singapore', malaysia: 'Asia/Kuala_Lumpur', indonesia: 'Asia/Jakarta', thailand: 'Asia/Bangkok', vietnam: 'Asia/Ho_Chi_Minh', hanoi: 'Asia/Ho_Chi_Minh', philippines: 'Asia/Manila', 'hong kong': 'Asia/Hong_Kong', taiwan: 'Asia/Taipei', russia: 'Europe/Moscow', ukraine: 'Europe/Kyiv',
  utc: 'UTC', 'z': 'UTC', zulu: 'UTC', 'universal': 'UTC',
};

export interface ZoneHit {
  zone: string;
  city: string;
  why?: string;
}

/** Search zones by city, region, country, abbreviation or long name. */
export function findZones(q: string, ms = Date.now(), limit = 8): ZoneHit[] {
  const t = q.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!t) return [];
  const hits: (ZoneHit & { score: number })[] = [];
  const seen = new Set<string>();
  const add = (zone: string, score: number, why?: string) => {
    if (seen.has(zone)) return;
    seen.add(zone);
    hits.push({ zone, city: cityOf(zone), why, score });
  };
  for (const [k, z] of Object.entries(EXTRA)) {
    if (k === t) add(z, 0, k.length <= 4 ? k.toUpperCase() : k.replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  for (const [k, z] of Object.entries(EXTRA)) {
    if (k.startsWith(t) && t.length >= 2) add(z, 2, k.length <= 4 ? k.toUpperCase() : k.replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  for (const z of allZones()) {
    const city = cityOf(z).toLowerCase();
    const id = z.toLowerCase().replace(/_/g, ' ');
    if (city === t) add(z, 0);
    else if (city.startsWith(t)) add(z, 1);
    else if (id.includes(t)) add(z, 3);
  }
  if (hits.length < limit && t.length >= 3) {
    for (const z of allZones()) {
      if (seen.has(z)) continue;
      const long = zoneName(z, ms, 'long').toLowerCase();
      if (long.includes(t)) add(z, 4, zoneName(z, ms, 'long'));
      if (hits.length >= limit * 2) break;
    }
  }
  return hits.sort((a, b) => a.score - b.score || a.city.localeCompare(b.city)).slice(0, limit);
}

// ── Reading dates people type ──

export interface Instant {
  ms: number;
  /** What we understood the text as. */
  kind: string;
  /** The text named its own offset or zone (Z, +05:30, GMT). */
  fixed: boolean;
  /** A wall time that is skipped or repeated at a clock change. */
  status?: 'gap' | 'twice';
  /** Fraction of a millisecond the text carried (micro/nanoseconds). */
  extra?: string;
}

/** Unix time of any common size: seconds, milliseconds, microseconds or nanoseconds. */
export function readUnix(text: string, unit: 'auto' | 's' | 'ms' | 'us' | 'ns' = 'auto'): { ms: number; unit: 's' | 'ms' | 'us' | 'ns' } | undefined {
  const t = text.trim().replace(/[,_\s]/g, '').replace(/−/g, '-');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  const n = Number(t);
  const digits = t.replace(/^-/, '').split('.')[0].length;
  const u = unit !== 'auto' ? unit : digits <= 11 ? 's' : digits <= 14 ? 'ms' : digits <= 17 ? 'us' : 'ns';
  const ms = u === 's' ? n * 1000 : u === 'ms' ? n : u === 'us' ? n / 1000 : n / 1e6;
  if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) return undefined;
  return { ms, unit: u };
}

const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

function readOffset(z: string | undefined): number | undefined {
  if (!z) return undefined;
  if (/^(z|utc|gmt)$/i.test(z)) return 0;
  const m = /^(?:utc|gmt)?\s*([+-−])(\d{1,2})(?::?(\d{2}))?$/i.exec(z);
  if (!m) return undefined;
  return (m[1] === '+' ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/**
 * Read a date and time typed in almost any common way. Times without their own offset are taken in `zone`.
 * ISO 8601 (extended, basic, week and ordinal dates), RFC 2822, 14/12/2026 (dayFirst) or 12/14/2026, "14 Dec 2026 3pm", Unix numbers.
 */
export function readInstant(text: string, zone: string, dayFirst = true): Instant | undefined {
  const t = text.trim().replace(/\s+/g, ' ');
  if (!t) return undefined;
  const at = (p: Parts, off: number | undefined, kind: string, frac?: string): Instant | undefined => {
    if (p.m < 1 || p.m > 12 || p.d < 1 || p.d > daysInMonth(p.y, p.m) || p.h > 24 || p.mi > 59 || p.s > 60) return undefined;
    if (p.h === 24) {
      if (p.mi || p.s) return undefined;
      const n = addDays(p, 1);
      p = { ...n, h: 0, mi: 0, s: 0 };
    }
    const s = Math.min(p.s, 59);
    const fracMs = frac ? Number(`0.${frac}`) * 1000 : 0;
    const extra = frac && frac.length > 3 ? frac.slice(3) : undefined;
    if (off !== undefined) return { ms: wallMs({ ...p, s }) - off * 60000 + Math.floor(fracMs), kind, fixed: true, extra };
    const r = fromZoned({ ...p, s }, zone);
    return { ms: r.ms + Math.floor(fracMs), kind, fixed: false, status: r.status === 'ok' ? undefined : r.status, extra };
  };

  const unix = readUnix(t);
  if (unix && !/^\d{8}$/.test(t)) return { ms: unix.ms, kind: `Unix time in ${unix.unit === 's' ? 'seconds' : unix.unit === 'ms' ? 'milliseconds' : unix.unit === 'us' ? 'microseconds' : 'nanoseconds'}`, fixed: true };

  const timeRe = String.raw`(\d{2})(?::?(\d{2})(?::?(\d{2})(?:[.,](\d+))?)?)?`;
  const zoneRe = String.raw`\s?(Z|[+-−]\d{2}(?::?\d{2})?)?`;
  // Extended or basic calendar date.
  let m = new RegExp(String.raw`^([+-]\d{6}|\d{4})-?(\d{2})-?(\d{2})(?:[T ]${timeRe})?${zoneRe}$`, 'i').exec(t);
  if (m && !(m[2] && !m[3])) {
    const [, y, mo, d, h, mi, s, f, z] = m;
    const off = readOffset(z);
    if (z && off === undefined) return undefined;
    return at({ y: Number(y), m: Number(mo), d: Number(d), h: Number(h ?? 0), mi: Number(mi ?? 0), s: Number(s ?? 0) }, off, h ? 'ISO 8601 date and time' : 'ISO 8601 date', f);
  }
  // Week date: 2026-W51-1, 2026W511, 2026-W51.
  m = new RegExp(String.raw`^(\d{4})-?W(\d{2})(?:-?([1-7]))?(?:[T ]${timeRe})?${zoneRe}$`, 'i').exec(t);
  if (m) {
    const [, y, w, d, h, mi, s, f, z] = m;
    if (Number(w) < 1 || Number(w) > weeksInYear(Number(y))) return undefined;
    const day = addDays(isoWeekStart(Number(y), Number(w)), Number(d ?? 1) - 1);
    return at({ ...day, h: Number(h ?? 0), mi: Number(mi ?? 0), s: Number(s ?? 0) }, readOffset(z), 'ISO 8601 week date', f);
  }
  // Ordinal date: 2026-348.
  m = new RegExp(String.raw`^(\d{4})-?(\d{3})(?:[T ]${timeRe})?${zoneRe}$`, 'i').exec(t);
  if (m) {
    const [, y, n, h, mi, s, f, z] = m;
    if (Number(n) < 1 || Number(n) > (isLeap(Number(y)) ? 366 : 365)) return undefined;
    const day = addDays({ y: Number(y), m: 1, d: 1 }, Number(n) - 1);
    return at({ ...day, h: Number(h ?? 0), mi: Number(mi ?? 0), s: Number(s ?? 0) }, readOffset(z), 'ISO 8601 ordinal date', f);
  }

  // Everything else: pull out the time, then the date words.
  let rest = t.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s*/i, '');
  let h = 0, mi = 0, s = 0, frac: string | undefined, off: number | undefined, hadTime = false;
  const tm = /(?:^|[\sT,])(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?\s*(am|pm|a\.m\.|p\.m\.)?(?:\s*(z|utc|gmt|[+-−]\d{2}:?\d{2}|(?:utc|gmt)\s?[+-−]\d{1,2}(?::?\d{2})?))?\s*$/i.exec(rest)
    ?? /(?:^|\s)(\d{1,2})()()()\s*(am|pm|a\.m\.|p\.m\.)(?:\s*(z|utc|gmt|[+-−]\d{2}:?\d{2}))?\s*$/i.exec(rest);
  if (tm) {
    hadTime = true;
    h = Number(tm[1]);
    mi = Number(tm[2] || 0);
    s = Number(tm[3] || 0);
    frac = tm[4] || undefined;
    const ap = tm[5]?.toLowerCase().replace(/\./g, '');
    if (ap) {
      if (h < 1 || h > 12) return undefined;
      h = (h % 12) + (ap === 'pm' ? 12 : 0);
    }
    if (tm[6]) {
      off = readOffset(tm[6].replace(/\s/g, ''));
      if (off === undefined) return undefined;
    }
    rest = rest.slice(0, tm.index).replace(/[\s,T]+$/, '');
  }
  if (!rest) return undefined;
  let y: number, mo: number, d: number;
  const num = /^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})$/.exec(rest);
  const words = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{2,4})$/i.exec(rest);
  const wordsUS = /^([a-z]{3,9})\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?,?[\s-]+(\d{2,4})$/i.exec(rest);
  if (num) {
    const [a, b, c] = [num[1], num[2], num[3]].map(Number);
    if (num[1].length === 4) [y, mo, d] = [a, b, c];
    else {
      y = num[3].length === 2 ? 2000 + c - (2000 + c > new Date().getFullYear() + 50 ? 100 : 0) : c;
      [d, mo] = dayFirst ? [a, b] : [b, a];
    }
  } else if (words || wordsUS) {
    const w = (words ?? wordsUS)!;
    const name = (words ? w[2] : w[1]).toLowerCase();
    const mon = MON[name.slice(0, 3)];
    if (!mon || !MONTHS[mon - 1].toLowerCase().startsWith(name.replace(/^sept$/, 'sep'))) return undefined;
    mo = mon;
    d = Number(words ? w[1] : w[2]);
    const yy = w[3];
    y = yy.length === 2 ? 2000 + Number(yy) : Number(yy);
  } else {
    const p = Date.parse(t);
    if (Number.isNaN(p)) return undefined;
    return { ms: p, kind: 'Text date', fixed: true };
  }
  const kind = num ? (num[1].length === 4 ? 'Year-month-day' : dayFirst ? 'Day/month/year' : 'Month/day/year') : 'Written date';
  return at({ y, m: mo, d, h, mi, s }, off, hadTime ? `${kind} with time` : kind, frac);
}

// ── Showing instants ──

export function isoUtc(ms: number, withMs = 'auto' as 'auto' | boolean): string {
  const s = new Date(ms).toISOString();
  return withMs === true || (withMs === 'auto' && ms % 1000 !== 0) ? s : s.replace(/\.\d{3}Z$/, 'Z');
}

/** ISO 8601 with the zone's own offset: 2026-12-14T16:00:00+05:30. */
export function isoIn(zone: string, ms: number, withMs = 'auto' as 'auto' | boolean): string {
  const p = zoneParts(zone, ms);
  const off = offsetMin(zone, ms);
  const frac = ((ms % 1000) + 1000) % 1000;
  const a = Math.abs(off);
  const tz = off === 0 ? 'Z' : `${off < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
  return `${ymdStr(p)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}${withMs === true || (withMs === 'auto' && frac) ? `.${pad(frac, 3)}` : ''}${tz}`;
}

/** "Monday, 14 December 2026 at 16:00:00" in the reader's language. */
export function longDate(ms: number, zone: string, locale?: string, time = true): string {
  return new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : {}) }).format(new Date(ms));
}

export function dateWords(a: Ymd, locale?: string, withDay = true): string {
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...(withDay ? { weekday: 'long' } : {}), year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(dayNum(a) * DAY));
}

export function shortDate(a: Ymd, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(dayNum(a) * DAY));
}

/** "3 days ago", "in 2 hours". `numeric: 'auto'` allows "yesterday". */
export function relative(ms: number, now: number, locale = 'en', numeric: 'auto' | 'always' = 'always', style: 'long' | 'short' | 'narrow' = 'long'): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric, style });
  const diff = (ms - now) / 1000;
  const a = Math.abs(diff);
  const pick: [number, Intl.RelativeTimeFormatUnit][] = [
    [45, 'second'],
    [45 * 60, 'minute'],
    [22 * 3600, 'hour'],
    [26 * 86400, 'day'],
    [320 * 86400, 'month'],
    [Infinity, 'year'],
  ];
  const size: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629746, year: 31556952 };
  const unit = pick.find(([lim]) => a < lim)![1];
  if (unit === 'day' && a >= 7 * 86400 && a < 26 * 86400) return rtf.format(Math.round(diff / size.week), 'week');
  return rtf.format(Math.round(diff / size[unit]), unit);
}

/** "+0530" style offset (RFC 2822), or "+05:30" with a colon. */
export function offsetText(min: number, colon = false): string {
  const a = Math.abs(min);
  return `${min < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}${colon ? ':' : ''}${pad(a % 60)}`;
}

/** Email-style date: "Mon, 14 Dec 2026 16:00:00 +0530". */
export function rfc2822(ms: number, zone: string): string {
  const p = zoneParts(zone, ms);
  return `${WEEKDAYS[weekday(p)].slice(0, 3)}, ${p.d} ${MONTHS[p.m - 1].slice(0, 3)} ${p.y} ${pad(p.h)}:${pad(p.mi)}:${pad(p.s)} ${offsetText(offsetMin(zone, ms))}`;
}

export const PATTERN_TOKENS = /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DDDD|DDD|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|SSS|A|a|ZZ|Z|WW|W|X|x|Q/g;

/**
 * Format with a pattern: YYYY MM DD HH mm ss, MMM/MMMM month names, ddd/dddd day names, hh + A for 12-hour,
 * Z (+05:30) or ZZ (+0530), DDD day of year, W ISO week, Q quarter, X Unix seconds, x milliseconds, [text] as is.
 */
export function formatPattern(ms: number, zone: string, pattern: string, locale?: string): string {
  const p = zoneParts(zone, ms);
  const off = offsetMin(zone, ms);
  const name = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: zone, ...opts }).format(new Date(ms));
  const doy = dayOfYear(p);
  const frac = ((Math.floor(ms) % 1000) + 1000) % 1000;
  return pattern.replace(PATTERN_TOKENS, (t, lit: string | undefined) => {
    if (lit !== undefined) return lit;
    switch (t) {
      case 'YYYY': return String(p.y).padStart(4, '0');
      case 'YY': return pad(((p.y % 100) + 100) % 100);
      case 'MMMM': return name({ month: 'long' });
      case 'MMM': return name({ month: 'short' });
      case 'MM': return pad(p.m);
      case 'M': return String(p.m);
      case 'DDDD': return pad(doy, 3);
      case 'DDD': return String(doy);
      case 'DD': return pad(p.d);
      case 'D': return String(p.d);
      case 'dddd': return name({ weekday: 'long' });
      case 'ddd': return name({ weekday: 'short' });
      case 'HH': return pad(p.h);
      case 'H': return String(p.h);
      case 'hh': return pad(p.h % 12 || 12);
      case 'h': return String(p.h % 12 || 12);
      case 'mm': return pad(p.mi);
      case 'm': return String(p.mi);
      case 'ss': return pad(p.s);
      case 's': return String(p.s);
      case 'SSS': return pad(frac, 3);
      case 'A': return p.h < 12 ? 'AM' : 'PM';
      case 'a': return p.h < 12 ? 'am' : 'pm';
      case 'Z': return offsetText(off, true);
      case 'ZZ': return offsetText(off);
      case 'WW': return pad(isoWeek(p).week);
      case 'W': return String(isoWeek(p).week);
      case 'Q': return String(quarter(p));
      case 'X': return String(Math.floor(ms / 1000));
      case 'x': return String(Math.floor(ms));
      default: return t;
    }
  });
}
