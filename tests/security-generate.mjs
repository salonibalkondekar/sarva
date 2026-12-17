// Security & Privacy: the seven generators.
import { readFileSync } from 'node:fs';
import { start, BASE, action, check, finish } from './lib.mjs';

const EFF = new Set(readFileSync(new URL('../src/lib/security/eff-words.ts', import.meta.url), 'utf8').match(/const words = '([^']+)'/)[1].split(' '));

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });

const values = () => page.locator('[data-value]').allTextContents();
const first = async () => (await values())[0];
const panel = () => page.locator('aside[aria-label]');
const seg = (legend, label) => panel().locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).click();
const chip = (label) => panel().getByRole('button', { name: label, exact: true });
const setCount = async (n) => {
  await panel().getByLabel('How many').fill(String(n));
  await page.waitForTimeout(150);
};
const slider = async (n) => {
  await panel().locator('input[type=range]').fill(String(n));
  await page.waitForTimeout(150);
};
const bits = async () => Number((await page.locator('[data-bits]').textContent()).replace(/[^\d.]/g, ''));
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-value]', { timeout: 15000 });
};

// ── Password ──
await open('password-generator');
let pw = await first();
check(pw.length === 20 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw), 'password: 20 characters using every group', pw);
// 26+26+10+27 characters, each group at least once: exactly 129.4 bits.
check(Math.abs((await bits()) - 129.4) < 0.15 && (await page.locator('[data-strength]').getAttribute('data-strength')) === 'Very strong', 'password: exact strength in bits', String(await bits()));
await page.locator('#tool-actions').getByRole('button', { name: 'New' }).click();
check((await first()) !== pw, 'password: New makes a different one');
await slider(8);
check((await first()).length === 8, 'password: length follows the slider');
await slider(40);
await panel().getByText('Leave out look-alikes').click();
await setCount(200);
let all = (await values()).join('');
check((await values()).length === 200 && !/[Il1|O0o`'"]/.test(all), 'password: 200 at once with no look-alikes');
await chip('!#$').click();
await chip('A–Z').click();
await chip('0–9').click();
await panel().getByLabel('Never use').fill('abcxyz');
await page.waitForTimeout(150);
all = (await values()).join('');
check(/^[d-wD-W]+$/.test(all.replace(/[^a-z]/gi, '')) && /^[a-z]+$/.test(all) && !/[abcxyz]/.test(all), 'password: only lower case, without the "never use" letters');
await chip('a–z').click();
check((await page.locator('[role=alert]').textContent()).includes('Pick at least one'), 'password: no groups gives a clear message');
await chip('a–z').click();
await seg('Style', 'Easy to say');
check(/^[a-z]{4}(-[a-z]{4}){3}$/.test(await first()), 'password: easy-to-say keeps the chosen groups (no capitals or digits now)', await first());
await chip('Capitals').click();
await chip('A digit').click();
await setCount(5);
const say = await values();
check(say.every((v) => /^[A-Z][a-z]{3}\d?(-[A-Z][a-z]{3}\d?){3}$/.test(v) && (v.match(/\d/g) || []).length === 1), 'password: easy-to-say parts with capitals and one digit', say[0]);
// Remembered after reload.
await page.reload();
await page.waitForSelector('[data-value]');
check((await values()).length === 5 && /-/.test(await first()), 'password: options remembered on this device');
await panel().getByText('Reset options').click();
await page.waitForTimeout(150);
check((await values()).length === 1 && (await first()).length === 20, 'password: Reset options');
// Copy, Hide, Save list.
await page.locator('#tool-actions').getByRole('button', { name: 'Copy' }).click();
check((await page.evaluate(() => navigator.clipboard.readText())) === (await first()), 'password: Copy puts it on the clipboard');
await page.getByRole('button', { name: 'Hide' }).click();
check((await page.locator('[data-value]').first().getAttribute('class')).includes('blur'), 'password: Hide blurs the value');
await setCount(30);
{
  const { path } = await action(page, 'Save list');
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  check(lines.length === 30 && new Set(lines).size === 30, 'password: Save list has 30 different lines');
}

// ── Fairness: 25,600 random digits, each digit's share within 5 standard deviations of 10% ──
await open('random-string-generator');
await seg('Characters', '0–9');
await slider(256);
await setCount(100);
{
  const digits = (await values()).join('');
  const counts = Array(10).fill(0);
  for (const c of digits) counts[c]++;
  check(digits.length === 25600 && counts.every((n) => Math.abs(n - 2560) < 260), 'random: digits come out evenly (no bias)', counts.join(','));
}

// ── Passphrase ──
await open('passphrase-generator');
let pp = await first();
check(pp.split('-').length === 6 && pp.split('-').every((w) => EFF.has(w)), 'passphrase: 6 words from the EFF list', pp);
check(Math.abs((await bits()) - 77.5) < 0.1, 'passphrase: 6 × 12.9 bits', String(await bits()));
await seg('Between words', 'Digit');
await seg('Capitals', 'Each Word');
await panel().getByText('Add a symbol').click();
await page.waitForTimeout(150);
pp = await first();
check(/^([A-Z][a-z-]+[!#$%&*+?@]?\d){5}[A-Z][a-z-]+[!#$%&*+?@]?$/.test(pp) && (pp.match(/[!#$%&*+?@]/g) || []).length === 1, 'passphrase: digits between capitalised words, one symbol', pp);
await seg('Between words', 'Nothing');
await slider(4);
pp = await first();
check(/^([A-Z][a-z-]+[!#$%&*+?@]?){4}$/.test(pp), 'passphrase: no separator forces capitals so words stay readable', pp);

// ── PIN ──
await open('pin-generator');
await setCount(300);
let pins = await values();
const weak = (p) => /^(\d)\1+$/.test(p) || '0123456789012345'.includes(p) || '9876543210987654'.includes(p) || /^(\d+)\1+$/.test(p) || ['123456', '654321', '112233', '159753'].includes(p);
check(pins.length === 300 && pins.every((p) => /^\d{6}$/.test(p) && !weak(p)) && new Set(pins).size === 300, 'pin: 300 different 6-digit PINs, none easy to guess');
await seg('Digits', '4');
pins = await values();
const yearOrDate = (p) => (+p >= 1940 && +p <= 2039) || ((+p.slice(0, 2) >= 1 && +p.slice(0, 2) <= 12 && +p.slice(2) >= 1 && +p.slice(2) <= 31) || (+p.slice(2) >= 1 && +p.slice(2) <= 12 && +p.slice(0, 2) >= 1 && +p.slice(0, 2) <= 31));
check(pins.every((p) => /^\d{4}$/.test(p) && !weak(p) && !yearOrDate(p)), 'pin: 4 digits skip years and dates');
const possible = async () => Number((await page.locator('[data-possible]').textContent()).replace(/,/g, ''));
check((await possible()) > 8000 && (await possible()) < 9500, 'pin: counts the PINs left', String(await possible()));
await panel().getByText('Skip easy-to-guess PINs').click();
await panel().getByText('No digit twice').click();
await page.waitForTimeout(200);
pins = await values();
check((await possible()) === 5040 && pins.every((p) => new Set(p).size === 4), 'pin: no digit twice gives 10×9×8×7 = 5,040');

// ── Random string ──
await open('random-string-generator');
await seg('Characters', 'My own');
await panel().getByLabel('Pick from').fill('AB');
await slider(8);
await seg('Split with dashes every', '4');
await panel().getByLabel('Start with').fill('X-');
await page.waitForTimeout(150);
check((await values()).every((v) => /^X-[AB]{4}-[AB]{4}$/.test(v)), 'random string: own characters, dashes and prefix', await first());
await seg('Characters', '0–9');
await slider(1);
await setCount(25);
{
  const v = await values();
  check(v.length === 10 && new Set(v).size === 10 && (await page.getByText('only 10 different ones are possible').count()) === 1, 'random string: "no value twice" stops at what is possible');
}

// ── Secret key ──
await open('secret-key-generator');
check(/^[0-9a-f]{64}$/.test(await first()) && (await bits()) === 256, 'secret key: 256-bit hex by default');
await seg('Size', '512');
check(/^[0-9a-f]{128}$/.test(await first()), 'secret key: 512 bits is 128 hex digits');
await seg('Size', '256');
await seg('Written as', 'Base64 URL');
check(/^[A-Za-z0-9_-]{43}$/.test(await first()), 'secret key: Base64 URL has no + / =', await first());
await seg('Written as', 'Base32');
check(/^[A-Z2-7]{52}$/.test(await first()), 'secret key: Base32', await first());
await seg('Ready to paste as', '.env line');
check(/^SECRET_KEY=[A-Z2-7]{52}$/.test(await first()), 'secret key: .env line');
await seg('Ready to paste as', 'JSON');
await panel().getByLabel('Name').fill('JWT_SECRET');
await page.waitForTimeout(150);
check(/^[A-Z2-7]{52}$/.test(JSON.parse(await first()).JWT_SECRET), 'secret key: JSON with my own name');
await seg('Ready to paste as', 'Key only');
await panel().getByRole('button', { name: 'API key' }).click();
await page.waitForTimeout(150);
check(/^sk_[A-Za-z0-9_-]{32}$/.test(await first()), 'secret key: API key quick pick', await first());

// ── Hex ──
await open('random-hex-generator');
check((await values()).every((v) => /^[0-9a-f]{32}$/.test(v)), 'hex: 32 digits by default');
await seg('Style', '#Colour');
check((await values()).every((v) => /^#[0-9a-f]{6}$/.test(v)), 'hex: colours');
await seg('Style', 'aa:bb');
await slider(12);
await panel().getByText('Capital letters').click();
await page.waitForTimeout(150);
check((await values()).every((v) => /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/.test(v)), 'hex: byte pairs with colons, in capitals', await first());
await seg('Style', '0x…');
check((await values()).every((v) => /^0x[0-9A-F]{12}$/.test(v)), 'hex: 0x prefix');

// ── Base64 ──
await open('random-base64');
{
  const v = await first();
  check(Buffer.from(v, 'base64').length === 32 && v.endsWith('='), 'base64: 32 random bytes, padded');
}
await seg('Alphabet', 'URL-safe - _');
await panel().getByText('Pad with =').click();
await slider(1024);
await seg('Break lines every', '64');
{
  const v = await first();
  const lines = v.split('\n');
  check(!/[+/=]/.test(v) && lines.every((l) => l.length <= 64) && Buffer.from(lines.join(''), 'base64url').length === 1024, 'base64: URL-safe, unpadded, 64-character lines, 1024 bytes');
}

await finish(browser, errors);
