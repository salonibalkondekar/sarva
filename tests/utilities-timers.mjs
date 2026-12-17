// Calculators & Utilities: timers. Playwright's clock is moved forward by hand, so nothing waits in real time.
import { start, BASE, check, finish, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start({ context: { timezoneId: 'Asia/Kolkata', locale: 'en-GB' } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });
// Count chime notes: each note is one oscillator.
await page.addInitScript(() => {
  window.__notes = 0;
  const orig = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () {
    window.__notes++;
    return orig.call(this);
  };
});
const T0 = Date.UTC(2026, 11, 14, 10, 30);
await page.clock.install({ time: new Date(T0 - 60_000) });
await page.clock.pauseAt(new Date(T0));
const main = () => page.locator('section[aria-label="Calculator"]');
const panel = () => page.locator('aside[aria-label]');
const shot = (n) => page.screenshot({ path: out(`util-${n}.png`) });
const txt = async (sel) => ((await page.locator(sel).first().textContent()) ?? '').trim();
const face = () => txt('[data-face] [data-clock]');
const faceLabel = () => txt('[data-face-label]');
const btn = (name) => main().getByRole('button', { name, exact: true });
const notes = () => page.evaluate(() => window.__notes);
const run = async (ms) => {
  await page.clock.runFor(ms);
  await page.waitForTimeout(60);
};
// The paused clock also holds the page's own start-up timers, so nudge it until the tool is there.
const ready = async (sel = '[data-face]') => {
  for (let i = 0; i < 200 && !(await page.locator(sel).count()); i++) {
    await page.clock.runFor(20);
    await page.waitForTimeout(30);
  }
};
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await ready();
};

// ── Countdown to a date ──
await open('countdown');
check((await faceLabel()) === 'Until New Year' && (await face()) === '17d 8:00:00', 'countdown: to New Year 2027', await face());
check((await txt('[data-unit="Days"] div:last-child')) === '17', 'countdown: days in all');
await main().getByLabel('Event').fill('Launch');
await main().getByLabel('Date', { exact: true }).fill('2026-12-15');
await main().getByLabel('Time', { exact: true }).fill('18:30');
await main().getByRole('button', { name: 'Add countdown' }).click();
check((await faceLabel()) === 'Until Launch' && (await face()) === '1d 2:30:00', 'countdown: add your own event', await face());
await run(3_000);
check((await face()) === '1d 2:29:57', 'countdown: ticks every second', await face());
await main().getByLabel('Event').fill('Last week');
await main().getByLabel('Date', { exact: true }).fill('2026-12-07');
await main().getByLabel('Time', { exact: true }).fill('16:00');
await main().getByRole('button', { name: 'Add countdown' }).click();
check((await faceLabel()) === 'Since Last week' && (await face()).startsWith('7d 0:00:0'), 'countdown: past dates count up', await face());
await main().locator('[data-event="New Year"] button').first().click();
check((await faceLabel()) === 'Until New Year', 'countdown: pick another event');
await main().getByRole('button', { name: 'Remove Last week' }).click();
await page.reload();
await ready();
await run(300);
check((await page.locator('[data-event]').count()) === 2 && (await page.locator('[data-event="Launch"]').count()) === 1, 'countdown: events remembered');
await shot('countdown');

// ── Countdown timer ──
await open('countdown-timer');
check((await face()) === '05:00' && (await faceLabel()) === 'Ready', 'timer: starts at 5 minutes');
await main().locator('[data-presets] button', { hasText: /^1 min$/ }).click();
check((await face()) === '01:00', 'timer: preset 1 min');
await btn('Start').click();
await run(30_000);
check((await face()) === '00:30' && (await faceLabel()) === 'Running', 'timer: counts down', await face());
check((await page.title()).startsWith('00:30 ·'), 'timer: time in the tab title', await page.title());
await btn('Pause').click();
await run(10_000);
check((await face()) === '00:30' && (await faceLabel()) === 'Paused', 'timer: pause holds the time');
await btn('Resume').click();
await main().getByRole('button', { name: 'Add one minute' }).click();
await run(1000);
check((await face()) === '01:29', 'timer: + 1 min while running', await face());
const before = await notes();
await run(90_000);
check((await faceLabel()) === 'Time’s up' && (await face()) === '00:00', 'timer: time’s up');
check((await notes()) - before === 4, 'timer: chimes at the end', (await notes()) - before);
await run(5_000);
check((await notes()) - before === 4, 'timer: chimes once only');
await btn('Done').click();
check((await faceLabel()) === 'Ready' && (await face()) === '01:00', 'timer: Done goes back to ready');
await main().getByLabel('Minutes').fill('2');
await main().getByLabel('Seconds').fill('30');
await page.waitForTimeout(100);
check((await face()) === '02:30', 'timer: set minutes and seconds');
await page.locator('body').click({ position: { x: 5, y: 880 } });
await page.keyboard.press('Space');
await run(60_000);
check((await face()) === '01:30', 'timer: Space starts it', await face());
await page.reload();
await ready();
await run(10_000);
check((await face()) === '01:20' && (await faceLabel()) === 'Running', 'timer: keeps going after a reload', await face());
await page.keyboard.press('r');
check((await faceLabel()) === 'Ready', 'timer: R resets');
await panel().getByLabel('Play a sound at the end').uncheck();
await main().locator('[data-presets] button', { hasText: /^1 min$/ }).click();
await btn('Start').click();
const quiet = await notes();
await run(61_000);
check((await faceLabel()) === 'Time’s up' && (await notes()) === quiet, 'timer: sound can be turned off');

// ── Stopwatch ──
await open('stopwatch');
check((await face()) === '00:00.00', 'stopwatch: ready');
await btn('Start').click();
await run(65_430);
check(/^01:05\.4\d$/.test(await face()), 'stopwatch: hundredths (redrawn every 33 ms)', await face());
await btn('Lap').click();
await run(10_000);
await page.keyboard.press('l');
await run(20_000);
await btn('Stop').click();
const lapRows = page.locator('[data-schedule] tbody tr');
check((await lapRows.count()) === 2, 'stopwatch: two laps');
check((await lapRows.nth(0).textContent()).includes('2 · fastest') && (await lapRows.nth(1).textContent()).includes('1 · slowest'), 'stopwatch: fastest and slowest lap', await lapRows.nth(0).textContent());
check((await txt('[data-face-sub]')) === 'Lap 3: 00:20.00' && (await face()) === '01:35.43', 'stopwatch: current lap and total');
await run(5_000);
check((await face()) === '01:35.43', 'stopwatch: stopped means stopped');
await btn('Resume').click();
await run(4_570);
await page.reload();
await ready();
await run(1000);
check(/^01:41\.\d\d$/.test(await face()) && (await faceLabel()) === 'Running', 'stopwatch: keeps running after a reload', await face());
await page.keyboard.press('Space');
check((await faceLabel()) === 'Stopped', 'stopwatch: Space stops');
await page.keyboard.press('r');
check((await face()) === '00:00.00' && (await lapRows.count()) === 0, 'stopwatch: R resets');

// ── Pomodoro ──
await open('pomodoro-timer');
check((await face()) === '25:00' && (await faceLabel()) === 'Focus', 'pomodoro: 25-minute focus');
await panel().getByLabel('Focus').fill('1');
await panel().getByLabel('Long break after').fill('2');
await main().getByLabel('Working on').fill('Write report');
await page.waitForTimeout(100);
check((await face()) === '01:00' && (await faceLabel()) === 'Write report' && (await txt('[data-face-sub]')) === 'Session 1 of 2', 'pomodoro: own lengths and task name');
const n0 = await notes();
await btn('Start').click();
await run(61_000);
const checked = async () => page.locator('fieldset input[name="pomo-phase"]:checked').evaluate((e) => e.value);
check((await checked()) === 'short' && (await face()) === '05:00' && (await btn('Start').count()) === 1, 'pomodoro: focus ends, short break is next (and waits)');
check((await notes()) > n0 && (await txt('[data-today]')).startsWith('Today: 1 session · 1 min'), 'pomodoro: chime and today’s count', await txt('[data-today]'));
check((await page.locator('[data-dots] .bg-accent').count()) === 1, 'pomodoro: one dot filled');
await btn('Skip').click();
check((await checked()) === 'work', 'pomodoro: skip the break');
await panel().getByLabel('Start the next one by itself').check();
await btn('Start').click();
await run(61_000);
check((await checked()) === 'long' && (await btn('Pause').count()) === 1, 'pomodoro: long break after 2, starts by itself');
await run(15 * 60_000 + 1000);
check((await checked()) === 'work' && (await txt('[data-today]')).startsWith('Today: 2 sessions'), 'pomodoro: back to focus after the long break');
await page.keyboard.press('Space');
check((await btn('Resume').count()) === 1, 'pomodoro: Space pauses');
await shot('pomodoro');

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['countdown', 'countdown-timer', 'stopwatch', 'pomodoro-timer']) {
  await page.goto(`${BASE}/tools/${slug}/`);
  await ready();
  await run(200);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await shot('pomodoro-phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors, 'timers');
