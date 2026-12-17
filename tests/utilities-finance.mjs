// Calculators & Utilities: finance. Every expected figure is computed here from the textbook formula.
import { readFileSync } from 'node:fs';
import { start, BASE, action, check, finish, out } from './lib.mjs';

const { browser, ctx, page, errors } = await start();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4321' });
const panel = () => page.locator('aside[aria-label]');
const shot = (n) => page.screenshot({ path: out(`util-${n}.png`) });
const seg = (legend, label, scope = panel()) => scope.locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`) }).click();
const pick = (label) => panel().getByRole('button', { name: label, exact: true }).click();
const field = (label) => page.locator('section[aria-label="Calculator"]').getByLabel(label, { exact: true });
const pfield = (label) => panel().getByLabel(label, { exact: true });
const fill = async (loc, v) => {
  await loc.fill(String(v));
  await page.waitForTimeout(120);
};
const stat = async (key) => ((await page.locator(`[data-stat="${key}"] [data-value]`).textContent()) ?? '').trim();
const sub = async (key) => ((await page.locator(`[data-stat="${key}"]`).textContent()) ?? '').trim();
const inr = (v, places = 0) => '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: places, maximumFractionDigits: places });
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.evaluate(() => {
    Object.keys(localStorage).filter((k) => k.startsWith('sarva:calc:')).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem('sarva:calc:currency', 'INR');
  });
  await page.reload();
  await page.waitForSelector('[data-inputs], [data-items]');
  await page.waitForTimeout(300);
};
const emi = (P, r, n) => { const i = r / 12; const f = (1 + i) ** n; return (P * i * f) / (f - 1); };
const clip = () => page.evaluate(() => navigator.clipboard.readText());

// ── Compound interest ──
await open('compound-interest');
check((await stat('final')) === inr(100000 * 1.02 ** 40), 'compound: ₹1L at 8% quarterly for 10 years', await stat('final'));
check((await stat('apy')) === '8.24%', 'compound: effective yearly rate', await stat('apy'));
await pick('Monthly');
check((await stat('final')) === inr(100000 * (1 + 0.08 / 12) ** 120), 'compound: monthly adding', await stat('final'));
await fill(field('Add each month'), 2000);
{
  const i = 0.08 / 12, f = (1 + i) ** 120;
  check((await stat('final')) === inr(100000 * f + (2000 * (f - 1)) / i) && (await stat('paid')) === inr(100000 + 240000), 'compound: with ₹2,000 a month', await stat('final'));
}
check((await page.locator('[data-chart] path').count()) === 20 && (await page.locator('[data-schedule] tbody tr').count()) === 10, 'compound: chart has 10 two-part bars and a 10-row table');
const ticks = await page.locator('[data-chart] svg text').allTextContents();
check(ticks.slice(0, 5).every((t) => /^₹\d+(\.\d)?[KL]?$|^₹0$|^₹\d+(\.\d+)?(L|Cr|K)$/.test(t)), 'compound: axis uses short money', ticks.slice(0, 5).join(' '));
await page.locator('[data-chart] svg rect').nth(9).hover();
check(/Total/.test(await page.locator('[data-tip]').textContent()), 'compound: hover shows the year’s figures');
await shot('compound');

// ── Simple interest ──
await open('simple-interest');
check((await stat('interest')) === inr(11250, 2) && (await stat('total')) === inr(61250, 2), 'simple: ₹50,000 at 7.5% for 3 years');
await seg('Time in', 'Months');
await fill(field('Time'), 18);
check((await stat('interest')) === inr(5625, 2), 'simple: 18 months', await stat('interest'));
await seg('Time in', 'Days');
await fill(field('Time'), 90);
await seg('Days in a year', '360 (banks)');
check((await stat('interest')) === inr(937.5, 2), 'simple: 90 days on a 360-day year', await stat('interest'));

// ── CAGR ──
await open('cagr-calculator');
check((await stat('cagr')) === `${(((250000 / 100000) ** (1 / 5) - 1) * 100).toFixed(2)}%`, 'cagr: 1L → 2.5L in 5 years', await stat('cagr'));
await seg('Find', 'End value');
check((await stat('end')) === inr(100000 * 1.12 ** 5), 'cagr: end value at 12%', await stat('end'));

// ── EMI / loan / mortgage ──
await open('emi-calculator');
check((await stat('emi')) === inr(emi(1000000, 0.085, 240), 2), 'emi: ₹10L at 8.5% for 20 years', await stat('emi'));
check((await stat('interest')) === inr(emi(1000000, 0.085, 240) * 240 - 1000000), 'emi: total interest', await stat('interest'));
await fill(field('Loan amount'), '25L');
check((await page.locator('[data-hint]').first().textContent()) === '= ₹25,00,000' && (await stat('emi')) === inr(emi(2500000, 0.085, 240), 2), 'emi: “25L” means 25 lakh', await stat('emi'));
await fill(field('Loan amount'), '1000000');
await fill(pfield('Pay extra each month'), 2000);
{
  // Independent simulation of overpaying.
  let bal = 1000000, n = 0, int = 0;
  const e = emi(1000000, 0.085, 240);
  while (bal > 0.005) { const it = (bal * 0.085) / 12; int += it; bal -= Math.min(e - it + 2000, bal); n++; }
  const t = await page.locator('[data-saving]').textContent();
  check(t.includes(`${240 - n} months sooner`) && t.includes(inr(e * 240 - 1000000 - int)), 'emi: paying ₹2,000 extra', t);
}
await seg('Schedule by', 'Monthly', page.locator('[data-schedule]'));
check((await page.locator('[data-schedule] tbody tr').count()) === 155, 'emi: monthly schedule rows', await page.locator('[data-schedule] tbody tr').count());
{
  const dl = page.waitForEvent('download');
  await page.locator('[data-schedule]').getByRole('button', { name: 'Save CSV' }).click();
  const d = await dl;
  await d.saveAs(out('emi-schedule.csv'));
  const lines = readFileSync(out('emi-schedule.csv'), 'utf8').trim().split('\n');
  check(lines.length === 156 && lines[0] === 'Month,Date,Payment,Principal,Interest,Extra,Balance' && lines.at(-1).endsWith(',0.00'), 'emi: schedule saved as CSV, ends at zero', lines.at(-1));
}
await shot('emi');
await open('loan-calculator');
check((await stat('emi')) === inr(emi(25000, 0.07, 60), 2), 'loan: ₹25,000 at 7% for 5 years');
await seg('Term in', 'Months');
check((await field('Term').inputValue()) === '60' && (await stat('emi')) === inr(emi(25000, 0.07, 60), 2), 'loan: switching to months keeps the same loan');
await open('mortgage-calculator');
check((await page.locator('[data-borrow]').textContent()).includes(inr(320000)) && (await stat('emi')) === inr(emi(320000, 0.065, 360), 2), 'mortgage: 20% down on 4L, 6.5% for 30 years', await stat('emi'));
await fill(field('Property tax'), 4800);
await fill(field('Home insurance'), 1200);
await fill(field('HOA or maintenance'), 100);
check((await stat('emi')) === inr(emi(320000, 0.065, 360) + 400 + 100 + 100, 2), 'mortgage: tax, insurance and HOA added', await stat('emi'));
await seg('Down payment as', 'Amount');
check((await field('Down payment').inputValue()) === '80000', 'mortgage: down payment switches to the same amount');

// ── SIP ──
await open('sip-calculator');
{
  const i = 0.01;
  check((await stat('total')) === inr(5000 * (((1 + i) ** 120 - 1) / i) * (1 + i)) && (await stat('invested')) === inr(600000), 'sip: ₹5,000 a month at 12% for 10 years', await stat('total'));
}
await fill(pfield('Step up each year'), 10);
{
  let bal = 0, dep = 5000, paid = 0;
  for (let m = 1; m <= 120; m++) { bal = (bal + dep) * 1.01; paid += dep; if (m % 12 === 0) dep *= 1.1; }
  check((await stat('total')) === inr(bal) && (await stat('invested')) === inr(paid), 'sip: 10% step-up each year', await stat('total'));
}
await seg('Invest', 'One time');
check((await stat('total')) === inr(100000 * 1.12 ** 10), 'sip: one-time ₹1L', await stat('total'));

// ── Inflation ──
await open('inflation-calculator');
check((await stat('result')) === inr(100000 * 1.06 ** 10), 'inflation: future cost', await stat('result'));
await seg('Work out', 'Worth today');
check((await stat('result')) === inr(100000 / 1.06 ** 10) && (await stat('lost')) === `${((1 - 1 / 1.06 ** 10) * 100).toFixed(1)}%`, 'inflation: worth in today’s money');

// ── Savings goal ──
await open('savings-goal-calculator');
{
  const i = 0.07 / 12, f = (1 + i) ** 60;
  check((await stat('monthly')) === inr(((1000000 - 100000 * f) * i) / (f - 1), 2), 'goal: monthly saving needed', await stat('monthly'));
}
await fill(field('Saved already'), 800000);
check(await page.locator('[data-done]').isVisible(), 'goal: says when nothing more is needed');

// ── Rule of 72 ──
await open('rule-of-72');
check((await stat('estimate')) === '9.0 years' && (await stat('exact')) === `${(Math.log(2) / Math.log(1.08)).toFixed(1)} years`, 'rule of 72: 8%', `${await stat('estimate')} / ${await stat('exact')}`);
await seg('Find', 'Rate needed');
await fill(field('Years to double'), 6);
check((await stat('estimate')) === '12% a year' && (await stat('exact')) === `${((2 ** (1 / 6) - 1) * 100).toFixed(2)}% a year`, 'rule of 72: rate to double in 6 years');

// ── Discount ──
await open('discount-calculator');
check((await stat('pay')) === inr(1999.2, 2) && (await stat('save')) === inr(499.8, 2), 'discount: 20% off ₹2,499');
await fill(pfield('Then an extra'), 10);
check((await stat('pay')) === inr(2499 * 0.8 * 0.9, 2) && (await stat('effective')) === '28%', 'discount: 20% then 10% is 28%, not 30%', await stat('effective'));
await page.getByRole('button', { name: '50%', exact: true }).click();
check((await stat('pay')) === inr(2499 * 0.5 * 0.9, 2), 'discount: quick 50% chip');

// ── Tip ──
await open('tip-calculator');
check((await stat('each')) === inr(1380, 2), 'tip: 15% on ₹2,400 for 2');
await fill(field('Bill'), 1000);
await fill(field('People'), 3);
check((await stat('each')) === inr(383.33, 2), 'tip: ₹1,150 for 3');
await seg('Round up', 'Each share');
check((await stat('each')) === inr(384, 2) && (await stat('total')) === inr(1152, 2) && (await stat('tip')) === inr(152, 2), 'tip: shares rounded up');
check((await page.locator('[data-schedule] tbody tr').count()) === 6, 'tip: other tips table');

// ── Split bill ──
await open('split-bill-calculator');
check((await stat('each')) === inr(3600 * 1.05 * 1.1 / 4, 2) && (await stat('grand')) === inr(4158, 2), 'split: equal with 5% tax and 10% service');
await seg('Round each share up to', '10');
check((await stat('each')) === inr(1040) && (await page.locator('[data-left]').textContent()).includes(inr(2, 2)), 'split: rounded to 10 shows the extra', await stat('each'));
await seg('Round each share up to', 'No');
await seg('Split', 'By what each had');
const share = async (n) => (await page.locator(`[data-share="${n}"] span`).last().textContent()).trim();
check((await share('Asha')) === inr(850 * 1.155, 2) && (await share('Ben')) === inr(1200 * 1.155, 2), 'split: each pays their items plus their part of tax and tip');
await page.getByRole('button', { name: 'Add a person' }).click();
await page.getByLabel('Name 4').fill('Dev');
await page.getByLabel('Amount 4').fill('310');
await page.waitForTimeout(150);
check((await share('Dev')) === inr(310 * 1.155, 2) && (await stat('grand')) === inr((850 + 1200 + 640 + 310) * 1.155, 2), 'split: added a person');
await page.locator('#tool-actions').getByRole('button', { name: 'Copy who pays what' }).click();
check((await clip()).startsWith(`Asha: ${inr(981.75, 2)}`), 'split: copy who pays what', (await clip()).split('\n')[0]);
await shot('split');

// ── Unit price ──
await open('unit-price-comparison');
const best = () => page.locator('[data-best]');
check((await best().count()) === 1 && (await best().getByRole('textbox', { name: 'Item 3' }).inputValue()) === 'Twin pack', 'unit price: 2 x 450 g for ₹180 is best value');
check((await page.locator('[data-item="2"] [data-unit-price]').textContent()).startsWith(inr(20, 2)), 'unit price: ₹20.00 per 100 g');
check((await page.locator('[data-item="0"] [data-unit-price]').textContent()).includes(`${Math.round(((95 / 4 - 20) / 20) * 100)}% dearer`), 'unit price: % dearer than the best');
await seg('Show price per', '1 kg');
check((await page.locator('[data-item="1"] [data-unit-price]').textContent()).startsWith(inr(210, 2)), 'unit price: per kg');
await page.getByLabel('Size 1').fill('14 oz');
await page.waitForTimeout(150);
check((await page.locator('[data-item="0"] [data-unit-price]').textContent()).startsWith(inr((95 / (14 * 28.349523125)) * 1000, 2)), 'unit price: ounces converted', await page.locator('[data-item="0"] [data-unit-price]').textContent());
await page.getByLabel('Size 2').fill('750 ml');
await page.waitForTimeout(150);
check((await page.getByRole('alert').count()) >= 1, 'unit price: weight and volume can’t be mixed');

// ── GST / VAT ──
await open('gst-vat-calculator');
check((await stat('gross')) === inr(11800, 2) && (await page.locator('[data-row="cgst"]').textContent()).includes(inr(900, 2)), 'gst: 18% on ₹10,000 with CGST and SGST');
await seg('Direction', 'Take GST out', page.locator('section[aria-label="Calculator"]'));
await fill(field('Price including GST'), 11800);
check((await stat('net')) === inr(10000, 2), 'gst: take 18% out of ₹11,800');
await seg('Supply', 'Other state');
check((await page.locator('[data-row="igst"]').textContent()).includes(inr(1800, 2)), 'gst: other state shows IGST');
await seg('Tax', 'VAT');
await fill(field('Price including VAT'), 120);
check((await stat('net')) === inr(100, 2) && (await stat('tax')) === inr(20, 2), 'vat: 20% out of 120');
await shot('gst');

// Shared currency carries over
await page.goto(`${BASE}/tools/tip-calculator/`);
await page.evaluate(() => localStorage.setItem('sarva:calc:currency', 'USD'));
await page.goto(`${BASE}/tools/discount-calculator/`);
await page.waitForTimeout(400);
check((await stat('pay')).startsWith('$'), 'currency is shared between money tools');

// Dark theme chart
await page.goto(`${BASE}/tools/sip-calculator/`);
await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
await page.waitForTimeout(300);
const fill1 = await page.locator('[data-chart] path').first().evaluate((p) => getComputedStyle(p).fill);
check(fill1 === 'rgb(51, 140, 237)', 'chart: dark steps of the palette in dark theme', fill1);
await shot('sip-dark');
await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['compound-interest', 'emi-calculator', 'mortgage-calculator', 'split-bill-calculator', 'unit-price-comparison', 'gst-vat-calculator', 'tip-calculator']) {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForTimeout(500);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await page.goto(`${BASE}/tools/emi-calculator/`);
await page.waitForTimeout(400);
await shot('emi-phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors, 'finance');
