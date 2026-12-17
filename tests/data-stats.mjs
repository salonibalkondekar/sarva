// Statistics tools. Needs the dev server (npm run dev).
import { start, openTool, check, finish, upload, action, fx } from './lib.mjs';
import { readFileSync } from 'node:fs';

const { browser, page, errors } = await start();
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const box = (name) => page.getByRole('textbox', { name, exact: true });
const settle = () => page.waitForTimeout(350);
const ready = 'main textarea';
const stat = async (label) => (await page.locator(`[data-stat="${label}"]`).first().textContent()).replace(label, '').trim();
const num = (t) => parseFloat(t.replace(/,/g, '').replace(/^[^0-9.-]+/, ''));
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Expected values worked out here, independently (Excel's definitions).
const xs = readFileSync(fx('numbers.txt'), 'utf8').trim().split('\n').map(Number);
const n = xs.length;
const mean = xs.reduce((a, b) => a + b, 0) / n;
const ss = xs.reduce((a, x) => a + (x - mean) ** 2, 0);
const sdS = Math.sqrt(ss / (n - 1));
const sdP = Math.sqrt(ss / n);
const sorted = [...xs].sort((a, b) => a - b);
const inc = (p) => { const h = (n - 1) * p; const l = Math.floor(h); return sorted[l] + (h - l) * ((sorted[l + 1] ?? sorted[l]) - sorted[l]); };
const skew = (n / ((n - 1) * (n - 2))) * xs.reduce((a, x) => a + ((x - mean) / sdS) ** 3, 0);

// ---- Statistics calculator
await openTool(page, 'statistics-calculator', ready);
await upload(page, 'numbers.txt');
await settle();
check((await stat('Count')) === '15' && (await stat('Sum')).startsWith('325'), 'stats: count and sum');
check(near(num(await stat('Average (mean)')), mean) && (await stat('Median')) === String(inc(0.5)), 'stats: mean and median', `${await stat('Average (mean)')} ${await stat('Median')}`);
check(near(num(await stat('Standard deviation')), sdS) && (await stat('Standard deviation')).includes('sample'), 'stats: sample standard deviation (STDEV.S)', await stat('Standard deviation'));
check((await stat('Mode')).includes('15') && (await stat('Mode')).includes('3 times'), 'stats: mode and how often', await stat('Mode'));
check(near(num(await stat('Lower quartile (Q1)')), inc(0.25)) && near(num(await stat('Upper quartile (Q3)')), inc(0.75)), 'stats: quartiles match Excel QUARTILE.INC');
check((await stat('Outliers')).includes('30, 95'), 'stats: outliers beyond 1.5 × IQR', await stat('Outliers'));
check(near(num(await stat('Skewness')), skew), 'stats: skewness matches Excel SKEW', `${await stat('Skewness')} vs ${skew}`);
const bins = await page.locator('[data-bin]').evaluateAll((els) => els.reduce((a, e) => a + Number(e.getAttribute('data-bin')), 0));
check(bins === 15, 'stats: histogram holds every value', String(bins));
await radio('Everything');
await settle();
check(near(num(await stat('Standard deviation')), sdP) && (await stat('Standard deviation')).includes('population'), 'stats: population standard deviation (STDEV.P)', await stat('Standard deviation'));
await radio('All');
await settle();
check((await stat('Average (mean)')) === String(+mean.toPrecision(15)), 'stats: all decimals', await stat('Average (mean)'));
const r = await action(page, /Save \.csv/);
const rep = readFileSync(r.path, 'utf8').trim().split('\n');
check(rep[0] === 'Figure,Value,Note' && rep.length === 22, 'stats: report saved', String(rep.length));
await box('Numbers').fill('1,234.50\n2,000\n3\n');
await settle();
check(num(await stat('Sum')) === 3237.5, 'stats: thousands commas understood, one number per line', await stat('Sum'));
await box('Numbers').fill('4, 8, 15 16;23\t42');
await settle();
check((await stat('Count')) === '6' && num(await stat('Average (mean)')) === 18, 'stats: commas, spaces, semicolons and tabs');
await box('Numbers').fill('5 7 N/A 9 $12 40%');
await settle();
check((await stat('Count')) === '5' && (await page.locator('[data-skipped]').textContent()).includes('“N/A”'), 'stats: currency and % read, words left out and listed', await page.locator('[data-skipped]').textContent());
await upload(page, 'sales.csv');
await settle();
check((await page.getByLabel('Column').inputValue()) === '3' && (await stat('Count')) === '60' && num(await stat('Sum')) === 1450, 'stats: a CSV gives a column choice, numbers column picked', `${await page.getByLabel('Column').inputValue()} ${await stat('Count')} ${await stat('Sum')}`);
await page.getByLabel('Column').selectOption({ label: 'Revenue' });
await settle();
const rev = readFileSync(fx('sales.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')[4]).filter(Boolean).map((v) => Number(v.replace('$', '')));
check(near(num(await stat('Sum')), rev.reduce((a, b) => a + b, 0)), 'stats: money column summed', await stat('Sum'));

// ---- Standard deviation
await openTool(page, 'standard-deviation-calculator', ready);
await upload(page, 'numbers.txt');
await settle();
check(near(num((await stat('Standard deviation (sample, s)')).split('the other')[0]), sdS), 'sd: sample result', await stat('Standard deviation (sample, s)'));
check((await page.getByRole('table', { name: 'Working' }).locator('tbody tr').count()) === 15 && near(num(await page.getByRole('table', { name: 'Working' }).locator('tfoot td').nth(2).textContent()), ss), 'sd: working shows every square and their total');
check((await page.locator('[data-working]').textContent()).includes('15 − 1 = 14'), 'sd: divides by n − 1 for a sample');
await radio('Everything');
await settle();
check(near(num((await stat('Standard deviation (population, σ)')).split('the other')[0]), sdP) && (await page.locator('[data-working]').textContent()).includes('the count, 15'), 'sd: population result and working');
await box('Numbers').fill('42');
await radio('A sample');
await settle();
check((await stat('Standard deviation (sample, s)')).includes('needs at least 2 numbers'), 'sd: one number explained');

// ---- Percentile
await openTool(page, 'percentile-calculator', ready);
await upload(page, 'numbers.txt');
await settle();
const pv = async (p) => (await page.locator(`[data-p="${p}"] td`).nth(1).textContent()).trim();
check(near(num(await pv(90)), inc(0.9)) && near(num(await pv(25)), inc(0.25)) && near(num(await pv(99)), inc(0.99)), 'percentile: inclusive matches PERCENTILE.INC', `${await pv(90)} ${await pv(99)}`);
await radio('Exclusive');
await settle();
check(num(await pv(90)) === 56 && (await pv(99)) === 'too few values', 'percentile: exclusive matches PERCENTILE.EXC, and says when it cannot', `${await pv(90)} ${await pv(99)}`);
await radio('Nearest');
await settle();
check((await pv(90)) === '30', 'percentile: nearest rank is one of the values');
await box('Percentiles').fill('5th, 33%, 50');
await settle();
check((await page.locator('[data-p]').count()) === 3 && (await page.locator('[data-p="33"]').count()) === 1, 'percentile: your own list, with th and %');
await box('Where does this value rank?').fill('18');
await settle();
check((await page.locator('[data-rank]').textContent()).includes('63.3% of the 15 values are below it'), 'percentile: rank of a value', await page.locator('[data-rank]').textContent());
check((await page.locator('[data-boxplot]').count()) === 1, 'percentile: box plot drawn');

await finish(browser, errors, 'statistics');
