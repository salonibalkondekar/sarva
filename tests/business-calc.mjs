// Business calculators: margin, markup, break-even, revenue, commission, pay, rates, ROI and ad maths.
import { start, BASE, check, finish } from './lib.mjs';

const { browser, page, errors } = await start({ context: { timezoneId: 'Asia/Kolkata', locale: 'en-GB' } });
const main = () => page.locator('section[aria-label="Calculator"]');
const panel = () => page.locator('aside[aria-label]');
const txt = async (sel) => ((await page.locator(sel).first().textContent()) ?? '').trim();
const answer = () => txt('[data-answer] [data-value]');
const sub = () => txt('[data-answer] [data-sub]');
const stat = (k) => txt(`[data-stat="${k}"] [data-value]`);
const row = (k) => txt(`[data-row="${k}"] dd`);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const seg = (legend, label, scope = page) => scope.locator('fieldset', { hasText: legend }).locator('label', { hasText: new RegExp(`^${esc(label)}$`) }).first().click();
const fill = async (label, v, scope = main()) => {
  await scope.getByRole('textbox', { name: label, exact: true }).fill(String(v));
  await page.waitForTimeout(50);
};
const open = async (slug) => {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    Object.keys(localStorage).filter((k) => k.startsWith('sarva:')).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem('sarva:calc:currency', 'INR');
  });
  await page.reload();
  await page.waitForSelector('section[aria-label="Calculator"] input', { timeout: 15000 });
  await page.waitForTimeout(120);
};

// ── Profit margin ──
await open('profit-margin-calculator');
await fill('Cost', 600);
await fill('Selling price', 1000);
check((await answer()) === '40%' && (await stat('markup')) === '66.67%' && (await stat('profit')) === '₹400.00', 'margin: 600 → 1000 is 40% margin, 66.67% markup', `${await answer()} ${await stat('markup')}`);
await seg('Work out', 'Price for a margin');
await fill('Margin you want', 25);
check((await answer()) === '₹800.00', 'margin: cost 600 at 25% margin → sell at ₹800', await answer());
await fill('Margin you want', 100);
check((await main().locator('[data-problem]').count()) === 1, 'margin: 100% margin is impossible');
await seg('Work out', 'Most you can pay');
await fill('Selling price', 1000);
await fill('Margin you want', 25);
check((await answer()) === '₹750.00', 'margin: sell at 1000 with 25% margin → cost under ₹750', await answer());

// ── Markup ──
await open('markup-calculator');
check((await answer()) === '₹800.00' && (await stat('margin')) === '37.5%', 'markup: 500 + 60% → ₹800, 37.5% margin', `${await answer()} ${await stat('margin')}`);
await seg('Work out', 'Markup');
await fill('Cost', 400);
await fill('Selling price', 1000);
check((await answer()) === '150%', 'markup: 400 → 1000 is 150%', await answer());
await seg('Work out', 'Cost');
await fill('Selling price', 1150);
await fill('Markup', 15);
check((await answer()) === '₹1,000.00', 'markup: 1150 after 15% → cost ₹1,000', await answer());

// ── Break-even ──
await open('break-even-calculator');
check((await answer()) === '500 units' && (await stat('revenue')) === '₹2,50,000', 'break-even: 1.5 lakh fixed, 300 a unit → 500 units', await answer());
await fill('Profit you want', 30000, panel());
check((await stat('target')) === '600 units', 'break-even: ₹30,000 profit needs 600 units', await stat('target'));
await fill('Units you expect to sell', 700, panel());
check((await stat('expected')) === '₹60,000' && (await txt('[data-stat="expected"]')).includes('28.6% safety margin'), 'break-even: 700 units → ₹60,000 profit, 28.6% safety', await txt('[data-stat="expected"]'));
await fill('Price per unit', 333);
check((await answer()) === '1,128 units', 'break-even: rounds up to whole units', await answer());
await fill('Cost per unit', 400);
check((await main().locator('[data-problem]').count()) === 1, 'break-even: loss on each sale flagged');

// ── Revenue ──
await open('revenue-calculator');
check((await answer()) === '₹5,98,800.00', 'revenue: 1,200 × ₹499', await answer());
await fill('Average discount', 10, panel());
await fill('Refunds and returns', 5, panel());
check((await answer()) === '₹5,11,974.00' && (await row('gross')) === '₹5,98,800.00', 'revenue: less 10% discount and 5% refunds', await answer());
await seg('Work out', 'Monthly growth');
check((await stat('total')) === '₹37,95,425' && (await stat('last')) === '₹4,66,328', 'revenue: 2 lakh growing 8% a month for a year', `${await stat('total')} ${await stat('last')}`);

// ── Commission ──
await open('commission-calculator');
check((await answer()) === '₹25,000.00', 'commission: 5% of 5 lakh', await answer());
await fill('Base pay', 30000, panel());
check((await stat('total')) === '₹55,000.00', 'commission: plus base pay', await stat('total'));
await seg('Commission', 'Slabs');
check((await answer()) === '₹21,000.00' && (await row('slab-2')) === '₹15,000.00', 'commission: slabs 3% to 2L, then 5% → ₹21,000', await answer());
await fill('Sales', 700000);
check((await answer()) === '₹37,000.00' && (await row('slab-3')) === '₹16,000.00', 'commission: top slab at 8%', await answer());
await main().getByRole('button', { name: 'Add a slab' }).click();
check((await main().locator('[data-tier]').count()) === 4, 'commission: add a slab');

// ── Salary ──
await open('salary-calculator');
check((await answer()) === '₹576.92' && (await row('month')) === '₹1,00,000.00', 'salary: 12 lakh a year → ₹576.92 an hour', await answer());
await fill('Pay', 500);
await main().getByRole('button', { name: 'Hour', exact: true }).click();
await page.waitForTimeout(50);
check((await answer()) === '₹10,40,000.00' && (await row('day')) === '₹4,000.00', 'salary: ₹500 an hour → 10.4 lakh a year', await answer());
await fill('Paid weeks a year', 48, panel());
check((await answer()) === '₹9,60,000.00', 'salary: fewer paid weeks', await answer());

// ── Freelance rate ──
await open('freelance-rate-calculator');
check((await answer()) === '₹1,908 an hour' && (await stat('day')) === '₹15,268' && (await row('revenue')) === '₹22,82,500', 'freelance: 15 lakh take-home → ₹1,908 an hour', await answer());
await fill('Safety margin', 0, panel());
await fill('Income tax', 0, panel());
await fill('Weeks off a year', 2);
await fill('Time you can bill', 100);
check((await answer()) === '₹850 an hour', 'freelance: 17 lakh over 2,000 hours → ₹850', await answer());

// ── ROI ──
await open('roi-calculator');
check((await answer()) === '45%' && (await stat('yearly')) === '13.19%', 'roi: 1 lakh → 1.45 lakh is 45%, 13.19% a year', `${await answer()} ${await stat('yearly')}`);
await fill('Other costs', 5000, panel());
check((await answer()) === '38.1%', 'roi: costs count as money in', await answer());
await fill('Amount back', 80000);
check((await answer()) === '−23.81%' && (await sub()).startsWith('Lost'), 'roi: losses shown', await answer());

// ── ROAS ──
await open('roas-calculator');
check((await answer()) === '4.2×' && (await stat('breakeven')) === '2.5×' && (await stat('profit')) === '₹34,000', 'roas: 4.2×, break-even 2.5× at 40% margin', await answer());
await fill('Revenue from the ads', 100000);
check((await txt('[data-stat="profit"]')).includes('Loss') && (await stat('profit')) === '−₹10,000', 'roas: below break-even is a loss', await stat('profit'));

// ── Conversion rate ──
await open('conversion-rate-calculator');
check((await answer()) === '2.6%', 'conversion: 312 of 12,000 = 2.6%', await answer());
await fill('Value of one conversion', 1500, panel());
check((await stat('revenue')) === '₹4,68,000' && (await stat('per')) === '₹39.00', 'conversion: value per visitor', await stat('per'));
await seg('Work out', 'Compare A and B');
check((await answer()) === '+17.9%' && (await sub()).startsWith('Likely real') && (await row('p')) === '0.0294', 'conversion: B beats A, p = 0.029', `${await answer()} ${await row('p')}`);
await fill('B: conversions', 330);
check((await sub()).startsWith('Could be chance'), 'conversion: a small gap could be chance', await sub());
await seg('Work out', 'Conversions needed');
check((await answer()) === '360 conversions', 'conversion: 3% of 12,000 → 360', await answer());

// ── CTR, CPM, CPC ──
await open('ctr-calculator');
check((await answer()) === '1.5%', 'ctr: 840 of 56,000 = 1.5%', await answer());
await seg('Work out', 'Clicks');
await fill('CTR', 2);
check((await answer()) === '1,120', 'ctr: 2% of 56,000 → 1,120 clicks', await answer());
await seg('Work out', 'Impressions');
await fill('Clicks', 840);
check((await answer()) === '42,000', 'ctr: 840 clicks at 2% → 42,000 impressions', await answer());
await open('cpm-calculator');
check((await answer()) === '₹125.00', 'cpm: ₹25,000 for 2 lakh impressions → ₹125', await answer());
await seg('Work out', 'Total cost');
check((await answer()) === '₹24,000.00', 'cpm: ₹120 CPM × 2 lakh → ₹24,000', await answer());
await open('cpc-calculator');
check((await answer()) === '₹13.51', 'cpc: ₹25,000 for 1,850 clicks', await answer());
await seg('Work out', 'Clicks');
check((await answer()) === '2,083', 'cpc: ₹25,000 at ₹12 → 2,083 clicks', await answer());

// ── Phones ──
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['profit-margin-calculator', 'commission-calculator', 'salary-calculator', 'conversion-rate-calculator', 'freelance-rate-calculator', 'cpc-calculator']) {
  await open(slug);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors);
