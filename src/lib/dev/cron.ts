// Cron expressions: reading them, saying them in words, and listing the next times they run.
import { daysInMonth, fromZoned, weekday, zoneParts, type Ymd } from '../calc/dates.ts';

export type FieldId = 'second' | 'minute' | 'hour' | 'dom' | 'month' | 'dow' | 'year';

interface Spec {
  id: FieldId;
  label: string;
  min: number;
  max: number;
  names?: string[];
}

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const MONTH_WORDS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAY_WORDS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const SPECS: Record<FieldId, Spec> = {
  second: { id: 'second', label: 'Second', min: 0, max: 59 },
  minute: { id: 'minute', label: 'Minute', min: 0, max: 59 },
  hour: { id: 'hour', label: 'Hour', min: 0, max: 23 },
  dom: { id: 'dom', label: 'Day of month', min: 1, max: 31 },
  month: { id: 'month', label: 'Month', min: 1, max: 12, names: MONTH_NAMES },
  dow: { id: 'dow', label: 'Day of week', min: 0, max: 7, names: DAY_NAMES },
  year: { id: 'year', label: 'Year', min: 1970, max: 2199 },
};

export const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

/** One comma-separated piece of a field. */
type Item =
  | { kind: 'all' }
  | { kind: 'range'; from: number; to: number; step: number; star: boolean }
  | { kind: 'last'; offset: number } // L or L-3 (day of month)
  | { kind: 'weekdayNear'; day: number } // 15W
  | { kind: 'lastWeekday' } // LW
  | { kind: 'lastDow'; dow: number } // 5L
  | { kind: 'nthDow'; dow: number; nth: number }; // 1#2

export interface Field {
  spec: Spec;
  raw: string;
  items: Item[];
  /** Matching plain values (ranges, lists, steps). */
  values: Set<number>;
  star: boolean;
}

export class CronError extends Error {
  constructor(
    message: string,
    public field?: FieldId,
  ) {
    super(message);
  }
}

function num(spec: Spec, t: string): number {
  const up = t.toUpperCase();
  const named = spec.names?.indexOf(up.slice(0, 3)) ?? -1;
  if (spec.names && named >= 0 && /^[A-Z]+$/.test(up)) return named + spec.min;
  if (!/^\d+$/.test(t)) throw new CronError(`${spec.label}: “${t}” isn’t a number${spec.names ? ' or a name' : ''}.`, spec.id);
  const n = Number(t);
  if (n < spec.min || n > spec.max) throw new CronError(`${spec.label}: ${n} is outside ${spec.min}–${spec.max}.`, spec.id);
  return n;
}

function parseField(spec: Spec, raw: string): Field {
  const items: Item[] = [];
  const values = new Set<number>();
  const top = spec.id === 'dow' ? 6 : spec.max;
  const add = (n: number) => values.add(spec.id === 'dow' && n === 7 ? 0 : n);
  for (const part of raw.split(',')) {
    if (!part) throw new CronError(`${spec.label}: there’s an empty item between commas.`, spec.id);
    const P = part.toUpperCase();
    if (P === '*' || P === '?') {
      if (P === '?' && spec.id !== 'dom' && spec.id !== 'dow') throw new CronError(`${spec.label}: “?” only goes in the day fields.`, spec.id);
      items.push({ kind: 'all' });
      for (let n = spec.min; n <= top; n++) add(n);
      continue;
    }
    if (spec.id === 'dom') {
      let m = /^L(?:-(\d+))?$/.exec(P);
      if (m) {
        items.push({ kind: 'last', offset: Number(m[1] ?? 0) });
        continue;
      }
      if (P === 'LW') {
        items.push({ kind: 'lastWeekday' });
        continue;
      }
      m = /^(\d+)W$/.exec(P);
      if (m) {
        items.push({ kind: 'weekdayNear', day: num(spec, m[1]) });
        continue;
      }
    }
    if (spec.id === 'dow') {
      let m = /^([0-7]|[A-Z]{3})L$/.exec(P);
      if (m) {
        items.push({ kind: 'lastDow', dow: num(spec, m[1]) % 7 });
        continue;
      }
      m = /^([0-7]|[A-Z]{3})#([1-5])$/.exec(P);
      if (m) {
        items.push({ kind: 'nthDow', dow: num(spec, m[1]) % 7, nth: Number(m[2]) });
        continue;
      }
    }
    const m = /^(\*|[A-Z0-9]+)(?:-([A-Z0-9]+))?(?:\/(\d+))?$/.exec(P);
    if (!m) throw new CronError(`${spec.label}: can’t read “${part}”.`, spec.id);
    const star = m[1] === '*';
    const step = m[3] ? Number(m[3]) : 1;
    if (step < 1) throw new CronError(`${spec.label}: a step must be 1 or more.`, spec.id);
    const from = star ? spec.min : num(spec, m[1]);
    const to = star ? top : m[2] ? num(spec, m[2]) : m[3] ? top : from;
    items.push({ kind: 'range', from, to, step, star });
    if (from <= to) for (let n = from; n <= to; n += step) add(n);
    else {
      // A range that wraps around, like FRI-MON or 22-2.
      const span = spec.id === 'dow' ? 7 : spec.max - spec.min + 1;
      for (let k = 0, n = from; k <= (to - from + span) % span; k += step, n = from + k) add(((n - spec.min) % span) + spec.min);
    }
  }
  return { spec, raw, items, values, star: raw === '*' || raw === '?' };
}

export interface Cron {
  /** The expression as five, six or seven fields, after expanding a macro. */
  expr: string;
  fields: Field[];
  get: (id: FieldId) => Field | undefined;
  hasSeconds: boolean;
  command?: string;
  macro?: string;
}

const looksCron = (t: string) => /^[\d*?/,\-#LW]+$/i.test(t) || /^[A-Z]{3}([-,][A-Z]{3})*$/i.test(t);

/** Reads 5 fields (minute first), 6 (seconds first) or 7 (Quartz, with year). A crontab command after the fields is kept apart. */
export function parseCron(text: string): Cron {
  let t = text.trim().replace(/\s+/g, ' ');
  if (!t) throw new CronError('Type a cron expression, like */5 * * * *.');
  let macro: string | undefined;
  let command: string | undefined;
  const first = t.split(' ')[0].toLowerCase();
  if (first.startsWith('@')) {
    if (first === '@reboot') throw new CronError('@reboot runs once when the computer starts, not on a schedule.');
    if (!MACROS[first]) throw new CronError(`${first} isn’t a cron shortcut. Try @hourly, @daily, @weekly, @monthly or @yearly.`);
    macro = first;
    command = t.slice(first.length).trim() || undefined;
    t = MACROS[first];
  }
  let parts = t.split(' ');
  if (!macro && parts.length > 5) {
    // Everything after the schedule that isn't cron syntax is the command.
    let n = parts.length;
    for (let i = 5; i < Math.min(parts.length, 7); i++)
      if (!looksCron(parts[i])) {
        n = i;
        break;
      }
    if (n === parts.length && parts.length > 7) n = 5;
    if (n < parts.length) {
      command = parts.slice(n).join(' ');
      parts = parts.slice(0, n);
    }
  }
  if (parts.length < 5) throw new CronError(`A cron expression has 5 fields (minute hour day month weekday). This one has ${parts.length}.`);
  const ids: FieldId[] = parts.length === 5 ? ['minute', 'hour', 'dom', 'month', 'dow'] : parts.length === 6 ? ['second', 'minute', 'hour', 'dom', 'month', 'dow'] : ['second', 'minute', 'hour', 'dom', 'month', 'dow', 'year'];
  if (parts.length > 7) throw new CronError(`Too many fields: ${parts.length}. Cron uses 5, or 6–7 with seconds and year.`);
  const fields = parts.map((p, i) => parseField(SPECS[ids[i]], p));
  const by = new Map(fields.map((f) => [f.spec.id, f]));
  return { expr: parts.join(' '), fields, get: (id) => by.get(id), hasSeconds: parts.length >= 6, command, macro };
}

// ---- Matching days

function domHit(f: Field, y: number, m: number, d: number): boolean {
  const last = daysInMonth(y, m);
  for (const it of f.items) {
    if (it.kind === 'all') return true;
    if (it.kind === 'range' && f.values.has(d)) return true;
    if (it.kind === 'last' && d === last - it.offset) return true;
    if (it.kind === 'lastWeekday') {
      let k = last;
      while ([0, 6].includes(weekday({ y, m, d: k }))) k--;
      if (d === k) return true;
    }
    if (it.kind === 'weekdayNear') {
      const target = Math.min(it.day, last);
      const wd = weekday({ y, m, d: target });
      let k = target;
      if (wd === 6) k = target === 1 ? 3 : target - 1;
      else if (wd === 0) k = target === last ? target - 2 : target + 1;
      if (d === k) return true;
    }
  }
  return false;
}

function dowHit(f: Field, y: number, m: number, d: number): boolean {
  const wd = weekday({ y, m, d });
  for (const it of f.items) {
    if (it.kind === 'all') return true;
    if (it.kind === 'range' && f.values.has(wd)) return true;
    if (it.kind === 'lastDow' && wd === it.dow && d + 7 > daysInMonth(y, m)) return true;
    if (it.kind === 'nthDow' && wd === it.dow && Math.ceil(d / 7) === it.nth) return true;
  }
  return false;
}

export function dayMatches(c: Cron, a: Ymd): boolean {
  const month = c.get('month')!;
  const year = c.get('year');
  if (!month.values.has(a.m)) return false;
  if (year && !year.values.has(a.y)) return false;
  const dom = c.get('dom')!;
  const dow = c.get('dow')!;
  if (dom.star && dow.star) return true;
  if (dom.star) return dowHit(dow, a.y, a.m, a.d);
  if (dow.star) return domHit(dom, a.y, a.m, a.d);
  // Both set: classic cron runs on either, unless one of them starts with * (then both must hold).
  const both = dom.raw.startsWith('*') || dow.raw.startsWith('*');
  return both ? domHit(dom, a.y, a.m, a.d) && dowHit(dow, a.y, a.m, a.d) : domHit(dom, a.y, a.m, a.d) || dowHit(dow, a.y, a.m, a.d);
}

const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);

/** The next `count` run times after `from` (ms), in a time zone. Skipped wall-clock times (spring forward) are left out. */
export function nextRuns(c: Cron, from: number, zone: string, count = 10, maxDays = 366 * 30): { ms: number; note?: string }[] {
  const out: { ms: number; note?: string }[] = [];
  const secs = c.hasSeconds ? sorted(c.get('second')!.values) : [0];
  const mins = sorted(c.get('minute')!.values);
  const hours = sorted(c.get('hour')!.values);
  const start = zoneParts(zone, from);
  let day: Ymd = { y: start.y, m: start.m, d: start.d };
  const seen = new Set<number>();
  for (let i = 0; i < maxDays && out.length < count; i++) {
    if (dayMatches(c, day)) {
      for (const h of hours)
        for (const mi of mins)
          for (const s of secs) {
            const r = fromZoned({ ...day, h, mi, s }, zone);
            if (r.status === 'gap' || r.ms <= from || seen.has(r.ms)) continue;
            seen.add(r.ms);
            out.push({ ms: r.ms, note: r.status === 'twice' ? 'clocks go back: runs at the first of the two' : undefined });
            if (out.length >= count) return out;
          }
    }
    const last = daysInMonth(day.y, day.m);
    day = day.d < last ? { ...day, d: day.d + 1 } : day.m < 12 ? { y: day.y, m: day.m + 1, d: 1 } : { y: day.y + 1, m: 1, d: 1 };
    if (day.y > 2199) break;
  }
  return out;
}

// ---- Words

const pad = (n: number) => String(n).padStart(2, '0');
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth'];
function and(list: string[]): string {
  return list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}
const nameOf = (id: FieldId, n: number) => (id === 'month' ? MONTH_WORDS[n - 1] : id === 'dow' ? DAY_WORDS[n % 7] : id === 'hour' ? `${pad(n)}:00` : String(n));

/** One field's items in words, e.g. "every 15 minutes", "Monday to Friday", "1 and 15". */
export function fieldWords(f: Field): string {
  const id = f.spec.id;
  const unit = { second: 'second', minute: 'minute', hour: 'hour', dom: 'day', month: 'month', dow: 'day', year: 'year' }[id];
  const parts = f.items.map((it): string => {
    switch (it.kind) {
      case 'all':
        return `every ${unit}`;
      case 'last':
        return it.offset ? `${it.offset} day${it.offset > 1 ? 's' : ''} before the last day` : 'the last day';
      case 'lastWeekday':
        return 'the last weekday';
      case 'weekdayNear':
        return `the weekday nearest the ${ord(it.day)}`;
      case 'lastDow':
        return `the last ${DAY_WORDS[it.dow]}`;
      case 'nthDow':
        return `the ${NTH[it.nth]} ${DAY_WORDS[it.dow]}`;
      case 'range': {
        const top = id === 'dow' ? 6 : f.spec.max;
        const timeUnit = id === 'second' || id === 'minute' || id === 'hour';
        const every = it.step === 1 ? `every ${unit}` : timeUnit ? `every ${it.step} ${unit}s` : `every ${it.step === 2 ? 'other' : ord(it.step)} ${unit}`;
        if (it.from === it.to) return nameOf(id, it.from);
        if (id === 'dow' && it.step > 1) {
          const days: string[] = [];
          for (let n = it.from; n <= it.to; n += it.step) days.push(DAY_WORDS[n % 7]);
          return and(days);
        }
        if (it.star || (it.from === f.spec.min && it.to === top)) return every;
        const a = nameOf(id, it.from);
        const b = nameOf(id, it.to);
        return it.step === 1 ? `${a} to ${b}` : `${every} from ${a} to ${b}`;
      }
    }
  });
  return and(parts);
}

const simple = (f: Field) => f.items.every((it) => it.kind === 'range' && it.from === it.to);
const stepOnly = (f: Field) => (f.items.length === 1 && f.items[0].kind === 'range' && f.items[0].star && f.items[0].step > 1 ? f.items[0].step : 0);

function timeWords(c: Cron): string {
  const S = c.hasSeconds ? c.get('second')! : undefined;
  const M = c.get('minute')!;
  const H = c.get('hour')!;
  const secZero = !S || (simple(S) && S.values.size === 1 && S.values.has(0));
  const secPart = S && !secZero ? (S.star ? 'every second' : stepOnly(S) ? `every ${stepOnly(S)} seconds` : simple(S) ? `at second ${and(sorted(S.values).map(String))}` : `at seconds ${fieldWords(S)}`) : '';
  const secSuffix = S && simple(S) && S.values.size === 1 ? `:${pad([...S.values][0])}` : '';
  if (simple(M) && simple(H) && M.values.size * H.values.size <= 8 && (secZero || (S && simple(S) && S.values.size === 1))) {
    const times = sorted(H.values).flatMap((h) => sorted(M.values).map((m) => `${pad(h)}:${pad(m)}${secSuffix && !secZero ? secSuffix : ''}`));
    return `at ${and(times)}`;
  }
  const mOne = simple(M) && M.values.size === 1 ? [...M.values][0] : undefined;
  const hRange = H.items.length === 1 && H.items[0].kind === 'range' && !H.items[0].star && H.items[0].from !== H.items[0].to ? H.items[0] : undefined;
  const past = (m: number) => (m === 0 ? 'on the hour' : `at ${m} minute${m === 1 ? '' : 's'} past`);
  let minute: string;
  let hour = '';
  if (mOne !== undefined && H.star) minute = mOne === 0 ? 'every hour, on the hour' : `at ${mOne} minute${mOne === 1 ? '' : 's'} past every hour`;
  else if (mOne !== undefined && stepOnly(H)) minute = `every ${stepOnly(H)} hours, ${past(mOne)}`;
  else if (mOne !== undefined && hRange && hRange.step > 1) minute = `every ${hRange.step} hours from ${pad(hRange.from)}:00 to ${pad(hRange.to)}:00, ${past(mOne)}`;
  else {
    if (M.star) minute = secPart ? '' : 'every minute';
    else if (stepOnly(M)) minute = `every ${stepOnly(M)} minutes`;
    else if (simple(M)) minute = `at ${M.values.size === 1 ? 'minute' : 'minutes'} ${and(sorted(M.values).map(String))}`;
    else minute = `at minutes ${fieldWords(M)}`;
    if (H.star) hour = M.star || stepOnly(M) ? '' : 'past every hour';
    else if (stepOnly(H)) hour = `every ${stepOnly(H)} hours`;
    else if (hRange && hRange.step === 1) hour = `from ${pad(hRange.from)}:00 to ${pad(hRange.to)}:59`;
    else if (simple(H)) hour = `during the ${and(sorted(H.values).map((h) => `${pad(h)}:00`))} hour${H.values.size > 1 ? 's' : ''}`;
    else hour = `in hours ${fieldWords(H)}`;
  }
  return [secPart, minute, hour].filter(Boolean).join(', ');
}

const domPhrase = (w: string) => (/^(every|\d+ days? before)/.test(w) ? w : /^the /.test(w) ? `on ${w}` : `on days ${w}`) + ' of the month';

function dayWords(c: Cron): string {
  const dom = c.get('dom')!;
  const dow = c.get('dow')!;
  const month = c.get('month')!;
  const year = c.get('year');
  const bits: string[] = [];
  const domPlain = dom.items.every((i) => i.kind === 'range') && simple(dom);
  const days = sorted(dom.values).map(String);
  if (domPlain && dow.star && simple(month) && month.values.size === 1) {
    bits.push(`on ${and(days)} ${MONTH_WORDS[[...month.values][0] - 1]}`);
    if (year && !year.star) bits.push(`in ${fieldWords(year)}`);
    return bits.join(', ');
  }
  const domText = dom.star ? '' : domPlain ? `on day${days.length > 1 ? 's' : ''} ${and(days)} of the month` : domPhrase(fieldWords(dom));
  const dowList = fieldWords(dow);
  const dowText = dow.star ? '' : dow.items.some((i) => i.kind === 'lastDow' || i.kind === 'nthDow') ? `on ${dowList} of the month` : `on ${dowList}`;
  if (domText && dowText) bits.push(dom.raw.startsWith('*') || dow.raw.startsWith('*') ? `${domText}, if it is also ${dowList}` : `${domText}, and also ${dowText.replace(/^on /, 'on every ')}`);
  else if (domText) bits.push(domText);
  else if (dowText) bits.push(dowText);
  if (!month.star) bits.push(stepOnly(month) ? `every ${stepOnly(month) === 2 ? 'other' : ord(stepOnly(month))} month` : `in ${fieldWords(month)}`);
  if (year && !year.star) bits.push(`in ${fieldWords(year)}`);
  return bits.join(', ');
}

/** The whole schedule as a sentence. */
export function describe(c: Cron): string {
  const t = timeWords(c);
  const d = dayWords(c);
  const s = d ? `${t}, ${d}` : t;
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}

export function fieldSpecs(c: Cron): Spec[] {
  return c.fields.map((f) => f.spec);
}
