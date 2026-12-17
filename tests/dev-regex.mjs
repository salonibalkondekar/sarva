import { start, openTool, check, finish } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const open = async (slug, sel = 'main textarea') => {
  await openTool(page, slug, sel);
};
const box = (name) => page.getByRole('textbox', { name, exact: true });
const rx = () => page.getByLabel('Regular expression', { exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();
const flag = (f) => page.getByRole('group', { name: 'Flags' }).locator('button', { hasText: new RegExp(`^${f} `) });
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const settle = (ms = 700) => page.waitForTimeout(ms);
const alertText = async () => ((await page.locator('[role=alert]').count()) ? page.locator('[role=alert]').first().innerText() : '');
const result = async (label) => {
  await settle();
  return (await box(label).count()) ? box(label).inputValue() : '';
};
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const MAIL = 'Write to anna@shop.com or bob@Mail.com.\nOld: carl@test.org\nanna@shop.com again';

// ---- Regex tester
await open('regex-tester');
await page.evaluate(() => sessionStorage.clear());
await box('Test text').fill(MAIL);
await rx().fill('\\b(\\w+)@(?<site>\\w+)\\.com\\b');
await settle();
eq(await page.locator('[data-match]').count(), 3, 'three matches in the table');
check((await page.getByText('3 matches', { exact: true }).count()) === 1, 'match count shown');
eq(await page.locator('[data-match]').nth(1).locator('[data-group="2"]').innerText(), 'Mail', 'second group value shown');
check((await page.getByRole('columnheader', { name: 'site' }).count()) === 1 && (await page.getByRole('columnheader', { name: 'Group 1' }).count()) === 1, 'named group heads its own column');
eq(await page.locator('[data-marked] mark').count(), 3, 'matches marked in the text');
await rx().fill('ANNA');
await settle();
eq(await page.locator('[data-match]').count(), 2, 'i flag: ANNA finds anna twice');
await flag('i').click();
await settle();
eq(await page.locator('[data-match]').count(), 0, 'without i nothing matches');
await flag('g').click();
await rx().fill('anna');
await settle();
check((await page.getByText('(add g for all)').count()) === 1 && (await page.locator('[data-match]').count()) === 1, 'without g only the first match, with a nudge');
await rx().fill('/^old.*$/gim');
await settle();
eq(await rx().inputValue(), '^old.*$', 'pasting /…/flags splits the flags off');
check((await flag('m').getAttribute('aria-pressed')) === 'true' && (await flag('i').getAttribute('aria-pressed')) === 'true', 'pasted flags switched on');
eq(await page.locator('[data-match]').first().locator('td').nth(1).innerText(), 'Old: carl@test.org', 'multiline ^ $ per line');
await rx().fill('(unclosed');
await settle();
check(/group|\(/i.test(await alertText()), 'bad pattern explained', await alertText());
// Replace
await rx().fill('(\\w+)@(\\w+)\\.com');
await page.getByText('Replace too').click();
await box('Replace with').fill('$2:$1');
await settle(900);
check((await page.locator('[data-replaced]').innerText()).startsWith('Write to shop:anna or Mail:bob.'), 'replace with $1 $2', await page.locator('[data-replaced]').innerText());
// Explain
const pieces = await page.getByRole('list', { name: 'Pattern explained' }).locator('li').allInnerTexts();
check(pieces.some((p) => p.includes('start of group 1')) && pieces.some((p) => p.includes('one or more')), 'pattern explained', pieces.slice(0, 3).join(' | '));
// Copy
await page.getByRole('button', { name: 'Copy regex' }).click();
eq(await clip(), '/(\\w+)@(\\w+)\\.com/gim', 'copy regex as a literal');
// Runaway pattern is stopped, then the tester still works
await page.getByText('Replace too').click();
await box('Test text').fill('a'.repeat(34) + '!');
await rx().fill('(a+)+$');
const t0 = Date.now();
await page.waitForFunction(() => /too long|stopped/i.test(document.querySelector('[role=alert]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
check(/too long|stopped/i.test(await alertText()) && Date.now() - t0 < 8000, 'slow pattern stopped, page still responsive', await alertText());
await rx().fill('a{3}');
await settle(900);
eq(await page.locator('[data-match]').count(), 11, 'works again after a stopped pattern');
check(await page.evaluate(() => JSON.parse(sessionStorage.getItem('sarva:regex')).pattern === 'a{3}'), 'typed pattern kept for the other regex tools');

// ---- Match extractor (picks up the shared pattern)
await page.evaluate(() => sessionStorage.removeItem('sarva:regex'));
await open('regex-match-extractor');
eq(await rx().inputValue(), '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', 'own example pattern when nothing was typed elsewhere');
await box('Text').fill(MAIL);
let out = await result('Matches');
eq(out, 'anna@shop.com\nbob@Mail.com\ncarl@test.org', 'different matches, one per line');
check((await page.getByText('4 found · 3 different').count()) === 1, 'found and different counts');
await page.getByText('Only different ones').click();
await page.getByText('Sort A to Z').click();
out = await result('Matches');
eq(out, 'anna@shop.com\nanna@shop.com\nbob@Mail.com\ncarl@test.org', 'all matches, sorted');
await rx().fill('(\\w+)@(?<host>[\\w.]+)');
await pick('Take', 'Group 1');
eq(await result('Matches'), 'anna\nanna\nbob\ncarl', 'group 1 only');
await pick('Write as', 'Commas');
eq(await result('Matches'), 'anna, anna, bob, carl', 'comma list');
await page.getByText('Only different ones').click();
await pick('Take', 'Columns');
await pick('Write as', 'JSON');
out = JSON.parse(await result('Matches'));
eq(JSON.stringify(out[0]), '{"group1":"anna","host":"shop.com"}', 'groups as JSON rows with names');
eq(out.length, 3, 'rows de-duplicated');
await pick('Write as', 'CSV');
check((await result('Matches')).startsWith('group1,host\nanna,shop.com'), 'groups as CSV with a header');
await rx().fill('\\w+@');
await settle();
check(/no \( \) groups/.test(await alertText()), 'no groups explained', await alertText());

// ---- Splitter
await page.evaluate(() => sessionStorage.removeItem('sarva:regex'));
await open('regex-splitter');
await box('Text').fill('red, green;blue | yellow,,pink');
eq(await result('Parts'), 'red\ngreen\nblue\nyellow\npink', 'split on , ; | with spaces, empties dropped');
await page.getByText('Drop empty parts').click();
eq(await result('Parts'), 'red\ngreen\nblue\nyellow\n\npink', 'empty part kept when asked');
await page.getByText('Keep the separators as parts').click();
await rx().fill('[;|]');
check((await result('Parts')).split('\n').includes(';'), 'separators kept as parts');
await page.getByText('Keep the separators as parts').click();
await rx().fill('\\s*\\d+\\.\\s*');
await page.getByText('Drop empty parts').click();
await pick('Write as', 'JSON list');
await box('Text').fill('1. eggs 2. milk 3. bread');
eq(await result('Parts'), '[\n  "eggs",\n  "milk",\n  "bread"\n]', 'numbered list into a JSON list');

// ---- Escape
await open('regex-escape');
const LIT = 'price: $9.99 (C:\\files\\a+b).txt [v-2]';
await box('Text').fill(LIT);
out = await result('Escaped');
check(await page.evaluate(([e, t]) => ['', 'u', 'v'].every((f) => new RegExp(`^${e}$`, f).test(t)), [out, LIT]), 'JS escape matches the text exactly, also with u and v', out);
await pick('For', 'JS string');
out = await result('Escaped');
check(await page.evaluate(([e, t]) => new RegExp(`^${JSON.parse(`"${e}"`)}$`, 'u').test(t), [out, LIT]), 'JS string escape works inside "…"', out);
await pick('For', 'Python');
out = await result('Escaped');
check(out.includes('\\ ') && out.includes('\\$9\\.99'), 'Python escape (spaces too)', out);
await pick('For', 'grep / sed');
eq(await result('Escaped'), 'price: \\$9\\.99 \\(C:\\\\files\\\\a\\+b\\)\\.txt \\[v-2\\]', 'grep -E escape');
await pick('Direction', 'Unescape');
await pick('For', 'JS /…/');
await box('Text').fill('\\$9\\.99 \\(x\\)');
eq(await result('Escaped'), '$9.99 (x)', 'unescape');

// ---- Patterns
await open('regex-patterns', 'main [data-pattern]');
const all = await page.locator('[data-pattern]').count();
check(all >= 39, 'all patterns listed', String(all));
await page.getByRole('button', { name: 'Dates', exact: true }).click();
const dates = await page.locator('[data-pattern]').count();
check(dates > 0 && dates < all, 'kind filter', String(dates));
await page.getByRole('button', { name: 'All', exact: true }).click();
await page.getByLabel('Search patterns').fill('ipv4');
eq(await page.locator('[data-pattern]').count(), 1, 'search narrows to IPv4');
await page.getByLabel('Search patterns').fill('');
await page.getByLabel('Which pattern fits this?').fill('550e8400-e29b-41d4-a716-446655440000');
await settle(300);
check(await page.evaluate(() => { const c = [...document.querySelectorAll('[data-pattern]')]; const k = c.findIndex((e) => !e.querySelector('[data-hit]')); return k > 0 && c.slice(k).every((e) => !e.querySelector('[data-hit]')); }), 'fitting patterns listed first');
check((await page.locator('[data-pattern="uuid"] [data-hit]').count()) === 1, 'fitting pattern marked');
await page.getByLabel('Which pattern fits this?').fill('');
await page.getByLabel('Search patterns').fill('email');
const card = page.locator('[data-pattern="email"]');
check((await card.locator('[data-code]').innerText()).startsWith('/^'), 'whole value anchors by default');
await page.getByText('Whole value only (^…$)').click();
check(!(await card.locator('[data-code]').innerText()).startsWith('/^'), 'unanchored when switched off');
await pick('Write for', 'Python');
check((await card.locator('[data-code]').innerText()).startsWith('re.compile(r"'), 'written for Python', await card.locator('[data-code]').innerText());
await card.getByRole('button', { name: /copy/i }).click();
check((await clip()).startsWith('re.compile(r"'), 'copied for Python');
await card.getByText('Try in Regex Tester').click();
await page.waitForURL(/regex-tester/);
await page.locator('main textarea').first().waitFor();
check((await rx().inputValue()).includes('@'), 'pattern handed to the tester', await rx().inputValue());

// ---- Diff checker
await open('diff-checker');
check((await page.getByText('Differences').count()) > 0, 'diff checker opens on the compare tool');

await finish(browser, errors, 'dev-regex');
