// Calculators & Utilities: maths. Expected answers are worked out here with Node's own maths and BigInt.
import { start, BASE, check, finish, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });
const main = () => page.locator('section[aria-label="Calculator"]');
const panel = () => page.locator('aside[aria-label]');
const shot = (n) => page.screenshot({ path: out(`util-${n}.png`) });
const seg = (legend, label, scope = panel()) => scope.locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`) }).click();
const field = (label) => main().getByLabel(label, { exact: true });
const fill = async (loc, v) => {
  await loc.fill(String(v));
  await page.waitForTimeout(120);
};
const stat = async (key) => ((await page.locator(`[data-stat="${key}"] [data-value]`).textContent()) ?? '').trim();
const row = async (key) => ((await page.locator(`[data-row="${key}"] dd`).textContent()) ?? '').trim();
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await page.waitForSelector('section[aria-label="Calculator"]');
  await page.waitForTimeout(300);
};
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const key = (name) => main().getByRole('button', { name, exact: true }).click();

// ── Scientific calculator ──
await open('scientific-calculator');
const sum = page.getByLabel('Sum', { exact: true });
for (const k of ['7', 'Multiply', '8', 'Plus', '2', 'Equals']) await key(k);
check((await sum.inputValue()) === '58' && (await page.locator('[data-entry]').count()) === 1, 'calc: 7 × 8 + 2 = 58 by tapping keys, into history');
await key('Minus');
await key('8');
check((await page.locator('[data-preview]').textContent()) === '= 50', 'calc: carries on from the answer, live preview');
await key('Equals');
await sum.fill('');
await sum.type('(1+2)*3^2');
check((await page.locator('[data-preview]').textContent()) === '= 27', 'calc: typing brackets and powers');
await sum.press('Enter');
await sum.fill('0.1+0.2');
check((await page.locator('[data-preview]').textContent()) === '= 0.3' && (await page.locator('[data-fraction]').textContent()) === '= 3/10', 'calc: 0.1 + 0.2 = 0.3 (no float noise), also as a fraction');
await sum.fill('2/0');
await sum.press('Enter');
check(/divide by zero/.test(await page.locator('[data-error]').textContent()), 'calc: dividing by zero is explained');
await sum.fill('(2+3');
check(/bracket/.test(await page.locator('[data-display]').textContent()), 'calc: open bracket is pointed out');
await seg('Keys', 'Scientific');
await sum.fill('sin(30)+cos(60)');
check((await page.locator('[data-preview]').textContent()) === '= 1', 'calc: sin 30° + cos 60° = 1 in degrees');
await seg('Angles', 'Rad');
await sum.fill('sin(pi/2)');
check((await page.locator('[data-preview]').textContent()) === '= 1', 'calc: sin(π/2) = 1 in radians');
await sum.fill('');
await key('Second functions');
await key('Inverse sine');
await sum.type('1)');
check((await sum.inputValue()) === 'asin(1)' && (await page.locator('[data-preview]').textContent()) === `= ${Number(Math.PI / 2).toPrecision(12).replace(/0+$/, '')}`, 'calc: 2nd gives inverse trig', await page.locator('[data-preview]').textContent());
await key('Second functions');
await sum.fill('5!');
await sum.press('Enter');
await key('Memory add');
await sum.fill('ans/4');
check((await page.locator('[data-preview]').textContent()) === '= 30' && (await page.locator('[data-memory]').textContent()).includes('120'), 'calc: factorial, Ans and memory');
await sum.fill('log(8,2)+ln(e)+nCr(5,2)');
check((await page.locator('[data-preview]').textContent()) === '= 14', 'calc: log base 2, ln and nCr');
await seg('Answer', '× 10ⁿ');
await sum.fill('6.02e23*2');
check((await page.locator('[data-preview]').textContent()) === '= 1.204 × 10²⁴', 'calc: scientific notation answers');
await seg('Answer', 'Auto');
await page.reload();
await page.waitForTimeout(400);
check((await page.locator('[data-entry]').count()) >= 3, 'calc: history stays after reload');
await page.locator('[data-entry] button').first().click();
check((await sum.inputValue()).length > 0, 'calc: clicking history reuses the sum');
await shot('scientific');
await open('scientific-calculator-pro');
check((await main().getByRole('button', { name: 'Sine', exact: true }).count()) === 1, 'calc pro: opens with the full keypad');

// ── Percentages ──
await open('percentage-calculator');
const card = (id) => page.locator(`[data-card="${id}"] [data-value]`).textContent();
check((await card('of')) === '36' && (await card('what-pct')) === '15%' && (await card('whole')) === '240' && (await card('change')) === '276', 'percent: all four questions on one page');
await page.locator('[data-card="change"] label', { hasText: 'Decrease' }).click();
check((await card('change')) === '204', 'percent: decrease by 15%');
await page.locator('[data-card="of"]').getByLabel('Percent').fill('17.5');
check((await card('of')) === '42', 'percent: 17.5% of 240');
await open('percentage-change');
check((await stat('change')) === '+25%' && (await row('back')).startsWith('−20%'), 'percent change: 80 → 100 is +25%, back is −20%');
await fill(field('To'), 60);
check((await stat('change')) === '−25%', 'percent change: decrease');
await fill(field('From'), 0);
check((await main().getByRole('alert').count()) === 1, 'percent change: from 0 is explained');

// ── Ratio and proportion ──
await open('ratio-calculator');
check((await stat('simple')) === '16 : 9', 'ratio: 1920:1080 → 16:9');
await fill(field('Ratio'), '1.5 : 2.25 : 3');
check((await stat('simple')) === '2 : 3 : 4', 'ratio: decimals simplified');
await seg('Do', 'Share out');
await fill(field('Total to share'), 900);
check((await row('part-0')) === '200' && (await row('part-2')) === '400', 'ratio: share 900 as 2:3:4');
await seg('Do', 'Scale');
await fill(field('Ratio'), '16:9');
await fill(field('Becomes'), 1280);
check((await stat('scaled')) === '1,280 : 720', 'ratio: scale 16:9 to 1280 wide');
await open('proportion-calculator');
check((await page.locator('[data-cell="d"]').inputValue()) === '20', 'proportion: 3/4 = 15/d gives 20');
await page.locator('[data-cell="d"]').fill('21');
await page.locator('[data-cell="d"]').fill('20');
await page.locator('[data-cell="a"]').fill('');
await page.waitForTimeout(150);
check((await page.locator('[data-cell="a"]').inputValue()) === '3', 'proportion: solves whichever box is empty');

// ── Averages ──
await open('average-calculator');
check((await stat('mean')) === '19.28571429' && (await stat('median')) === '18' && (await stat('mode')) === '15', 'average: mean, median, mode', await stat('mean'));
await fill(field('Numbers'), '2 8\n4, 16; 1');
{
  const geo = Math.exp((Math.log(2) + Math.log(8) + Math.log(4) + Math.log(16) + Math.log(1)) / 5);
  check((await stat('mean')) === '6.2' && (await row('geo')) === String(Number(geo.toPrecision(10))) && (await stat('mode')) === 'None', 'average: any separators, geometric mean', await row('geo'));
}
await fill(field('Numbers'), '1 2 x 3');
check((await main().getByRole('alert').textContent()).includes('x'), 'average: says which items aren’t numbers');
await open('weighted-average');
check((await stat('avg')) === String((78 * 30 + 65 * 20 + 84 * 50) / 100), 'weighted: grades by weight', await stat('avg'));

// ── Primes, GCD, factorial ──
await open('prime-number-checker');
const answer = () => page.locator('[data-answer] [data-value]').textContent();
check((await answer()) === '2,027 is prime' && (await row('prev')) === '2,017' && (await row('next')) === '2,029', 'prime: 2027 with neighbours');
await fill(field('Number'), '600851475143');
check((await answer()).includes('not prime') && (await row('factors')) === '71 × 839 × 1,471 × 6,857', 'prime: factorises 600,851,475,143');
await fill(field('Number'), String(2n ** 127n - 1n));
check((await answer()).endsWith('is prime'), 'prime: 2^127 − 1 is prime');
await fill(field('Number'), '561');
check((await answer()).includes('not prime') && (await row('factors')) === '3 × 11 × 17', 'prime: Carmichael number 561 caught');
await fill(field('Number'), '360');
check((await row('factors')) === '2³ × 3² × 5' && (await row('count')) === '24', 'prime: powers and divisor count for 360');
await seg('Do', 'List primes');
check((await page.locator('[data-list] h2').textContent()) === '25 primes', 'prime: 25 primes up to 100');
await open('gcd-and-lcm-calculator');
check((await stat('gcd')) === '6' && (await stat('lcm')) === '5,040', 'gcd/lcm: 48, 180, 210');
await fill(field('Numbers'), '123456789012345678901234567890, 987654321098765432109876543210');
{
  const g = (a, b) => (b ? g(b, a % b) : a);
  const A = 123456789012345678901234567890n, B = 987654321098765432109876543210n;
  check((await stat('gcd')).replace(/,/g, '') === String(g(A, B)) && (await stat('lcm')).replace(/,/g, '') === String((A / g(A, B)) * B), 'gcd/lcm: 30-digit numbers exactly');
}
await open('factorial-calculator');
check((await stat('value')) === '1.55112 × 10²⁵' && (await stat('zeros')) === '6', '25! and its zeros', await stat('value'));
await fill(field('n'), 1000);
{
  let f = 1n;
  for (let i = 2n; i <= 1000n; i++) f *= i;
  await page.locator('[data-exact]').getByRole('button', { name: 'Copy' }).click();
  check((await clip()) === String(f) && (await stat('digits')) === '2,568' && (await stat('zeros')) === '249', '1000!: all 2,568 digits exact');
}
await seg('Kind', 'n!!');
await fill(field('n'), 9);
check((await stat('value')) === '945', '9!! = 945');

// ── Powers, logs, modulo ──
await open('exponent-and-root-calculator');
check((await stat('power')) === '1,024', 'power: 2^10');
await fill(field('Exponent (power)'), 100);
await page.locator('[data-exact]').getByRole('button', { name: 'Copy' }).click();
check((await clip()) === String(2n ** 100n), 'power: 2^100 exact');
await seg('Work out', 'Root ⁿ√x');
check((await stat('root')) === '5' && /perfect cube/.test(await row('check')), 'root: cube root of 125 is a perfect cube');
await fill(field('Number'), -27);
check((await stat('root')) === '-3' || (await stat('root')) === '−3', 'root: cube root of −27', await stat('root'));
await fill(field('Root (2 = square, 3 = cube)'), 2);
check((await main().getByRole('alert').count()) === 1, 'root: even root of a negative is explained');
await open('logarithm-calculator');
check((await stat('log')) === '3' && (await row('log2')) === String(Number(Math.log2(1000).toPrecision(12))), 'log: log₁₀ 1000 = 3, with log₂');
await seg('Base', 'Other');
await panel().getByLabel('Base', { exact: true }).fill('3');
await fill(field('Number'), 81);
check((await stat('log')) === '4', 'log: base 3 of 81');
await open('modulo-calculator');
check((await stat('mod')) === '3' && (await row('trunc')).startsWith('−2'), 'mod: −17 mod 5 = 3 (maths), −2 in C/JavaScript');
await seg('Work out', 'aᵉ mod n');
await fill(field('Number (a)'), 4);
await fill(field('Power (e)'), 13);
await fill(field('Divide by (n)'), 497);
check((await stat('pow')) === '445', 'mod: 4^13 mod 497 = 445');
await fill(field('Power (e)'), '1000000000000000000000');
check((await stat('pow')).length > 0, 'mod: huge powers are instant');

// ── Quadratic and fractions ──
await open('quadratic-equation-solver');
check((await stat('roots')) === 'x = −2, x = 5' && (await row('factored')) === '(x + 2)(x − 5)' && (await row('vertex')).startsWith('(3/2, −49/4)'), 'quadratic: x² − 3x − 10 = 0', await stat('roots'));
check((await page.locator('[data-plot] circle').count()) === 3, 'quadratic: graph marks both roots and the vertex');
await fill(field('b (x)'), 2);
await fill(field('c'), 5);
check((await stat('roots')) === 'x = −1 ± 2i', 'quadratic: complex roots', await stat('roots'));
await fill(field('a (x²)'), 2);
await fill(field('b (x)'), -4);
await fill(field('c'), 2);
check((await stat('roots')) === 'x = 1' && (await row('factored')) === '2(x − 1)²', 'quadratic: double root', await stat('roots'));
await shot('quadratic');
await open('fraction-calculator');
check((await stat('fraction')) === '9/4' && (await stat('mixed')) === '2 1/4' && (await stat('decimal')) === '2.25', 'fraction: 1 1/2 + 3/4');
await seg('Operation', '÷', main());
await fill(field('Second'), '2/3');
check((await stat('fraction')) === '9/4' && (await row('div')).includes('3/2'), 'fraction: 1 1/2 ÷ 2/3 = 9/4', await stat('fraction'));
await fill(field('Second'), '0');
check(/divide by zero/i.test(await main().textContent()), 'fraction: dividing by 0 explained');
await seg('Do', 'Convert one');
await fill(field('Fraction or decimal'), '0.1(6)');
check((await stat('fraction')) === '1/6' && (await stat('decimal')) === '0.1(6)', 'fraction: repeating decimal 0.1(6) = 1/6');
await fill(field('Fraction or decimal'), '1/7');
check((await stat('decimal')) === '0.(142857)', 'fraction: 1/7 repeats 142857');

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['scientific-calculator-pro', 'percentage-calculator', 'proportion-calculator', 'gcd-and-lcm-calculator', 'quadratic-equation-solver', 'fraction-calculator', 'factorial-calculator']) {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForTimeout(500);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await page.goto(`${BASE}/tools/scientific-calculator-pro/`);
await page.waitForTimeout(400);
await shot('scientific-phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors, 'maths');
