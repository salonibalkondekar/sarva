// Calculators & Utilities: unit converters, number bases, Roman numerals, number and amount in words.
// Expected values are worked out independently here (exact unit definitions, BigInt, known spellings).
import { start, BASE, check, finish, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });
const panel = () => page.locator('aside[aria-label]');
const shot = (n) => page.screenshot({ path: out(`util-${n}.png`) });
const seg = (legend, label) => panel().locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`) }).click();
const pick = (label) => panel().getByRole('button', { name: label, exact: true }).click();
const row = (id) => page.locator(`[data-unit="${id}"] input`);
const val = async (id) => (await row(id).inputValue()).trim();
const typeRow = async (id, text) => {
  await row(id).click();
  await row(id).fill(text);
  await page.waitForTimeout(120);
};
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.waitForSelector('section[aria-label="Calculator"]');
  await page.waitForTimeout(300);
};
const near = (a, b, tol = 1e-9) => Math.abs(Number(a) - b) <= tol * Math.max(1, Math.abs(b));
const clip = () => page.evaluate(() => navigator.clipboard.readText());

// ── Unit converter ──
await open('unit-converter');
check((await val('m')) === '1' && near(await val('in'), 1 / 0.0254, 1e-9), 'units: 1 m shown in inches (exact definition)', await val('in'));
await typeRow('in', '12');
check((await val('ft')) === '1' && (await val('cm')) === '30.48', 'units: typing in the inch row updates feet and cm', `${await val('ft')} / ${await val('cm')}`);
await typeRow('m', '2*1.5');
check((await val('km')) === '0.003', 'units: a sum in a row works (2*1.5 m)', await val('km'));
await typeRow('cm', `5'11"`);
check(near(await val('m'), 1.8034), 'units: 5\'11" typed as a length', await val('m'));
await typeRow('m', '1.8');
check((await page.locator('[data-mixed] input').first().inputValue()) === '5 ft 10.9 in', 'units: feet and inches shown', await page.locator('[data-mixed] input').first().inputValue());
await typeRow('m', '-3');
check(/below zero/.test(await page.locator('[data-problem]').textContent()), 'units: a negative length is refused');
await typeRow('m', '1');
await seg('Digits', '4');
check((await val('in')) === '39.37', 'units: 4 digits', await val('in'));
await seg('Digits', '10');
check((await page.locator('[data-unit]').count()) === 8, 'units: common list first');
await seg('Units', 'All 15');
check((await page.locator('[data-unit]').count()) === 15 && near(await val('ly'), 1 / 9460730472580800, 1e-6), 'units: all 15 incl. light-year', await val('ly'));
await page.locator('#tool-actions').getByRole('button', { name: 'Copy all' }).click();
check(/^1000 mm\n100 cm\n1 m\n/.test(await clip()), 'units: Copy all gives a plain list', (await clip()).slice(0, 30));
await shot('unit-converter');

await pick('Temperature');
await typeRow('c', '100');
check((await val('f')) === '212' && (await val('k')) === '373.15', 'units: 100 °C = 212 °F = 373.15 K');
await typeRow('f', '-40');
check((await val('c')) === '-40', 'units: −40 is the same in °C and °F');
await typeRow('c', '-300');
check(/absolute zero/.test(await page.locator('[data-problem]').textContent()), 'units: below absolute zero is refused');
await pick('Data');
await seg('Units', 'All 15');
await typeRow('GiB', '1');
check((await val('GB')) === '1.073741824' && (await val('MiB')) === '1024', 'units: 1 GiB = 1.073741824 GB = 1024 MiB');
await pick('Fuel economy');
await typeRow('l100', '5');
check(near(await val('mpg'), (100 / 5) * 3.785411784 / 1.609344, 1e-8) && (await val('kml')) === '20', 'units: 5 L/100 km in mpg and km/L', await val('mpg'));
await pick('Area');
await typeRow('ac', '1');
check(near(await val('ft2'), 43560, 1e-12), 'units: 1 acre = 43,560 ft²', await val('ft2'));
await page.reload();
await page.waitForTimeout(500);
check((await panel().getByRole('button', { name: 'Area', exact: true }).getAttribute('aria-pressed')) === 'true' && (await val('ac')) === '1', 'units: remembered after reload');

// Single-measure pages
for (const [slug, id, extra] of [['length-converter', 'ft'], ['weight-converter', 'lb'], ['temperature-converter', 'f'], ['speed-converter', 'mph'], ['area-converter', 'ac'], ['volume-converter', 'gal'], ['bytes-converter', 'KiB']]) {
  await open(slug);
  const ok = (await row(id).count()) === 1 && (await panel().getByRole('button', { name: 'Length', exact: true }).count()) === 0;
  check(ok, `${slug}: opens on its own measure, no picker`);
}
await open('weight-converter');
await typeRow('kg', '70');
check((await page.locator('[data-mixed] input').first().inputValue()) === '11 st 0.3 lb' && near(await val('lb'), 70 / 0.45359237), 'weight: 70 kg in stone and pounds', await page.locator('[data-mixed] input').first().inputValue());
await open('speed-converter');
check(near(await val('mph'), 100 / 3.6 / 0.44704), 'speed: 100 km/h in mph');

// ── Number bases ──
await open('number-base-converter');
const base = (b) => page.locator(`[data-base="${b}"] input`);
check((await base(2).inputValue()) === '1111 1111' && (await base(16).inputValue()) === 'FF' && (await base(8).inputValue()) === '377' && (await base(36).inputValue()) === '73', 'bases: 255 in binary, octal, hex, base 36');
await base(16).click();
await base(16).fill('0xDEADBEEF');
await page.waitForTimeout(100);
check((await base(10).inputValue()) === '3,735,928,559', 'bases: 0xDEADBEEF → 3,735,928,559', await base(10).inputValue());
const big = (2n ** 100n).toString();
await base(10).click();
await base(10).fill(big);
await page.waitForTimeout(100);
check((await base(16).inputValue()).replace(/\s/g, '') === '1' + '0'.repeat(25) && (await page.locator('[data-row="bits"]').textContent()).includes('101'), 'bases: 2^100 exact (BigInt)');
await base(2).click();
await base(2).fill('102');
await page.waitForTimeout(100);
check(/isn’t a digit in base 2/.test(await page.locator('[data-problem]').textContent()), 'bases: a wrong digit is named');
await seg('Fixed size', '8');
await base(10).click();
await base(10).fill('-1');
await page.waitForTimeout(100);
check((await base(2).inputValue()) === '1111 1111' && (await base(16).inputValue()) === 'FF' && (await page.locator('[data-row="unsigned"]').textContent()).includes('255'), 'bases: −1 in 8-bit two’s complement');
await base(16).click();
await base(16).fill('80');
await page.waitForTimeout(100);
check((await base(10).inputValue()) === '-128', 'bases: 0x80 as signed 8-bit is −128', await base(10).inputValue());
await base(10).click();
await base(10).fill('300');
await page.waitForTimeout(100);
check(/fit in 8 bits/.test(await page.locator('[data-problem]').textContent()), 'bases: too big for 8 bits');
await shot('number-base');

// ── Roman numerals ──
await open('roman-numeral-converter');
const num = page.getByLabel('Number', { exact: true });
const rom = page.getByLabel('Roman numeral', { exact: true });
await num.fill('1994');
check((await rom.inputValue()) === 'MCMXCIV' && (await page.locator('[data-part]').count()) === 4, 'roman: 1994 → MCMXCIV in 4 parts (M CM XC IV)');
await rom.fill('mmxxvi');
check((await num.inputValue()) === '2,026', 'roman: mmxxvi → 2,026');
await rom.fill('IIII');
check(/usual way to write 4 is IV/.test(await page.locator('[data-problem]').textContent()), 'roman: IIII is explained');
await num.fill('5000');
check((await rom.inputValue()) === 'V̅', 'roman: 5,000 with a bar');
await num.fill('4000000');
check(/3,999,999/.test(await page.locator('[data-problem]').textContent()), 'roman: limit explained');
await num.fill('0');
check(/start at 1/.test(await page.locator('[data-problem]').textContent()), 'roman: zero explained');

// ── Number to words ──
await open('number-to-words');
const nIn = page.getByLabel('Number', { exact: true });
const words = () => page.locator('[data-answer] [data-value]').textContent();
check((await words()) === 'One million two hundred thirty-four thousand five hundred sixty-seven', 'words: 1,234,567');
check((await page.locator('[data-row="ordinal"]').textContent()).endsWith('sixty-seventh') && (await page.locator('[data-row="ordinal-num"]').textContent()).includes('1,234,567th'), 'words: ordinal forms');
check((await page.locator('[data-row="other"]').textContent()).includes('Twelve lakh thirty-four thousand'), 'words: Indian system alongside');
await seg('Number system', 'Lakh, crore');
await nIn.fill('123456789');
check((await words()) === 'Twelve crore thirty-four lakh fifty-six thousand seven hundred eighty-nine', 'words: crore and lakh', await words());
await seg('Number system', 'Million');
await nIn.fill('-12.05');
check((await words()) === 'Minus twelve point zero five', 'words: negative decimals');
await panel().getByLabel('Say “and”').check();
await nIn.fill('105');
check((await words()) === 'One hundred and five' && (await page.locator('[data-row="roman"]').textContent()).includes('CV'), 'words: “and” style, plus Roman');
await nIn.fill('1' + '0'.repeat(27));
check((await words()) === 'One octillion', 'words: 10^27 = one octillion (exact)');
await seg('Capitals', 'UPPER');
await nIn.fill('21');
check((await words()) === 'TWENTY-ONE', 'words: capitals');
await nIn.fill('12abc');
check(/Type a number/.test(await page.locator('[data-problem]').textContent()), 'words: not a number');

// ── Amount in words ──
await open('amount-in-words');
const aIn = page.getByLabel('Amount', { exact: true });
check((await page.locator('[data-words]').textContent()) === 'Rupees One Lakh Twenty-Five Thousand and Fifty Paise Only' && (await page.locator('[data-figures]').textContent()) === '₹1,25,000.50/-', 'amount: INR cheque wording and figures');
await aIn.fill('1');
check((await page.locator('[data-words]').textContent()) === 'Rupee One Only', 'amount: singular rupee', await page.locator('[data-words]').textContent());
await pick('USD');
await seg('Write as', 'And 50/100');
await aIn.fill('1234.56');
check((await page.locator('[data-words]').textContent()) === 'One Thousand Two Hundred Thirty-Four and 56/100 Dollars Only' && (await page.locator('[data-figures]').textContent()) === '$1,234.56', 'amount: US cheque style', await page.locator('[data-words]').textContent());
await pick('GBP');
await seg('Write as', 'All words');
await panel().getByLabel('End with “only”').uncheck();
await aIn.fill('101.01');
check((await page.locator('[data-words]').textContent()) === 'One Hundred and One Pounds and One Penny', 'amount: GBP with “and”, penny', await page.locator('[data-words]').textContent());
await aIn.fill('2.999');
check((await page.locator('[data-words]').textContent()) === 'Three Pounds' && (await page.getByText('Rounded to two decimal places').count()) === 1, 'amount: rounds half up and says so');
await pick('INR');
await seg('Number system', 'Million');
await aIn.fill('12500000');
check((await page.locator('[data-words]').textContent()).startsWith('Rupees Twelve Million Five Hundred Thousand') && (await page.locator('[data-figures]').textContent()) === '₹12,500,000.00/-', 'amount: INR in million system on request');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy figures' }).click();
check((await clip()) === '₹12,500,000.00/-', 'amount: copy figures');
await seg('Number system', 'Usual');
await aIn.fill('125000.50');
await shot('amount-in-words');

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['unit-converter', 'number-base-converter', 'roman-numeral-converter', 'number-to-words', 'amount-in-words']) {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForTimeout(500);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await page.goto(`${BASE}/tools/unit-converter/`);
await page.waitForTimeout(400);
await shot('unit-converter-phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors, 'units');
