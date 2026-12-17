// Calculators & Utilities: date and time. The browser is pinned to Kolkata, en-GB, and the clock to
// Monday 14 December 2026, 16:00 IST (10:30 UTC), so every answer here is fixed.
import { start, BASE, check, finish, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start({ context: { timezoneId: 'Asia/Kolkata', locale: 'en-GB' } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });
const NOW = Date.UTC(2026, 11, 14, 10, 30);
await page.clock.setFixedTime(new Date(NOW));
const main = () => page.locator('section[aria-label="Calculator"]');
const panel = () => page.locator('aside[aria-label]');
const shot = (n) => page.screenshot({ path: out(`util-${n}.png`) });
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const seg = (legend, label, scope = page) => scope.locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${esc(label)}$`) }).click();
const field = (label) => main().getByLabel(label, { exact: true });
const fill = async (loc, v) => {
  await loc.fill(String(v));
  await page.waitForTimeout(120);
};
const txt = async (sel) => ((await page.locator(sel).first().textContent()) ?? '').trim();
const answer = () => txt('[data-answer] [data-value]');
const sub = () => txt('[data-answer] [data-sub]');
const stat = (key) => txt(`[data-stat="${key}"] [data-value]`);
const row = (key) => txt(`[data-row="${key}"] dd`);
const crow = (key) => txt(`[data-row="${key}"] [data-v]`);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:')).forEach((k) => localStorage.removeItem(k)));
  await page.evaluate(() => localStorage.setItem('sarva:calc:currency', JSON.stringify('INR')));
  await page.reload();
  await page.waitForSelector('section[aria-label="Calculator"]');
  await page.waitForTimeout(300);
};

// ── Unix timestamp ──
await open('unix-timestamp');
const ts = field('Timestamp or date');
check((await ts.inputValue()) === '1797244200', 'unix: starts at the current time');
check((await answer()) === 'Monday, 14 December 2026 at 16:00:00' && (await crow('iso-utc')) === '2026-12-14T10:30:00Z' && (await crow('iso-zone')) === '2026-12-14T16:00:00+05:30', 'unix: seconds → date in your zone and UTC', await answer());
await fill(ts, '1797244200000');
check((await txt('[data-answer] h2')) === 'Unix time in milliseconds' && (await crow('iso-utc')) === '2026-12-14T10:30:00Z', 'unix: milliseconds spotted');
await fill(ts, '1797244200000000');
check((await txt('[data-answer] h2')) === 'Unix time in microseconds', 'unix: microseconds spotted');
await fill(ts, '2026-12-14 16:00');
check((await answer()) === '1797244200', 'unix: a date gives the timestamp');
await fill(ts, '14/12/2026 4:00 pm');
check((await answer()) === '1797244200', 'unix: 14/12/2026 4:00 pm read day first');
await seg('Dates like', 'Month first', panel());
await fill(ts, '12/14/2026 16:00');
check((await answer()) === '1797244200', 'unix: month-first dates');
await seg('Show times in', 'UTC', panel());
await fill(ts, '2026-12-14 10:30');
check((await answer()) === '1797244200', 'unix: dates read in UTC when chosen');
await fill(ts, '2147483648');
check((await page.locator('[data-note]').count()) === 1 && /2038/.test(await txt('[data-note]')), 'unix: warns past the 2038 limit');
await fill(ts, '-86400');
check((await crow('iso-utc')) === '1969-12-31T00:00:00Z', 'unix: negative timestamps');
await fill(ts, 'hello');
check((await main().getByRole('alert').count()) === 1, 'unix: unreadable text explained');
await main().getByRole('button', { name: 'Now', exact: true }).click();
check((await ts.inputValue()) === '1797244200', 'unix: Now button');
await page.locator('[data-row="iso-utc"]').getByRole('button').click();
check((await clip()) === '2026-12-14T10:30:00Z', 'unix: copy one format');
check((await crow('now-s')) === '1797244200', 'unix: live clock in seconds');
await shot('unix');

// ── Time calculator ──
await open('time-calculator');
check((await answer()) === '4:50' && (await row('minutes')) === '290 min', 'time calc: 1:45 + 2:30 + 0:50 − 0:15 = 4:50');
await fill(field('Pay per hour (optional)'), 600);
check((await row('pay')) === '₹2,900.00', 'time calc: pay at ₹600 an hour');
await fill(field('Times, one per line'), '90\n30\n1h 15m\nPT45M');
check((await answer()) === '4:00', 'time calc: minutes, 1h 15m and ISO durations together');
await seg('Plain numbers are', 'Hours', panel());
await fill(field('Times, one per line'), '1.5\n0.5');
check((await answer()) === '2:00', 'time calc: plain numbers as hours');
await fill(field('Times, one per line'), '1:30\nlunch');
check((await main().getByRole('alert').textContent()).includes('lunch'), 'time calc: says which line it can’t read');
await seg('Do', 'Clock ± time');
await fill(field('Start time'), '22:30');
await fill(field('How long'), '2h 45m');
check((await answer()) === '01:15' && (await sub()).startsWith('next day'), 'time calc: 22:30 + 2h 45m = 01:15 next day', await sub());
await seg('Clock', '12-hour', panel());
check((await answer()) === '1:15 am', 'time calc: 12-hour clock');
await seg('Clock', '24-hour', panel());
await seg('Then', 'Take away');
await fill(field('Start time'), '09:30');
await fill(field('How long'), '23:00');
check((await answer()) === '10:30' && (await sub()).startsWith('day before'), 'time calc: 09:30 − 23 h = 10:30 the day before');
await seg('Do', 'Between times');
await fill(field('From'), '22:00');
await fill(field('To'), '06:30');
await fill(field('Break'), 30);
check((await answer()) === '8:00' && (await sub()).includes('past midnight'), 'time calc: overnight shift less a break', await answer());

// ── Date difference ──
await open('date-difference');
await fill(field('From'), '1990-05-20');
await fill(field('To'), '2026-12-14');
check((await answer()) === '36 years, 6 months, 24 days' && (await stat('days')) === '13,357', 'date diff: 20 May 1990 → 14 Dec 2026', await answer());
check((await stat('weeks')) === '1,908 w 1 d' && (await stat('months')) === '438 m 24 d', 'date diff: weeks and months');
await panel().getByLabel('Count the end date too').check();
check((await stat('days')) === '13,358', 'date diff: counting the end date adds a day');
await panel().getByLabel('Count the end date too').uncheck();
await fill(field('From'), '2024-01-31');
await fill(field('To'), '2024-02-29');
check((await answer()) === '1 month', 'date diff: 31 Jan → 29 Feb is one month', await answer());
await fill(field('From'), '2026-12-25');
await fill(field('To'), '2026-12-14');
check((await txt('[data-answer] h2')).includes('before') && (await stat('days')) === '11', 'date diff: To before From');

// ── Age ──
await open('age-calculator');
await fill(field('Date of birth'), '2000-02-29');
check((await answer()) === '26 years, 9 months, 15 days' && (await page.locator('[data-note]').count()) === 1, 'age: leap-day birthday', await answer());
check((await stat('next')) === 'in 76 days' && (await txt('[data-stat="next"] span:last-child')).startsWith('Turns 27'), 'age: next birthday on 28 Feb 2027', await stat('next'));
await fill(field('Date of birth'), '1990-12-14');
check((await stat('next')) === 'Today!' && (await answer()) === '36 years', 'age: birthday today');
await fill(field('Age on'), '1980-01-01');
check((await main().getByRole('alert').count()) === 1, 'age: date before birth explained');
await page.reload();
await page.waitForTimeout(400);
check((await field('Date of birth').inputValue()) === '1990-12-14', 'age: birth date remembered');

// ── Week number ──
await open('week-number');
check((await answer()) === 'Week 51' && (await stat('us')) === '51' && (await stat('doy')) === '348 of 365', 'week: 14 Dec 2026 is week 51, day 348');
await fill(field('Date'), '2021-01-03');
check((await answer()) === 'Week 53' && (await sub()).includes('2020-W53-7') && (await sub()).includes('2020’s week'), 'week: 3 Jan 2021 belongs to 2020', await sub());
await fill(field('Find week: year'), 2026);
await fill(field('Week number'), 1);
check((await row('find')) === 'Mon, 29 Dec 2025 – Sun, 4 Jan 2026', 'week: week 1 of 2026 starts in 2025', await row('find'));
check((await page.locator('[data-schedule] tbody tr').count()) === 53, 'week: 2026 has 53 weeks listed');
await fill(field('Week number'), 54);
check((await main().getByRole('alert').count()) === 1, 'week: week 54 rejected');

// ── ISO 8601 ──
await open('iso-8601-formatter');
const iso = field('Date and time');
await fill(iso, '2026-12-14T16:00:00+05:30');
check((await crow('utc')) === '2026-12-14T10:30:00Z' && (await crow('week')) === '2026-W51-1' && (await crow('ordinal')) === '2026-348' && (await crow('basic')) === '20261214T103000Z', 'iso: UTC, week, ordinal and basic forms');
check((await crow('rfc2822')) === 'Mon, 14 Dec 2026 16:00:00 +0530' && (await crow('http')) === 'Mon, 14 Dec 2026 10:30:00 GMT', 'iso: RFC 2822 and HTTP date');
check((await crow('pattern')) === 'Mon, 14 Dec 2026 at 16:00', 'iso: default pattern', await crow('pattern'));
await fill(field('Your own pattern'), 'YYYY/MM/DD hh:mm A Z [week] W');
check((await crow('pattern')) === '2026/12/14 04:00 PM +05:30 week 51', 'iso: own pattern', await crow('pattern'));
await fill(iso, '2026-W51-1');
check((await txt('[data-answer] h2')) === 'Read as: ISO 8601 week date in Kolkata' && (await crow('date')) === '2026-12-14', 'iso: week dates read');
await fill(iso, 'Mon, 14 Dec 2026 10:30:00 GMT');
check((await crow('utc')) === '2026-12-14T10:30:00Z', 'iso: email dates read');
await fill(iso, '2026-12-14T10:30:00.123456Z');
check((await crow('ms')) === '2026-12-14T10:30:00.123Z' && /456/.test(await txt('[data-note]')), 'iso: microseconds noted');
await seg('Times without a zone', 'Other', panel());
await panel().getByLabel('Place').fill('london');
await page.locator('[data-zone="Europe/London"]').click();
await fill(iso, '2026-03-29 01:30');
check(/skipped/.test(await txt('[data-note]')) && (await crow('utc')) === '2026-03-29T01:30:00Z', 'iso: clocks-forward gap in London explained');
await fill(iso, '2026-10-25 01:30');
check(/twice/.test(await txt('[data-note]')) && (await crow('utc')) === '2026-10-25T00:30:00Z', 'iso: repeated hour in London explained');

// ── Relative time ──
await open('relative-time');
check((await answer()) === 'in 3 days' && (await row('lang-hi')).length > 0, 'relative: 17 Dec 09:00 is in 3 days');
await fill(field('Date'), '2026-12-13');
await fill(field('Time'), '16:00');
check((await answer()) === 'yesterday', 'relative: yesterday');
await seg('Wording', '1 day ago', panel());
check((await answer()) === '1 day ago' && (await row('code')).includes("format(-1, 'day')"), 'relative: 1 day ago, with JavaScript');
await fill(field('Date'), '2025-09-14');
check((await answer()) === '1 year ago', 'relative: 15 months is a year ago');
await fill(field('Date'), '2025-06-14');
check((await answer()) === '2 years ago', 'relative: 18 months rounds to 2 years');
await seg('Compared with', 'Another date');
await fill(field('Other date'), '2025-06-14');
await fill(field('Other time'), '18:00');
check((await answer()) === '2 hours ago', 'relative: against another date');

// ── Duration ──
await open('duration-calculator');
await fill(field('Start date'), '2026-12-14');
await fill(field('Start time'), '09:00');
await fill(field('End date'), '2026-12-16');
await fill(field('End time'), '17:30');
check((await answer()) === '2 days, 8 hours, 30 minutes' && (await crow('iso')) === 'P2DT8H30M' && (await stat('hours')) === '56.5', 'duration: between two moments');
await seg('Do', 'Convert a duration');
await fill(field('Duration'), '100000');
check((await answer()) === '1 day, 3 hours, 46 minutes, 40 seconds' && (await crow('clock')) === '27:46:40', 'duration: 100,000 seconds');
await fill(field('Duration'), 'PT36H');
check((await answer()) === '1 day, 12 hours' && (await stat('hours')) === '36', 'duration: ISO PT36H');
await fill(field('Duration'), '3w 2d');
check((await crow('weeks')) === '3 weeks, 2 days', 'duration: weeks');
await fill(field('Duration'), 'soon');
check((await main().getByRole('alert').count()) === 1, 'duration: unreadable text explained');

// ── Working days ──
await open('working-days-calculator');
await fill(field('From'), '2026-12-01');
await fill(field('To'), '2026-12-31');
check((await answer()) === '23' && (await stat('weekend')) === '8', 'workdays: 23 in December 2026');
await panel().getByLabel('Holidays').fill('2026-12-25 Christmas\n26/12/2026');
await page.waitForTimeout(150);
check((await answer()) === '22' && (await stat('holidays')) === '1', 'workdays: holidays on weekends aren’t counted twice');
await panel().locator('[data-off="6"]').click();
check((await answer()) === '25', 'workdays: six-day week (only Sunday off; 26 Dec is now a holiday too)');
await panel().locator('[data-off="6"]').click();
await panel().getByLabel('Count the start date').uncheck();
check((await answer()) === '21', 'workdays: leaving out the start date');
await seg('Do', 'Add working days');
await fill(field('Start date'), '2026-12-24');
await fill(field('Working days to add'), 3);
check((await row('iso')) === '2026-12-30', 'workdays: 3 working days after 24 Dec skips Christmas and the weekend');
await fill(field('Working days to add'), -3);
await fill(field('Start date'), '2026-12-30');
check((await row('iso')) === '2026-12-24', 'workdays: counting back');

// ── Add days ──
await open('add-days');
await fill(field('Start date'), '2024-01-31');
await fill(field('Days'), '');
await fill(field('Months'), 1);
check((await answer()) === 'Thursday, 29 February 2024' && (await page.locator('[data-note]').count()) === 1, 'add days: 31 Jan + 1 month = 29 Feb', await answer());
await fill(field('Months'), '');
await fill(field('Start date'), '2026-12-14');
await fill(field('Days'), 90);
await seg('Then', 'Subtract');
check((await row('iso')) === '2026-09-15' && (await sub()) === '90 days earlier', 'add days: 90 days before 14 Dec 2026');
await seg('Then', 'Add');
await fill(field('Years'), 1);
await fill(field('Weeks'), 2);
await fill(field('Days'), 3);
check((await row('iso')) === '2027-12-31', 'add days: 1 year, 2 weeks and 3 days together');
await main().getByRole('button', { name: 'Copy', exact: true }).first().click();
check((await clip()) === '2027-12-31', 'add days: copy the date');

// ── Time zone converter ──
await open('time-zone-converter');
const tz = (z, what) => page.locator(`[data-tz="${z}"] input[type=${what}]`);
check((await page.locator('[data-tz]').first().getAttribute('data-tz')) === 'Asia/Kolkata' && (await tz('Asia/Kolkata', 'time').inputValue()) === '16:00', 'tz: starts at now, your zone first');
check((await tz('America/New_York', 'time').inputValue()) === '05:30' && (await tz('UTC', 'time').inputValue()) === '10:30' && (await tz('Asia/Singapore', 'time').inputValue()) === '18:30', 'tz: New York, UTC, Singapore');
await tz('Europe/London', 'time').fill('09:00');
await page.waitForTimeout(150);
check((await tz('Asia/Kolkata', 'time').inputValue()) === '14:30' && (await tz('America/New_York', 'time').inputValue()) === '04:00', 'tz: edit any row');
await tz('America/New_York', 'time').fill('21:00');
await page.waitForTimeout(150);
check((await tz('Asia/Kolkata', 'date').inputValue()) === '2026-12-15' && (await txt('[data-tz="Asia/Kolkata"] [data-shift]')) === '', 'tz: crossing midnight moves the date');
check((await txt('[data-tz="America/New_York"] [data-shift]')).includes('-1 day'), 'tz: day difference shown', await txt('[data-tz="America/New_York"] [data-shift]'));
const add = main().getByLabel('Add a place');
await add.fill('tokyo');
await page.locator('[data-zone="Asia/Tokyo"]').click();
check((await tz('Asia/Tokyo', 'time').inputValue()) === '11:00', 'tz: add Tokyo by typing');
await add.fill('nepal');
await add.press('Enter');
check((await tz('Asia/Kathmandu', 'time').inputValue()) === '07:45', 'tz: country names and :45 offsets (Nepal)');
await add.fill('pst');
await add.press('Enter');
check((await page.locator('[data-tz="America/Los_Angeles"]').count()) === 1, 'tz: abbreviations (PST)');
await main().getByRole('button', { name: 'Remove Dubai' }).click();
check((await page.locator('[data-tz="Asia/Dubai"]').count()) === 0, 'tz: remove a row');
await tz('Europe/London', 'date').fill('2026-03-29');
await tz('Europe/London', 'time').fill('01:30');
await page.waitForTimeout(150);
check(/jump forward/.test(await txt('[data-note]')), 'tz: daylight-saving gap explained');
await main().getByRole('button', { name: 'Move Tokyo to the top' }).click();
check((await page.locator('[data-tz]').first().getAttribute('data-tz')) === 'Asia/Tokyo', 'tz: reorder');
await page.getByRole('button', { name: 'Now', exact: true }).click();
await page.getByRole('button', { name: 'Copy times' }).click();
check((await clip()).includes('Kolkata: 2026-12-14 16:00 (UTC+5:30)'), 'tz: copy all times', (await clip()).split('\n')[1]);
await page.reload();
await page.waitForTimeout(400);
check((await page.locator('[data-tz]').first().getAttribute('data-tz')) === 'Asia/Tokyo' && (await page.locator('[data-tz="Asia/Kathmandu"]').count()) === 1, 'tz: places remembered');
await shot('timezones');

// ── World clock ──
await open('world-clock');
const clockOf = (z) => txt(`[data-clock="${z}"] [data-time]`);
check((await clockOf('Asia/Kolkata')) === '16:00:00' && (await clockOf('Europe/London')) === '10:30:00' && (await clockOf('America/New_York')) === '05:30:00', 'world clock: live times');
check((await txt('[data-clock="Asia/Tokyo"]')).includes('+3:30 h'), 'world clock: gap from you', await txt('[data-clock="Asia/Tokyo"]'));
check((await page.locator('[data-clock]').count()) === 7, 'world clock: you plus six places (Kolkata not doubled)');
await main().getByRole('button', { name: 'Remove Tokyo' }).click();
await main().getByLabel('Add a clock').fill('nepal');
await main().getByLabel('Add a clock').press('Enter');
check((await page.locator('[data-clock="Asia/Tokyo"]').count()) === 0 && (await clockOf('Asia/Kathmandu')) === '16:15:00', 'world clock: add and remove');
await seg('Clock', '12-hour', panel());
check((await clockOf('Asia/Kolkata')) === '4:00:00 pm', 'world clock: 12-hour');
await seg('Clock', '24-hour', panel());
await panel().getByLabel('Show seconds').uncheck();
check((await clockOf('Asia/Kolkata')) === '16:00', 'world clock: without seconds');
await page.locator('[data-planner] tbody tr').first().locator('button').nth(14).click();
check((await txt('[data-picked]')).startsWith('At 14:00 for you: London 08:30'), 'world clock: planner picks an hour', await txt('[data-picked]'));
check((await page.locator('[data-planner] tbody tr').first().locator('button.bg-accent-soft').count()) === 9, 'world clock: working hours shaded (9 to 18)');
await shot('world-clock');

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['unix-timestamp', 'time-zone-converter', 'world-clock', 'duration-calculator', 'working-days-calculator', 'week-number', 'iso-8601-formatter']) {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForTimeout(500);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await page.goto(`${BASE}/tools/time-zone-converter/`);
await page.waitForTimeout(400);
await shot('timezones-phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors, 'time');
