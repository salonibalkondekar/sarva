import { readFileSync } from 'node:fs';
import { start, openTool, check, finish, action } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const eq = (a, b, label) => check(a === b, label, a === b ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const settle = (ms = 250) => page.waitForTimeout(ms);
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const row = (id) => page.locator(`[data-row="${id}"] [data-v]`).first().innerText();
const dd = (id) => page.locator(`[data-row="${id}"] dd`).first().innerText();
const topBtn = (name) => page.locator('#tool-actions').getByRole('button', { name, exact: true });
const pick = (g, label) => page.getByRole('group', { name: g, exact: true }).getByText(label, { exact: true }).click();

// ---- User-agent inspector
await openTool(page, 'user-agent-inspector', 'main textarea');
const ua = page.getByLabel('User agent', { exact: true });
await settle(600);
const mine = await page.evaluate(() => navigator.userAgent);
eq(await ua.inputValue(), mine, 'starts with your own user agent');
check((await page.locator('[data-summary]').innerText()).startsWith('Headless Chrome'), 'reads this browser');
check((await page.locator('[data-rows]').nth(1).innerText()).includes('Full version'), 'client hints shown for your own browser');
await page.getByRole('button', { name: 'iPhone', exact: true }).click();
await settle();
eq(await page.locator('[data-summary]').innerText(), 'Safari 18 on iOS 18.2', 'iPhone sample');
eq(await row('device'), 'Phone · Apple iPhone', 'iPhone device');
eq(await row('engine'), 'WebKit 605.1.15', 'engine');
check(await topBtn('Use mine').isVisible(), 'Use mine offered');
const cases = [
  ['Mozilla/5.0 (Windows NT 6.1; WOW64; Trident/7.0; rv:11.0) like Gecko', 'Internet Explorer 11 on Windows 7', 'cpu', '64-bit Windows, 32-bit browser'],
  ['Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36', 'Samsung Internet 27 on Android 14', 'device', 'Phone · Samsung SM-S921B'],
  ['Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1', 'Chrome 131 on iPadOS 17.7', 'engine', 'WebKit 605.1.15'],
  ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Code/1.95.0 Chrome/128.0.6613.186 Electron/32.2.1 Safari/537.36', 'Electron app 32 on Linux', 'engine', 'Blink 128'],
  ['Mozilla/5.0 (Linux; Android 12; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/34.0 Chrome/126.0.0.0 VR Safari/537.36', 'Meta Quest Browser 34 on Android 12', 'device', 'Headset · Meta Quest 3'],
  ['Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)', 'ClaudeBot', 'bot', 'ClaudeBot (Anthropic training crawler)'],
  ['python-requests/2.31.0', 'Python requests 2.31.0', 'device', 'Tool'],
];
for (const [s, want, id, v] of cases) {
  await ua.fill(s);
  await settle(150);
  eq(await page.locator('[data-summary]').innerText(), want, `reads ${want}`);
  eq(await row(id), v, `${want}: ${id}`);
}
await page.getByRole('button', { name: 'Android', exact: true }).click();
await settle();
eq(await page.locator('[data-summary]').innerText(), 'Chrome 131 on Android', 'reduced Android UA doesn’t claim Android 10');
check((await page.locator('[data-notes]').innerText()).includes('hidden'), 'reduced UA explained');
await page.getByRole('button', { name: 'Chrome, PC', exact: true }).click();
await settle();
check((await page.locator('[data-notes]').innerText()).includes('Windows 11'), 'Windows 10/11 note');
await topBtn('Copy details').click();
check((await clip()).includes('System: Windows 10 or 11'), 'copy details');
await ua.fill(['curl/8.7.1', 'curl/8.7.1', 'curl/8.7.1', 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', ''].join('\n'));
await settle();
const many = await page.locator('[data-schedule] tbody tr').evaluateAll((rs) => rs.map((r) => [...r.children].map((c) => c.textContent).join('|')));
eq(many.join(' / '), 'curl 8.7.1|Tool|3|75.0% / Firefox 133 on Ubuntu|Desktop|1|25.0%', 'many lines grouped and counted');
await topBtn('Use mine').click();
await settle();
eq(await page.getByLabel('User agent', { exact: true }).inputValue(), mine, 'Use mine restores');

// ---- Browser info
await openTool(page, 'browser-info', 'main [data-summary]');
await page.waitForFunction(() => !document.querySelector('[data-row="storage"] dd')?.textContent?.includes('…'));
check((await page.locator('[data-summary]').innerText()).startsWith('Headless Chrome'), 'names the browser');
eq(await dd('viewport'), '1360 × 900', 'window size');
eq(await dd('webdriver'), 'Yes', 'automation noticed');
eq(await dd('scheme'), 'Light', 'light scheme');
eq(await page.locator('[data-ua]').innerText(), await page.evaluate(() => navigator.userAgent), 'raw UA shown');
check(!(await dd('browser')).includes('Chromium'), 'browser row shows the main brand only');
await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
await settle();
eq(await dd('scheme'), 'Dark', 'follows a dark-mode switch live');
eq(await dd('motion'), 'Yes', 'reduced motion live');
await page.setViewportSize({ width: 1100, height: 800 });
await settle();
eq(await dd('viewport'), '1100 × 800', 'window size live');
await page.setViewportSize({ width: 1360, height: 900 });
await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
eq(await page.locator('[data-feature="WebAssembly"]').getAttribute('data-ok'), '1', 'WebAssembly found');
await topBtn('Copy report').click();
const rep = await clip();
check(rep.startsWith('User agent: ') && rep.includes('## Screen') && rep.includes('Yes: WebAssembly'), 'copy report');
const j = await action(page, 'Save JSON');
const data = JSON.parse(readFileSync(j.path, 'utf8'));
eq(j.name, 'browser-info.json', 'JSON name');
check(data.screen.viewport === '1360 × 900' && data.features.WebAssembly === true, 'JSON contents');

// ---- Keyboard inspector
await openTool(page, 'keyboard-inspector', 'main [data-last]');
await page.locator('main').click({ position: { x: 5, y: 5 } });
await page.keyboard.press('KeyA');
await settle(100);
eq(await page.locator('[data-shown]').innerText(), 'a', 'shows the key');
eq(await row('code'), 'KeyA', 'code');
eq(await row('keycode'), '65', 'keyCode');
eq(await row('unicode'), 'U+0061', 'character');
check((await page.locator('[data-key="KeyA"]').getAttribute('data-tested')) === '1', 'key lit on the board');
await pick('Key names', 'Windows');
await page.keyboard.down('Control');
await page.keyboard.down('Shift');
await page.keyboard.down('KeyK');
await settle(100);
check((await page.locator('[data-sub]').innerText()).includes('3 keys held'), 'rollover count');
await page.keyboard.up('KeyK');
eq(await row('shortcut'), 'Ctrl+Shift+K', 'Windows shortcut name');
eq(await row('condition'), "e.ctrlKey && e.shiftKey && e.key === 'K'", 'JS check');
check(await page.locator('[data-key="ShiftLeft"]').getAttribute('data-held'), 'held key shown');
await page.keyboard.up('Shift');
await page.keyboard.up('Control');
await pick('Key names', 'Mac');
await page.keyboard.down('Alt');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Alt');
await settle(100);
eq(await row('shortcut'), '⌥Z', 'Mac shortcut name');
eq(await row('condition'), "e.altKey && e.code === 'KeyZ'", 'Option uses code');
await page.keyboard.press('Shift+Digit1');
await settle(100);
eq(await row('condition'), "e.key === '!'", 'shifted symbol needs no shiftKey');
await page.keyboard.press('Space');
await settle(100);
eq(await page.locator('[data-shown]').innerText(), 'Space', 'space named');
eq(await page.evaluate(() => scrollY), 0, 'Space didn’t scroll the page');
await page.keyboard.press('NumpadEnter');
await settle(100);
eq(await row('location'), 'Number pad', 'location');
check((await page.locator('[data-offboard]').innerText()).includes('NumpadEnter'), 'keys off the drawing listed');
const n = await page.locator('[data-log] tbody tr').count();
check(n >= 14, 'events logged, down and up', String(n));
await page.getByText('Log key releases').click();
await page.keyboard.press('KeyB');
await settle(100);
eq(await page.locator('[data-log] tbody tr').first().getAttribute('data-event'), 'keydown', 'release not logged when off');
await topBtn('Copy details').click();
check((await clip()).includes('event.code: KeyB'), 'copy details');
await topBtn('Reset').click();
eq(await page.locator('[data-last]').innerText(), 'Press any key', 'reset clears');

// ---- ASCII table
await openTool(page, 'ascii-table', 'main input');
const find = page.getByLabel('Find');
eq(await page.locator('[data-name]').innerText(), 'Capital A', 'starts on A');
eq(await page.locator('[data-list] tbody tr').count(), 128, '128 rows');
for (const [q, name] of [['esc', 'Escape'], ['27', 'Escape'], ['0x0a', 'Line feed'], ['^M', 'Carriage return'], ['&amp;', 'Ampersand'], ['~', 'Tilde'], ['\\t', 'Tab']]) {
  await find.fill(q);
  await settle(120);
  eq(await page.locator('[data-name]').innerText(), name, `find ${q}`);
}
await find.fill('esc');
await settle();
eq(await page.locator('[data-list] tbody tr').count(), 2, 'esc filters to ESC and DLE');
eq(await row('esc'), '\\x1B', 'ESC escape');
eq(await row('ctrl'), 'Ctrl+[', 'typed as');
check((await page.locator('[data-note]').innerText()).includes('terminal colour'), 'what ESC is for');
await find.fill('');
await page.locator('[data-list] tr[data-n="38"]').click();
eq(await row('html'), '&amp; &#38; &#x26;', 'HTML forms');
eq(await row('url'), '%26', 'URL form');
// every named entity the table offers really decodes to its character
await pick('Codes', '0–255');
await settle(400);
const bad = await page.evaluate(() => {
  const out = [];
  for (const tr of document.querySelectorAll('[data-list] tbody tr')) {
    const ent = tr.children[6].textContent;
    if (!ent) continue;
    const t = document.createElement('textarea');
    t.innerHTML = ent;
    if (t.value.codePointAt(0) !== (+tr.dataset.n < 128 ? +tr.dataset.n : t.value.codePointAt(0))) out.push(ent);
  }
  return out;
});
eq(bad.join(' '), '', 'ASCII entities decode right');
await find.fill('233');
await settle(400);
eq(await page.locator('[data-name]').innerText(), 'Latin small letter e with acute', 'Latin-1 name');
eq(await row('utf8'), 'C3 A9', 'UTF-8 bytes');
eq(await row('url'), '%C3%A9', 'URL in UTF-8');
await pick('128–255 as', 'Windows-1252');
await find.fill('128');
await settle(300);
eq(await page.locator('[data-glyph]').innerText(), '€', 'Windows-1252 128 is €');
eq(await row('unicode'), 'U+20AC', 'its Unicode');
check((await row('html')).startsWith('&euro;'), 'its entity');
await find.fill('129');
await settle(200);
eq(await page.locator('[data-name]').innerText(), 'Not used', 'unused byte');
await pick('128–255 as', 'Mac Roman');
await find.fill('0xA5');
await settle(300);
eq(await page.locator('[data-glyph]').innerText(), '•', 'Mac Roman A5 is a bullet');
await pick('128–255 as', 'Latin-1');
await find.fill('133');
await settle(200);
eq(await page.locator('[data-name]').innerText(), 'Next line', 'Latin-1 C1 control');
// the Latin-1 entity names match the browser's own
const latin = await page.evaluate(() => {
  const out = [];
  for (const tr of document.querySelectorAll('[data-list] tbody tr')) {
    const ent = tr.children[6].textContent;
    const n = +tr.dataset.n;
    if (n < 160 || !ent) continue;
    const t = document.createElement('textarea');
    t.innerHTML = ent;
    if (t.value.codePointAt(0) !== n) out.push(ent);
  }
  return out;
});
await find.fill('');
await settle(200);
eq(latin.join(' '), '', 'Latin-1 entities decode right');
await pick('View', 'Chart');
await find.fill('digit');
await settle(200);
eq(await page.locator('[data-chart] button:not(.opacity-30)').count(), 10, 'chart dims all but the digits');
await page.locator('[data-cell="200"]').click();
eq(await page.locator('[data-glyph]').innerText(), 'È', 'pick from the chart');
const c = await action(page, 'Save CSV');
const csv = readFileSync(c.path, 'utf8').trimEnd().split('\n');
eq(c.name, 'ascii-table-latin1.csv', 'CSV name');
eq(csv.length, 257, 'CSV has 256 rows');
eq(csv[66], '65,41,101,01000001,A,U+0041,Capital A,', 'CSV row for A');

await finish(browser, errors, 'dev-browser');
