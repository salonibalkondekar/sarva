// Calculators & Utilities: random tools, screen and print sizes, health and household costs.
import { start, BASE, check, finish, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start({ context: { timezoneId: 'Asia/Kolkata', locale: 'en-GB' } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });
const main = () => page.locator('section[aria-label="Calculator"]');
const panel = () => page.locator('aside[aria-label]');
const shot = (n) => page.screenshot({ path: out(`util-${n}.png`) });
const txt = async (sel) => ((await page.locator(sel).first().textContent()) ?? '').trim();
const all = async (sel) => (await page.locator(sel).allTextContents()).map((s) => s.trim());
const answer = () => txt('[data-answer] [data-value]');
const sub = () => txt('[data-answer] [data-sub]');
const row = (key) => txt(`[data-row="${key}"] dd`);
const stat = (key) => txt(`[data-stat="${key}"] [data-value]`);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const seg = (legend, label, scope = page) => scope.locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${esc(label)}$`) }).first().click();
const fill = async (label, v, scope = main()) => {
  await scope.getByLabel(label, { exact: true }).fill(String(v));
  await page.waitForTimeout(60);
};
const go = async () => {
  await page.locator('[data-go]').click();
  await page.waitForTimeout(60);
};
const open = async (slug, ready = 'section[aria-label="Calculator"] input, section[aria-label="Calculator"] button') => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:')).forEach((k) => localStorage.removeItem(k)));
  await page.evaluate(() => localStorage.setItem('sarva:calc:currency', 'INR'));
  await page.reload();
  await page.waitForSelector(ready, { timeout: 15000 });
  await page.waitForTimeout(150);
};

// ── Random number generator ──
await open('random-number-generator');
let n = Number(await txt('[data-n]'));
check(Number.isInteger(n) && n >= 1 && n <= 100, 'rng: a whole number from 1 to 100', n);
await fill('From', 1);
await fill('To', 10);
await fill('How many', 10);
await go();
let list = (await all('[data-list] [data-n]')).map(Number);
check(list.length === 10 && new Set(list).size === 10 && list.every((x) => x >= 1 && x <= 10), 'rng: no repeats gives each of 1–10 once', list.join(','));
await panel().getByLabel('Sort smallest first').check();
await page.waitForTimeout(60);
list = (await all('[data-list] [data-n]')).map(Number);
check(list.join(',') === '1,2,3,4,5,6,7,8,9,10', 'rng: sorted smallest first', list.join(','));
await panel().getByLabel('Seed (optional)').fill('sarva');
await page.waitForTimeout(60);
await fill('To', 1000);
await fill('How many', 5);
await go();
const seeded1 = (await all('[data-list] [data-n]')).join(',');
await go();
const seeded2 = (await all('[data-list] [data-n]')).join(',');
check(seeded1 === seeded2 && seeded1.split(',').length === 5, 'rng: the same seed draws the same numbers', `${seeded1} / ${seeded2}`);
await panel().getByLabel('Seed (optional)').fill('');
await panel().getByLabel('Decimal places').fill('2');
await fill('How many', 1);
await fill('From', 0);
await fill('To', 1);
await go();
check(/^0\.\d{2}$|^1\.00$/.test(await txt('[data-n]')), 'rng: two decimal places', await txt('[data-n]'));
// Fairness: 1,800 draws of 1–6 should land close to 300 each.
await panel().getByLabel('Sort smallest first').uncheck();
await panel().getByLabel('Decimal places').fill('0');
await panel().getByLabel('No repeats').uncheck();
await fill('From', 1);
await fill('To', 6);
await fill('How many', 1800);
await go();
list = (await all('[data-list] [data-n]')).map(Number);
const counts = [1, 2, 3, 4, 5, 6].map((d) => list.filter((x) => x === d).length);
check(list.length === 1800 && counts.every((c) => c > 230 && c < 370), 'rng: 1,800 rolls of 1–6 come out even', counts.join(','));

// ── Random name generator ──
await open('random-name-generator', '[data-name]');
check((await page.locator('[data-name]').count()) === 10, 'names: ten names to start');
check((await all('[data-name]')).every((x) => /^\S+ \S+$/.test(x)), 'names: first name and surname');
await panel().getByLabel('How many').fill('300');
await page.waitForTimeout(150);
const names = await all('[data-name]');
const firsts = {};
names.forEach((x) => (firsts[x.split(' ')[0]] = (firsts[x.split(' ')[0]] ?? 0) + 1));
const top = Math.max(...Object.values(firsts));
check(names.length === 300 && new Set(names).size === 300, 'names: 300 names, none repeated', names.length);
check(top <= 15 && Object.keys(firsts).length > 45, 'names: first names spread evenly', `top ${top}, ${Object.keys(firsts).length} different`);
await panel().getByLabel('How many').fill('10');
await seg('Names for', 'Girls', panel());
await page.waitForTimeout(100);
const girls = await all('[data-name]');
check(girls.every((x) => !/^(Aarav|Arjun|Kabir|Rohan|Ayaan|Dev|Vihaan) /.test(x)), 'names: girls only', girls.join(', '));
await page.locator('fieldset', { hasText: 'Names from' }).getByRole('button', { name: 'Japanese' }).click();
await page.waitForTimeout(100);
check((await all('[data-name]')).some((x) => /(Sato|Suzuki|Takahashi|Tanaka|Watanabe|Ito|Yamamoto|Nakamura|Kobayashi|Kato|Yoshida|Yamada|Sasaki|Yamaguchi|Matsumoto|Inoue|Kimura|Hayashi|Shimizu|Yamazaki|Mori|Abe|Ikeda|Hashimoto|Ishikawa)$/.test(x)), 'names: Japanese names', (await all('[data-name]')).join(', '));
await seg('Make', 'Usernames');
await page.waitForTimeout(100);
check((await all('[data-name]')).every((x) => /^[a-z]+_[a-z]+\d{1,3}$/.test(x)), 'names: usernames', (await all('[data-name]')).slice(0, 3).join(', '));
await seg('Make', 'Team names');
await page.waitForTimeout(100);
check((await all('[data-name]')).every((x) => /^The [A-Z][a-z]+ [A-Z][a-z]+s$/.test(x)), 'names: team names', (await all('[data-name]')).slice(0, 3).join(', '));

// ── Random picker ──
await open('random-picker');
await fill('How many to pick', 3);
await go();
const picked = await all('[data-picked]');
const people = ['Asha', 'Ravi', 'Meera', 'Kabir', 'Zoya', 'Arjun', 'Priya', 'Dev'];
check(picked.length === 3 && new Set(picked).size === 3 && picked.every((x) => people.includes(x)), 'picker: three different winners', picked.join(', '));
await fill('How many to pick', 1);
await panel().getByLabel('Take picked ones off the list').check();
await go();
const first = (await all('[data-picked]'))[0];
check(!(await main().locator('textarea').inputValue()).split('\n').includes(first) && (await main().getByText('List (7)').count()) === 1, 'picker: winner taken off the list', first);
await go();
check((await txt('[data-history]')).includes(first), 'picker: keeps a history of winners', await txt('[data-history]'));
await open('random-picker');
await seg('Do', 'Make teams');
await fill('Number of teams', 3);
await go();
const teams = await page.locator('[data-team]').evaluateAll((els) => els.map((e) => e.querySelectorAll('li').length));
check(teams.length === 3 && teams.reduce((a, b) => a + b, 0) === 8 && Math.max(...teams) - Math.min(...teams) <= 1, 'picker: 8 people in 3 even teams', teams.join(','));
await seg('Do', 'Shuffle the order');
await go();
const order = await all('[data-ordered]');
check(order.length === 8 && [...order].sort().join() === [...people].sort().join(), 'picker: shuffle keeps everyone once', order.join(', '));

// ── Dice roller and coin flip ──
await open('dice-roller');
const diceBox = () => main().getByRole('textbox', { name: 'Dice' });
const roll = async (v) => {
  await diceBox().fill(v);
  await page.waitForTimeout(60);
};
await roll('3d6+2');
await go();
let dice = await page.locator('[data-dice] [data-die]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-die'))));
let total = Number(await txt('[data-total]'));
check(dice.length === 3 && dice.every((d) => d >= 1 && d <= 6) && total === dice.reduce((a, b) => a + b, 0) + 2, 'dice: 3d6+2 adds up', `${dice} → ${total}`);
await roll('2d20-1d4');
await go();
dice = await page.locator('[data-dice] [data-die]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-die'))));
check(dice.length === 3, 'dice: mixed dice 2d20-1d4', dice.join(','));
await roll('banana');
check((await main().getByRole('alert').count()) === 1, 'dice: nonsense is flagged');
await page.locator('[data-quick]').getByRole('button', { name: 'd20', exact: true }).click();
await go();
total = Number(await txt('[data-total]'));
check(['1d20', 'd20'].includes(await diceBox().inputValue()), 'dice: quick button fills d20', await diceBox().inputValue());
check(total >= 1 && total <= 20, 'dice: d20 rolls 1–20', total);
await seg('Roll', 'Coin flip');
await fill('Coins', 10);
await go();
const coins = await page.locator('[data-coin]').count();
check(coins === 10, 'coins: ten coins flipped', coins);
const tally = (await txt('[data-tally]')).match(/(\d+) heads, (\d+) tails/);
check(tally && Number(tally[1]) + Number(tally[2]) === 10, 'coins: tally counts every flip', await txt('[data-tally]'));
await page.locator('body').click({ position: { x: 700, y: 850 } });
await page.keyboard.press('Space');
await page.waitForTimeout(80);
const tally2 = (await txt('[data-tally]')).match(/(\d+) heads, (\d+) tails/);
check(tally2 && Number(tally2[1]) + Number(tally2[2]) === 20, 'coins: Space flips again', await txt('[data-tally]'));

// ── Random colour generator ──
await open('random-color-generator', '[data-swatch]');
const sw = () => all('[data-swatch] [data-value]');
let colours = await sw();
check(colours.length >= 1 && colours.every((c) => /^#[0-9A-F]{6}$/i.test(c)), 'colour: HEX values', colours.join(' '));
await panel().getByLabel('How many').fill('6');
await page.waitForTimeout(100);
colours = await sw();
await page.locator('[data-swatch]').first().getByRole('button', { name: /^Keep / }).click();
await go();
const after = await sw();
check(after.length === 6 && after[0] === colours[0] && after.slice(1).join() !== colours.slice(1).join(), 'colour: kept colour stays, others change', `${colours[0]} → ${after[0]}`);
await seg('Show as', 'RGB', panel());
await page.waitForTimeout(80);
check((await sw()).every((c) => /^rgb\(\d{1,3}, ?\d{1,3}, ?\d{1,3}\)$/.test(c)), 'colour: RGB format', (await sw())[0]);

// ── Aspect ratio ──
await open('aspect-ratio-calculator');
await fill('Width', 1920);
await fill('Height', 1080);
check((await stat('ratio')) === '16 : 9', 'aspect: 1920×1080 is 16 : 9', await stat('ratio'));
await fill('New width', 1280);
check((await main().getByLabel('New height', { exact: true }).inputValue()) === '720', 'aspect: 1280 wide → 720 high', await main().getByLabel('New height', { exact: true }).inputValue());
await fill('New height', 1440);
check((await main().getByLabel('New width', { exact: true }).inputValue()) === '2560', 'aspect: 1440 high → 2560 wide');
await fill('Width', 2560);
await fill('Height', 1080);
check((await stat('ratio')) === '64 : 27' && (await stat('named')).startsWith('21:9'), 'aspect: 2560×1080 is "21:9" (really 64:27)', `${await stat('ratio')} / ${await stat('named')}`);
await page.locator('[data-presets]').getByRole('button', { name: '4:3', exact: true }).click();
await page.waitForTimeout(60);
check((await stat('ratio')) === '4 : 3', 'aspect: 4:3 preset', await stat('ratio'));

// ── DPI and print size ──
await open('dpi-calculator');
await fill('Width', 4000);
await fill('Height', 3000);
await fill('Print resolution', 300);
check((await answer()) === '33.9 cm × 25.4 cm', 'dpi: 4000×3000 at 300 DPI is 33.9 × 25.4 cm', await answer());
check((await row('at-150')) === '67.7 cm × 50.8 cm', 'dpi: 150 DPI size', await row('at-150'));
await seg('Sizes in', 'inches', panel());
await page.waitForTimeout(60);
check((await answer()).startsWith('13.33 in × 10 in') || (await answer()).startsWith('13.3 in × 10 in'), 'dpi: in inches', await answer());
await fill('Print resolution', 120);
check((await txt('[data-quality]')).length > 0 && (await txt('[data-quality]')) !== '300 DPI: Sharp, photo quality', 'dpi: low DPI warned', await txt('[data-quality]'));
await seg('Work out', 'Screen PPI');
await page.waitForTimeout(60);
await fill('Screen width', 1920);
await fill('Screen height', 1080);
await fill('Diagonal', 24);
check((await answer()).startsWith('91.8'), 'dpi: 24" 1080p screen ≈ 91.8 PPI', await answer());

// ── Resolution ──
await open('resolution-calculator');
await fill('Width', 4032);
await fill('Height', 3024);
await fill('Box width', 1920);
await fill('Box height', 1080);
check((await answer()) === '1,440 × 1,080', 'resolution: fit 4032×3024 in 1920×1080', await answer());
await seg('Fit', 'Fill the box (edges cut)');
await page.waitForTimeout(60);
check((await answer()) === '1,920 × 1,440', 'resolution: fill the box', await answer());
check((await stat('mp')) === '12.2', 'resolution: 12.2 megapixels', await stat('mp'));
await seg('Work out', 'Scale by %');
await page.waitForTimeout(60);
await fill('Scale', 50);
check((await answer()) === '2,016 × 1,512', 'resolution: 50% of 4032×3024', await answer());

// ── BMI ──
await open('bmi-calculator');
await fill('Height', 170);
await fill('Weight', 68);
check((await answer()) === '23.5', 'bmi: 170 cm, 68 kg → 23.5', await answer());
const who = await sub();
check(/healthy/i.test(who), 'bmi: healthy on WHO cut-offs', who);
await seg('Cut-offs', 'Asian', panel());
await page.waitForTimeout(60);
check(/overweight/i.test(await sub()), 'bmi: overweight on Asian cut-offs', await sub());
await seg('Units', 'ft and st/lb', panel());
await page.waitForTimeout(60);
await fill('Height (feet)', 5);
await fill('and inches', 7);
await fill('Weight (stone)', 10);
await fill('and pounds', 10);
check((await answer()) === '23.5', 'bmi: 5 ft 7 in, 10 st 10 lb → 23.5', await answer());

// ── Calories ──
await open('calorie-calculator');
await seg('Sex', 'Female', main());
await fill('Age', 30);
await fill('Height', 163);
await fill('Weight', 60);
await main().getByRole('button', { name: 'Light: 1–3 days a week' }).click();
await page.waitForTimeout(60);
check((await answer()) === '1,800 kcal a day', 'calories: woman, 30, 163 cm, 60 kg, light → 1,800', await answer());
check((await sub()).includes('1,310'), 'calories: resting 1,310', await sub());
await seg('Sex', 'Male', main());
await page.waitForTimeout(60);
check((await answer()) === '2,030 kcal a day', 'calories: same as a man → 2,030', await answer());
await panel().getByLabel('Body fat (optional)').fill('25');
await page.waitForTimeout(60);
check((await answer()) === '1,850 kcal a day', 'calories: body fat 25% switches formula → 1,850', await answer());

// ── Fuel ──
await open('fuel-cost-calculator');
await fill('Distance', 250);
await fill('Fuel economy', 15);
await fill('Fuel price', 105);
check((await answer()) === '₹1,750.00', 'fuel: 250 km at 15 km/L, ₹105 → ₹1,750', await answer());
await main().getByLabel('Return trip (double it)').check();
await fill('People sharing', 2);
check((await answer()).includes('3,500') && (await all('[data-row] dd')).some((x) => x.includes('1,750')), 'fuel: return trip ₹3,500, ₹1,750 each', `${await answer()} | ${(await all('[data-row] dd')).join(' ')}`);
await main().getByLabel('Return trip (double it)').uncheck();
await fill('People sharing', 1);
await seg('Fuel economy as', 'L per 100 km', panel());
await fill('Fuel economy', 6);
check((await answer()) === '₹1,575.00', 'fuel: 6 L/100 km → ₹1,575', await answer());

// ── Electricity ──
await open('electricity-cost-calculator', '[data-item]');
check((await stat('month')) === '₹3,564', 'electricity: default home ₹3,564 a month', await stat('month'));
await page.getByRole('button', { name: 'Remove AC (1.5 ton)' }).click();
await page.waitForTimeout(60);
const noAc = await stat('month');
check(noAc !== '₹3,564' && Number(noAc.replace(/\D/g, '')) < 3564, 'electricity: removing the AC lowers the bill', noAc);
await fill('Price per unit (kWh)', 10, page);
const dear = await stat('month');
check(Number(dear.replace(/\D/g, '')) > Number(noAc.replace(/\D/g, '')), 'electricity: dearer units raise the bill', dear);
const heads = await page.locator('[data-items] th').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
check(heads.every((h) => h < 40), 'electricity: column headings on one line', heads.join(','));

// ── Running pace ──
await open('running-pace-calculator');
const box = (name) => main().getByRole('textbox', { name, exact: true });
await box('Distance').fill('10');
await box('Time').fill('55:00');
await page.waitForTimeout(60);
check((await answer()) === '5:30 /km', 'pace: 10 km in 55:00 → 5:30 /km', await answer());
check((await row('race-10K')) === '55:00', 'pace: 10K prediction is the same race', await row('race-10K'));
await main().getByRole('button', { name: 'Half marathon', exact: true }).click();
await page.waitForTimeout(60);
check((await answer()) === '2:36 /km', 'pace: 55:00 for a half marathon → 2:36 /km', await answer());
await box('Time').fill('1:45:00');
await page.waitForTimeout(60);
check((await answer()) === '4:59 /km', 'pace: half in 1:45:00 → 4:59 /km', await answer());
await seg('Distance in', 'miles', panel());
await page.waitForTimeout(60);
check(/ \/mi$/.test(await answer()), 'pace: switches to per mile', await answer());

// ── Phones ──
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['random-number-generator', 'random-picker', 'dice-roller', 'electricity-cost-calculator', 'running-pace-calculator', 'calorie-calculator', 'resolution-calculator']) {
  await open(slug);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await shot('everyday-phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors);
