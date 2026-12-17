// Security & Privacy: EXIF Viewer (privacy check, hidden preview, hand-over), EXIF Remover, Text Redactor.
import { readFileSync } from 'node:fs';
import exifr from 'exifr';
import { start, BASE, action, check, finish, out } from './lib.mjs';

const sx = (n) => decodeURIComponent(new URL(`./fixtures/security/${n}`, import.meta.url).pathname);
const { browser, page, errors } = await start();
const panel = () => page.locator('aside[aria-label]');
const shot = (name) => page.screenshot({ path: out(name) });
const seg = (legend, label) => panel().locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${label}$`) }).click();
const chip = (label) => panel().getByRole('button', { name: label, exact: true });
const area = (label) => page.getByRole('textbox', { name: label, exact: true });

// ── EXIF Viewer ──
await page.goto(`${BASE}/tools/exif-viewer/`);
await page.locator('main input[type=file]').setInputFiles(sx('revealing.jpg'));
await page.waitForSelector('[data-privacy]');
await page.waitForTimeout(600);
const risks = await page.locator('[data-risk]').allTextContents();
const has = (re) => risks.some((r) => re.test(r));
check(has(/Where it was taken.*48\.858.*2\.294/), 'viewer: location flagged with coordinates', risks[0]);
check((await page.locator('[data-risk=danger]').count()) === 1, 'viewer: location is the one danger');
check(has(/Serial number.*SN-48213397/), 'viewer: camera serial flagged');
check(has(/Names.*Jo Example/), 'viewer: owner name flagged');
check(has(/hidden preview/i), 'viewer: hidden preview flagged');
check(has(/Camera or phone.*Canon/), 'viewer: camera named');
await page.waitForSelector('[data-preview]', { timeout: 5000 }).catch(() => {});
const pw = await page.locator('[data-preview]').evaluate((i) => i.naturalWidth).catch(() => 0);
check(pw > 0 && pw <= 160, 'viewer: shows the hidden preview picture', pw);
await shot('sec-exif-viewer.png');

// Hand over to the remover and save.
await page.locator('[data-privacy]').getByRole('button', { name: 'Remove them' }).click();
await page.waitForURL(/\/tools\/exif-remover\//);
await page.waitForSelector('[data-item]', { timeout: 15000 });
check((await page.locator('[data-item]').count()) === 1 && /revealing/.test(await page.locator('[data-item]').first().textContent()), 'viewer → remover: the photo comes along');
await page.waitForTimeout(1200);
await shot('sec-exif-remover.png');
const r = await action(page, 'Remove details', 'sec-clean.jpg', 60000);
const after = readFileSync(r.path);
const m = (await exifr.parse(after, { tiff: true, exif: true, gps: true, xmp: true, iptc: true }).catch(() => null)) || {};
check(m.latitude === undefined && !after.includes('SN-48213397') && !after.includes('Jo Example') && !after.includes('Canon'), 'remover: location, serial, name and camera gone', JSON.stringify(m).slice(0, 120));
const thumb = await exifr.thumbnail(after).catch(() => undefined);
check(!thumb, 'remover: hidden preview gone');
check(after.length > 1000 && after[0] === 0xff && after[1] === 0xd8, 'remover: still a JPEG', after.length);

// The cleaned photo shows as clean in the viewer.
await page.goto(`${BASE}/tools/exif-viewer/`);
await page.locator('main input[type=file]').setInputFiles(r.path);
await page.waitForSelector('[data-privacy]');
await page.waitForTimeout(500);
check(await page.locator('[data-clean]').isVisible(), 'viewer: cleaned photo shows nothing personal');

// image-metadata still links to its own remover
await page.goto(`${BASE}/tools/image-metadata/`);
await page.locator('main input[type=file]').setInputFiles(sx('revealing.jpg'));
await page.waitForSelector('[data-privacy]');
await page.locator('[data-privacy]').getByRole('button', { name: 'Remove them' }).click();
await page.waitForURL(/\/tools\/remove-image-metadata\//);
check(true, 'image-metadata → remove-image-metadata hand-over');

// ── Text Redactor ──
const SAMPLE = [
  'Hi Jo, call me on +44 7700 900123 or (415) 555-0132. Email jo.example+work@mail.co.uk.',
  'Card 4111 1111 1111 1111 exp 12/27, not 1234 5678 9012 3456. IBAN GB82 WEST 1234 5698 7654 32.',
  'Server 192.168.1.20 and 2001:db8::8a2e:370:7334. See https://example.com/reset?token=abc.',
  'SSN 123-45-6789, NI AB 12 34 56 C, PAN ABCPE1234F, Aadhaar 2341 2341 2346.',
  'password = hunter2secret and AKIAIOSFODNN7EXAMPLE, token ghp_aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789.',
  'Meeting on 2024-06-01 at 10:30, order #12345. Jo again: jo.example+work@mail.co.uk',
].join('\n');
await page.goto(`${BASE}/tools/text-redactor/`);
await page.evaluate(() => localStorage.removeItem('sarva:redact'));
await page.reload();
await area('Text').fill(SAMPLE);
await page.waitForTimeout(400);
let res = await area('Redacted').inputValue();
const gone = ['7700 900123', '555-0132', 'jo.example', '4111 1111', 'GB82', '192.168.1.20', '2001:db8', 'example.com', '123-45-6789', 'AB 12 34 56 C', 'ABCPE1234F', '2341 2341 2346', 'hunter2secret', 'AKIAIOSFODNN7EXAMPLE', 'ghp_'];
const left = gone.filter((g) => res.includes(g));
check(left.length === 0, 'redactor: every kind hidden', left.join(', '));
check(res.includes('1234 5678 9012 3456'), 'redactor: number failing the card check left alone');
check(res.includes('2024-06-01') && res.includes('10:30') && res.includes('#12345'), 'redactor: dates, times and order numbers left alone');
check((res.match(/\[EMAIL 1\]/g) || []).length === 2 && !res.includes('[EMAIL 2]'), 'redactor: same email gets the same number');
check(/\[CARD 1\]/.test(res) && /\[IBAN 1\]/.test(res) && /\[SECRET 3\]/.test(res), 'redactor: labels per kind');
check(res.includes('Hi Jo'), 'redactor: names stay unless listed');
await shot('sec-redactor.png');

// Your words: a name, without breaking the email
await panel().getByLabel('Also hide these words').fill('Jo');
await page.waitForTimeout(300);
res = await area('Redacted').inputValue();
check(res.startsWith('Hi [REDACTED 1],') && res.includes('[REDACTED 1] again: [EMAIL 1]'), 'redactor: listed word hidden, email kept whole', res.split('\n')[0]);

// Keep one: click it in the found list
await page.locator('[data-hit="192.168.1.20"]').click();
await page.waitForTimeout(250);
res = await area('Redacted').inputValue();
check(res.includes('192.168.1.20') && !res.includes('2001:db8'), 'redactor: a clicked find is left showing, others still hidden');
await page.locator('[data-hit="192.168.1.20"]').click();
await page.waitForTimeout(250);
check(!(await area('Redacted').inputValue()).includes('192.168.1.20'), 'redactor: click again hides it');

// Turn a kind off
await chip('Links').click();
await page.waitForTimeout(250);
res = await area('Redacted').inputValue();
check(res.includes('https://example.com/reset') && !res.includes('jo.example'), 'redactor: links off leaves links only');
await chip('Links').click();

// Styles
await seg('Replace with', 'Partly');
await page.waitForTimeout(250);
res = await area('Redacted').inputValue();
check(res.includes('•••• •••• •••• 1111') && /j•+@mail\.co\.uk/.test(res), 'redactor: partly keeps last digits and the domain', res.split('\n')[1].slice(0, 40));
await seg('Replace with', 'Blocks');
await page.waitForTimeout(250);
res = await area('Redacted').inputValue();
check(res.includes('████ ████ ████ ████') && !res.includes('['), 'redactor: blocks keep the shape');
check(res.split('\n').length === SAMPLE.split('\n').length, 'redactor: line count unchanged');

// Private key block
await area('Text').fill('key:\n-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEIGr\n-----END PRIVATE KEY-----\nend');
await seg('Replace with', 'Labels');
await page.waitForTimeout(300);
check((await area('Redacted').inputValue()) === 'key:\n[SECRET 1]\nend', 'redactor: whole private key block hidden', await area('Redacted').inputValue());

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
await area('Text').fill(SAMPLE);
await page.waitForTimeout(300);
check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'redactor: no sideways scroll on a phone');
await page.setViewportSize({ width: 1440, height: 900 });

await finish(browser, errors, 'privacy');
