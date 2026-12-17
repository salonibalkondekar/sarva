// Text tools: extract, change case, fancy text, OCR. Needs the dev server: npm run dev
import { start, openTool, check, finish, upload, action } from './lib.mjs';
import { readFileSync } from 'node:fs';

const { browser, page, errors, ctx } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);

const input = () => page.locator('main textarea').first();
const result = () => page.locator('main textarea[readonly]').first();
const out = () => result().inputValue();
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const box = (name) => page.getByRole('checkbox', { name }).first();
const clip = () => page.evaluate(() => navigator.clipboard.readText());
async function open(slug, text) {
  await openTool(page, slug);
  await page.evaluate(() => sessionStorage.clear());
  await openTool(page, slug);
  if (text !== undefined) await input().fill(text);
  await page.waitForTimeout(300);
}

const MIXED = `Contact Ann at Ann.Lee@Example.com or ann.lee@example.com, bob@mail.co.uk. See https://sarva.example/tools?q=1 (and www.test.org).
Call +44 20 7946 0958 or (415) 555-2671 today! Totals: 1,234.50, -12, 45% and 3.
Follow @sarva_app and @Ann for #PrivacyFirst #privacyfirst #ओपनसोर्स news. Mail me@x.io too.`;

// ---- Extract
await open('extract-urls', MIXED);
check((await out()) === 'https://sarva.example/tools?q=1\nwww.test.org', 'urls: found, brackets and full stop trimmed', JSON.stringify(await out()));
await box('Only the domain').check();
check((await out()) === 'sarva.example\ntest.org', 'urls: domains only', JSON.stringify(await out()));
await box('Only the domain').uncheck();
await box('Also find addresses without http').check();
check((await out()).includes('example.com') === false, 'urls: email domains are not links', await out());

await open('extract-emails', MIXED);
check((await out()) === 'ann.lee@example.com\nbob@mail.co.uk\nme@x.io', 'emails: lowercased, repeats removed', JSON.stringify(await out()));
await radio('CSV');
check((await out()).startsWith('Email,Count\nann.lee@example.com,2'), 'emails: CSV with counts', await out());
const dl = await action(page, 'Save .csv');
check(dl.name === 'emails.csv' && readFileSync(dl.path, 'utf8').includes('bob@mail.co.uk,1'), 'emails: saves CSV');

await open('extract-hashtags', MIXED);
check((await out()) === '#PrivacyFirst\n#privacyfirst\n#ओपनसोर्स', 'hashtags: any language', JSON.stringify(await out()));
await box('Lowercase').check();
check((await out()).split('\n').length === 2, 'hashtags: merged when lowercased');

await open('extract-mentions', MIXED);
check((await out()) === '@sarva_app\n@ann', 'mentions: handles, emails left out', JSON.stringify(await out()));

await open('extract-numbers', 'Totals: 1,234.50, -12, 45% and 3. Range 4-5.');
check((await out()) === '1,234.50\n-12\n45%\n3\n4\n5', 'numbers: separators, minus, percent', JSON.stringify(await out()));
check((await page.locator('[data-stat="Sum"] span').nth(1).innerText()) === '1,279.5', 'numbers: sum', await page.locator('[data-stat="Sum"] span').nth(1).innerText());
await box('Plain values').check();
check((await out()).startsWith('1234.5\n-12\n45'), 'numbers: plain values');
await radio('1.234,5');
await input().fill('Preis 1.234,50 € und 3,5 kg');
await page.waitForTimeout(200);
check((await out()) === '1234.5\n3.5', 'numbers: comma decimals', JSON.stringify(await out()));

await open('extract-phone-numbers', MIXED);
await page.waitForTimeout(800);
await page.getByLabel('Numbers without a + are from').selectOption('US');
await page.waitForTimeout(300);
check((await out()) === '+44 20 7946 0958\n+1 415 555 2671', 'phones: international, country for local numbers', JSON.stringify(await out()));
await radio('+442079460958');
check((await out()) === '+442079460958\n+14155552671', 'phones: E.164');
check(/United Kingdom/.test(await page.getByRole('table', { name: 'Phone number details' }).innerText()), 'phones: country shown');

// ---- Case
await open('camel-case', 'hello world\nXMLHttp request id\n  user_name-2');
check((await out()) === 'helloWorld\nxmlHttpRequestId\n  userName2', 'camelCase per line', JSON.stringify(await out()));
for (const [slug, want] of [
  ['pascal-case', 'HelloWorld'],
  ['snake-case', 'hello_world'],
  ['kebab-case', 'hello-world'],
  ['constant-case', 'HELLO_WORLD'],
  ['dot-case', 'hello.world'],
  ['path-case', 'hello/world'],
  ['lowercase', 'hello world'],
  ['uppercase', 'HELLO WORLD'],
]) {
  await open(slug, 'Hello World');
  check((await out()) === want, `${slug}`, await out());
}
await open('title-case', 'the lord of the rings: the return of the king');
check((await out()) === 'The Lord of the Rings: The Return of the King', 'title case (Chicago)', await out());
await input().fill('a guide to NASA and the iPhone');
await page.waitForTimeout(200);
check((await out()) === 'A Guide to NASA and the iPhone', 'title case keeps acronyms and iPhone', await out());
await open('sentence-case', 'THIS IS ALL CAPS. i THINK SO! yes');
check((await out()) === 'This is all caps. I think so! Yes', 'sentence case from capitals', await out());
await input().fill('we met at the UN. it went well');
await page.waitForTimeout(200);
check((await out()) === 'We met at the UN. It went well', 'sentence case keeps acronyms', await out());
await open('case-converter', 'Hello World');
check((await page.getByRole('list', { name: 'Every case' }).locator('li').count()) === 15, 'case converter: every case listed');
await page.getByRole('button', { name: 'Use snake_case' }).click();
check((await out()) === 'hello_world', 'case converter: pick from list');

// ---- Fancy text
await open('bold-text-generator', 'Hi 2');
check((await page.locator('[data-style="bold"]').innerText()).includes('𝐇𝐢 𝟐'), 'bold text');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy bold' }).click();
check((await clip()) === '𝐇𝐢 𝟐', 'bold copied');
await open('fancy-text-generator', 'Hello');
check((await page.getByRole('list', { name: 'Styles' }).locator('li').count()) >= 30, 'fancy: 30+ styles');
check((await page.locator('[data-style="script"]').innerText()).includes('𝐻'.replace('𝐻', 'ℋ') + '𝑒'.replace('𝑒', 'ℯ')), 'fancy: cursive uses the right letters', await page.locator('[data-style="script"]').innerText());
await open('upside-down-text', 'Hello!');
check((await page.locator('[data-style="upsideDown"]').innerText()).includes('¡ollǝH'), 'upside down', await page.locator('[data-style="upsideDown"]').innerText());
await open('strikethrough-text', 'ab');
check((await page.locator('[data-style="strike"]').innerText()).includes('a̶b̶'), 'strikethrough');
await open('small-caps-text', 'Small');
check((await page.locator('[data-style="smallCaps"]').innerText()).includes('ꜱᴍᴀʟʟ'), 'small caps');
await open('bubble-text', 'ab1');
check((await page.locator('[data-style="circled"]').innerText()).includes('ⓐⓑ①'), 'bubbles');

await open('fancy-text-to-plain-text', '𝐁𝐨𝐥𝐝 ℋℯ𝓁𝓁ℴ ⓑⓤⓑ 🅳🅰🆁🅺 ꜱᴍᴀʟʟ s̶t̶r̶i̶k̶e̶ Ｗｉｄｅ\n¡ollǝH ǝɯɐƃ\ncafé pun');
check((await out()) === 'Bold Hello bub DARK small strike Wide\ngame Hello!\ncafé pun', 'fancy to plain: all styles back', JSON.stringify(await out()));

// ---- OCR
await openTool(page, 'image-to-text');
await upload(page, 'scan-text.png');
await page.getByRole('textbox', { name: 'Text found' }).waitFor({ timeout: 90000 });
const ocr = await page.getByRole('textbox', { name: 'Text found' }).inputValue();
check(/Invoice number 4821/.test(ocr) && /billing@example\.com/.test(ocr), 'OCR reads the picture', JSON.stringify(ocr));
await page.locator('#tool-actions').getByRole('button', { name: 'Copy text' }).click();
check((await clip()).includes('4821'), 'OCR: copy text');
await upload(page, 'scan-text.png');
await page.waitForFunction(() => document.querySelectorAll('[aria-label="Pictures"] li').length === 2);
await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Pictures"] li')].every((li) => /words/.test(li.textContent ?? '')), null, { timeout: 90000 });
const both = await action(page, 'Save .txt');
check((readFileSync(both.path, 'utf8').match(/4821/g) ?? []).length === 2, 'OCR: two pictures saved in one file');

// ---- Phone layout
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['case-converter', 'fancy-text-generator', 'extract-phone-numbers']) {
  await openTool(page, slug);
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(over <= 1, `phone: ${slug} fits`, `${over}px`);
}

await finish(browser, errors);
