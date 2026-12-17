// Business documents: invoices, GST invoices, receipts, quotes, bills, POs, packing slips, expenses, timesheets.
import { readFileSync } from 'node:fs';
import { start, BASE, check, finish, out, pdfInfo, pdfText } from './lib.mjs';
import { sample } from './_bizsample.mjs';

const { browser, ctx, page, errors } = await start({ context: { timezoneId: 'Asia/Kolkata', locale: 'en-GB' } });
const main = () => page.locator('main, section[aria-label="Document"]').first();
const panel = () => page.locator('aside[aria-label]');
const sec = (name) => page.locator(`section[aria-label="${name}"]`);
const line = (n) => page.locator(`[data-item="${n}"]`);
const tot = async (id) => ((await page.locator(`[data-t="${id}"] dd`).first().textContent()) ?? '').trim();
const shot = (n) => page.screenshot({ path: out(`biz-${n}.png`) });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const seg = (legend, label, scope = page) => scope.locator('fieldset').filter({ has: page.locator('legend', { hasText: new RegExp(`^${esc(legend)}$`) }) }).locator('label', { hasText: new RegExp(`^${esc(label)}$`) }).first().click();
const pick = (legend, label, scope = page) => scope.locator('fieldset').filter({ has: page.locator('legend', { hasText: new RegExp(`^${esc(legend)}$`) }) }).getByRole('button', { name: label, exact: true }).click();
const settle = async () => {
  await page.waitForTimeout(350);
  await page.waitForSelector('[data-preview][data-busy="0"]', { timeout: 20000 });
};
const fill = async (scope, label, v) => {
  await scope.getByLabel(label, { exact: true }).fill(String(v));
  await page.waitForTimeout(40);
};
const KIND = { 'invoice-generator': 'invoice', 'gst-invoice-generator': 'gst', 'receipt-generator': 'receipt', 'quote-generator': 'quote', 'bill-generator': 'bill', 'proforma-invoice': 'proforma', 'credit-note': 'credit', 'purchase-order-generator': 'po', 'packing-slip': 'packing', 'expense-report': 'expense', 'timesheet-to-invoice': 'timesheet' };
const INR = { template: 'classic', accent: '#0f766e', paper: 'a4', currency: 'INR', dates: 'dmy-words', words: true };

async function open(slug, { clear = false, doc, look } = {}) {
  await page.goto(`${BASE}/tools/${slug}/`);
  await page.waitForLoadState('networkidle');
  await page.evaluate(
    ([clear, k, d, l]) => {
      if (clear) Object.keys(localStorage).filter((x) => x.startsWith('sarva:')).forEach((x) => localStorage.removeItem(x));
      if (d) localStorage.setItem(`sarva:biz:draft:${k}`, JSON.stringify(d));
      if (l) localStorage.setItem('sarva:biz:look', JSON.stringify(l));
    },
    [clear, KIND[slug], doc ?? null, look ?? null],
  );
  await page.reload();
  await settle();
}
let dlN = 0;
async function download() {
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const d = await dl;
  const path = out(`bizdoc-${++dlN}.pdf`);
  await d.saveAs(path);
  return { path, name: d.suggestedFilename(), text: (await pdfText(path)).join('\n'), info: await pdfInfo(path), raw: readFileSync(path, 'latin1') };
}

// ── Invoice: typed in from scratch ──
await open('invoice-generator', { clear: true, look: INR });
check(Number(await page.locator('[data-preview]').getAttribute('data-pages')) === 1, 'invoice: live preview of a blank invoice');
check((await sec('Invoice details').getByLabel('Invoice no.').inputValue()) === 'INV-0001', 'invoice: numbered INV-0001');
const biz = sec('Your business');
await fill(biz, 'Business name', 'Kavya Design Studio');
await fill(biz, 'Email', 'hello@kavyadesign.in');
await fill(biz, 'Address', '4th floor, Lotus Court\nMumbai 400050');
const to = sec('Bill to');
await fill(to, 'Client name', 'Nilgiri Foods');
await fill(to, 'Address', '12 MG Road\nBengaluru');
await fill(line(1), 'Description', 'Logo design');
await fill(line(1), 'Qty', 2);
await fill(line(1), 'Price', 1500);
await sec('Items').getByRole('button', { name: 'Add line' }).click();
await fill(line(2), 'Description', 'Business cards');
await fill(line(2), 'Price', 800);
check((await tot('total')) === '₹3,800.00', 'invoice: 2 × 1,500 + 800 = ₹3,800', await tot('total'));
await seg('Tax', 'Same for all');
await fill(page.locator('[data-tax-row]').first(), 'Tax name', 'GST');
await fill(page.locator('[data-tax-row]').first(), 'Rate', 18);
check((await tot('tax-GST-18')) === '₹684.00' && (await tot('total')) === '₹4,484.00', 'invoice: GST 18% → ₹4,484', await tot('total'));
await settle();
let pdf = await download();
check(pdf.name === 'Invoice INV-0001 Nilgiri Foods.pdf', 'invoice: file named after number and client', pdf.name);
check(pdf.text.includes('INVOICE') && pdf.text.includes('₹4,484.00') && pdf.text.includes('Kavya Design Studio'), 'invoice: PDF has the real ₹ symbol and total', pdf.text.slice(0, 200));
check(/Rupees four thousand four hundred eighty-four only/.test(pdf.text), 'invoice: total in words');
check(pdf.info.count === 1, 'invoice: one A4 page', pdf.info.count);
check((await page.getByRole('button', { name: /^Saved \(1\)$/ }).count()) === 1, 'invoice: download also saves it');

// Two taxes, discount, shipping, paid, round off.
await page.locator('[data-tax-row]').first().getByLabel('Tax name').fill('CGST');
await page.locator('[data-tax-row]').first().getByLabel('Rate').fill('9');
await sec('Tax and totals').getByRole('button', { name: 'Add another tax' }).click();
await fill(page.locator('[data-tax-row]').nth(1), 'Tax name', 'SGST');
await fill(page.locator('[data-tax-row]').nth(1), 'Rate', 9);
check((await tot('tax-CGST-9')) === '₹342.00' && (await tot('tax-SGST-9')) === '₹342.00' && (await tot('total')) === '₹4,484.00', 'invoice: CGST 9% + SGST 9% split the tax', `${await tot('tax-CGST-9')} ${await tot('tax-SGST-9')}`);
await fill(sec('Tax and totals'), 'Discount on the total', 10);
check((await tot('discount')) === '−₹380.00' && (await tot('total')) === '₹4,035.60', 'invoice: 10% off before tax → ₹4,035.60', await tot('total'));
await fill(sec('Tax and totals'), 'Shipping', 150);
await sec('Tax and totals').getByLabel('Round the total to a whole number').check();
check((await tot('round')) === '+₹0.40' && (await tot('total')) === '₹4,186.00', 'invoice: shipping and round off → ₹4,186', `${await tot('round')} ${await tot('total')}`);
await fill(sec('Tax and totals'), 'Already paid', 2000);
check((await tot('balance')) === '₹2,186.00', 'invoice: balance due after part payment', await tot('balance'));
await sec('Tax and totals').getByLabel('Prices include tax').check();
check((await tot('total')) === '₹3,570.00', 'invoice: prices including tax → tax taken out, not added', await tot('total'));
await sec('Tax and totals').getByLabel('Prices include tax').uncheck();
await seg('Tax', 'Per line');
await fill(sec('Tax and totals'), 'Tax name', 'GST');
await fill(line(1), 'Tax rate', 18);
await fill(line(2), 'Tax rate', 5);
await fill(sec('Tax and totals'), 'Discount on the total', 0);
check((await tot('tax-GST-18')) === '₹540.00' && (await tot('tax-GST-5')) === '₹40.00', 'invoice: per-line tax rates add up by rate', `${await tot('tax-GST-18')} ${await tot('tax-GST-5')}`);
await fill(line(2), 'Discount', 25);
check((await line(2).locator('[data-line-amount]').textContent()).includes('₹600.00'), 'invoice: line discount 25% of ₹800');

// Look: band style, letter paper, dollars.
await seg('Style', 'Band', panel());
await seg('Paper', 'Letter', panel());
await panel().getByRole('combobox').click();
await panel().getByRole('combobox').fill('yen');
await page.locator('[data-currency="JPY"]').click();
await page.waitForTimeout(80);
check((await tot('total')).startsWith('¥') && !(await tot('total')).includes('.'), 'invoice: yen has no decimals', await tot('total'));
await pick('Stamp', 'Paid', panel());
await settle();
pdf = await download();
check(pdf.info.pages[0].w === 612 && pdf.info.pages[0].h === 792, 'invoice: Letter paper', JSON.stringify(pdf.info.pages[0]));
check(pdf.text.includes('PAID') && /¥\d/.test(pdf.text.replace(/[,\s]/g, '')), 'invoice: PAID stamp and yen in the PDF');
check(/Japanese yen only/i.test(pdf.text), 'invoice: words name the currency', pdf.text.match(/[^\n]*only/)?.[0]);
await panel().getByRole('combobox').fill('INR');
await page.keyboard.press('Enter');

// Save client, start the next invoice, client and item remembered.
await sec('Bill to').getByRole('button', { name: 'Save client' }).click();
await page.getByRole('button', { name: 'New', exact: true }).click();
await page.waitForTimeout(150);
check((await sec('Invoice details').getByLabel('Invoice no.').inputValue()) === 'INV-0002', 'new: next number INV-0002');
check((await sec('Your business').getByLabel('Business name').inputValue()) === 'Kavya Design Studio', 'new: your details carried over');
check((await line(1).getByLabel('Description').inputValue()) === '' && (await sec('Bill to').getByLabel('Client name').inputValue()) === '', 'new: items and client cleared');
await fill(sec('Bill to'), 'Client name', 'Nilgiri Foods');
check((await sec('Bill to').getByLabel('Address', { exact: true }).inputValue()).includes('MG Road'), 'new: saved client fills the address');
await fill(line(1), 'Description', 'Logo design');
check((await line(1).getByLabel('Price').inputValue()) === '1500', 'new: a past item fills its price', await line(1).getByLabel('Price').inputValue());

// Saved list: open, copy, delete, backup and restore.
await page.getByRole('button', { name: /^Saved/ }).click();
const dlg = page.locator('dialog[open]');
check((await dlg.locator('[data-saved-doc]').count()) === 1, 'saved: a new draft isn’t saved until you say');
await dlg.getByRole('button', { name: 'Save this one' }).click();
check((await dlg.getByRole('button', { name: 'This one is saved' }).count()) === 1, 'saved: save the draft from the list');
check((await dlg.locator('[data-saved-doc]').count()) === 2, 'saved: two invoices listed', await dlg.locator('[data-saved-doc]').count());
const bdl = page.waitForEvent('download');
await dlg.getByRole('button', { name: 'Back up everything' }).click();
const backup = out('biz-backup.json');
await (await bdl).saveAs(backup);
const bj = JSON.parse(readFileSync(backup, 'utf8'));
check(bj.docs.length === 2, 'saved: backup holds both', bj.docs.length);
await dlg.getByRole('button', { name: 'Delete INV-0001' }).click();
await dlg.getByRole('button', { name: 'Delete INV-0002' }).click();
check((await dlg.locator('[data-saved-doc]').count()) === 0, 'saved: deleted');
await dlg.locator('input[type=file]').setInputFiles(backup);
await page.waitForTimeout(150);
check((await dlg.locator('[data-saved-doc]').count()) === 2, 'saved: restored from the backup');
await dlg.locator('[data-saved-doc="INV-0001"]').getByRole('button', { name: 'Open' }).click();
await page.waitForTimeout(150);
check((await sec('Invoice details').getByLabel('Invoice no.').inputValue()) === 'INV-0001' && (await line(2).getByLabel('Description').inputValue()) === 'Business cards', 'saved: reopened INV-0001');

// Signature drawn by hand and a logo go into the PDF as pictures.
await sec('Signature').getByRole('button', { name: 'Sign here instead' }).click();
const pad = page.locator('[data-signpad]');
await pad.scrollIntoViewIfNeeded();
const bx = await pad.boundingBox();
await page.mouse.move(bx.x + 30, bx.y + 80);
await page.mouse.down();
for (let i = 0; i < 12; i++) await page.mouse.move(bx.x + 30 + i * 18, bx.y + 60 + (i % 2 ? 30 : -10));
await page.mouse.up();
await sec('Signature').getByRole('button', { name: 'Use this signature' }).click();
await sec('Your business').locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAHElEQVR4nGNgYGD4z0AEYBpVOKpwVOGowqGrEAAo/QH/T2c7tQAAAABJRU5ErkJggg==', 'base64') });
await page.waitForTimeout(300);
await settle();
pdf = await download();
check((pdf.raw.match(/\/Subtype\s*\/Image/g) ?? []).length >= 2, 'invoice: logo and signature embedded', (pdf.raw.match(/\/Subtype\s*\/Image/g) ?? []).length);

// Many lines: clean page breaks with the table heading repeated.
const many = sample('invoice', { items: Array.from({ length: 45 }, (_, i) => ({ id: `m${i}`, desc: `Item ${i + 1} with a description long enough to wrap onto a second line in the table`, detail: '', qty: 1, unit: '', price: 100, disc: 0, tax: 0, hsn: '', sku: '', date: '', category: '', hours: '', shipped: null })) });
await open('invoice-generator', { doc: many, look: INR });
pdf = await download();
check(pdf.info.count >= 3 && pdf.text.includes(`Page 1 of ${pdf.info.count}`), 'long invoice: pages numbered', pdf.info.count);
check((pdf.text.match(/Description/g) ?? []).length === pdf.info.count, 'long invoice: table heading on every page');
check(pdf.text.includes('₹4,500.00') && pdf.text.includes('Item 45'), 'long invoice: every line and the total');

// ── GST invoice ──
await open('gst-invoice-generator', { clear: true, look: INR });
const gbiz = sec('Your business');
await fill(gbiz, 'GSTIN', '27AAPFU0939F1ZX');
check((await gbiz.getByRole('alert').textContent()).includes('should be V'), 'gst: wrong check character caught', await gbiz.getByRole('alert').textContent());
await fill(gbiz, 'GSTIN', '27AAPFU0939F1ZV');
check((await gbiz.getByRole('alert').count()) === 0 && (await gbiz.getByLabel('State').inputValue()) === '27', 'gst: valid GSTIN sets Maharashtra');
await fill(gbiz, 'Business name', 'Kavya Design Studio');
await fill(sec('Bill to'), 'Client name', 'Pune Traders');
await fill(sec('Bill to'), 'GSTIN', '27AABCU9603R1ZM');
check((await sec('Tax invoice details').getByLabel('Place of supply').inputValue()) === '27', 'gst: place of supply from the buyer');
await fill(line(1), 'Description', 'Consulting');
await fill(line(1), 'HSN/SAC', '998311');
await fill(line(1), 'Price', 10000);
check((await tot('tax-CGST-9')) === '₹900.00' && (await tot('tax-SGST-9')) === '₹900.00' && (await tot('total')) === '₹11,800.00', 'gst: same state → CGST + SGST', await tot('total'));
await sec('Tax invoice details').getByLabel('Place of supply').selectOption('29');
await page.waitForTimeout(60);
check((await tot('tax-IGST-18')) === '₹1,800.00' && (await page.locator('[data-gst-kind]').textContent()).includes('IGST'), 'gst: other state → IGST');
await seg('Copies', '+ Triplicate', panel());
await settle();
pdf = await download();
check(pdf.info.count === 3 && pdf.text.includes('ORIGINAL FOR RECIPIENT') && pdf.text.includes('TRIPLICATE FOR SUPPLIER'), 'gst: three labelled copies', pdf.info.count);
check(pdf.text.includes('TAX SUMMARY') && pdf.text.includes('998311') && pdf.text.includes('Karnataka (29)'), 'gst: HSN summary and place of supply');
check(pdf.text.includes('Rupees eleven thousand eight hundred only'), 'gst: total in words');

// ── Remembered details reach other documents ──
await open('receipt-generator');
check((await sec('Your business').getByLabel('Business name').inputValue()) === 'Kavya Design Studio', 'receipt: your business filled in from before');
await fill(sec('Received from'), 'Client name', 'Asha Rao');
await fill(line(1), 'Description', 'Yoga classes, December');
await fill(line(1), 'Price', 3000);
await pick('Paid by', 'Cash');
pdf = await download();
check(pdf.text.includes('RECEIPT') && pdf.text.includes('Amount received') && pdf.text.includes('Cash'), 'receipt: amount received and how', pdf.text.slice(0, 300));

// ── Bill on an 80 mm till roll ──
await open('bill-generator');
await seg('Paper', '80 mm', panel());
await fill(line(1), 'Description', 'Masala dosa');
await fill(line(1), 'Qty', 2);
await fill(line(1), 'Price', 90);
await fill(sec('How to get paid'), 'UPI ID', 'udupi@okaxis');
pdf = await download();
check(Math.round(pdf.info.pages[0].w) === 227 && pdf.info.pages[0].h < 700, 'bill: 80 mm roll, only as long as needed', JSON.stringify(pdf.info.pages[0]));
check(pdf.text.includes('₹180.00') && pdf.text.includes('udupi@okaxis'), 'bill: total and UPI');

// ── Quote, proforma, PO, credit note ──
await open('quote-generator', { doc: sample('quote', { number: 'QT-0007' }), look: INR });
pdf = await download();
check(pdf.text.includes('QUOTE') && pdf.text.includes('Valid until') && pdf.text.includes('Accepted by'), 'quote: valid until and a line to accept');
await open('proforma-invoice', { doc: sample('proforma', { number: 'PI-0003', notes: 'This is a proforma invoice, not a demand for payment or a tax invoice.' }), look: INR });
pdf = await download();
check(pdf.text.includes('PROFORMA INVOICE') && pdf.text.includes('not a demand for payment'), 'proforma: titled and marked');
await open('purchase-order-generator', { doc: sample('po', { number: 'PO-0011', useShipTo: true, shipTo: { name: 'Warehouse 2', address: 'Peenya, Bengaluru', email: '', phone: '', taxId: '', state: '' } }), look: INR });
pdf = await download();
check(pdf.text.includes('PURCHASE ORDER') && pdf.text.includes('Deliver by') && pdf.text.includes('Warehouse 2') && pdf.text.includes('VENDOR'), 'po: vendor, delivery date and address');
await open('credit-note', { clear: false });
await fill(sec('Credit Note details'), 'Against invoice no.', 'INV-0042');
await fill(sec('Credit Note details'), 'Reason for the credit', 'Damaged in transit');
await fill(line(1), 'Description', 'Ceramic mugs');
await fill(line(1), 'Qty', 3);
await fill(line(1), 'Price', 250);
pdf = await download();
check(pdf.text.includes('CREDIT NOTE') && pdf.text.includes('INV-0042') && pdf.text.includes('Damaged in transit') && pdf.text.includes('Total credit'), 'credit note: tied to the invoice with a reason');

// ── Packing slip: no prices ──
await open('packing-slip', { clear: false });
await fill(line(1), 'Description', 'Ceramic mug');
await fill(line(1), 'SKU', 'MUG-01');
await fill(line(1), 'Ordered', 12);
await fill(line(1), 'Shipped', 9);
check((await line(1).getByLabel('Price').count()) === 0, 'packing: no price boxes');
pdf = await download();
check(pdf.text.includes('PACKING SLIP') && pdf.text.includes('To follow') && !/₹/.test(pdf.text), 'packing: shipped against ordered, no money', pdf.text.slice(0, 300));

// ── Expense report ──
await open('expense-report', { clear: false });
check((await sec('Employee').count()) === 1, 'expense: asks for the employee');
await fill(sec('Employee'), 'Employee name', 'Rohan Mehta');
await fill(line(1), 'What for', 'Flight to Delhi');
await fill(line(1), 'Category', 'Travel');
await fill(line(1), 'Amount', 6450);
await sec('Expenses').getByRole('button', { name: 'Add expense' }).click();
await fill(line(2), 'What for', 'Hotel');
await fill(line(2), 'Category', 'Hotel');
await fill(line(2), 'Amount', 4900);
await fill(sec('Totals'), 'Advance received', 5000);
check((await tot('total')) === '₹11,350.00' && (await tot('balance')) === '₹6,350.00', 'expense: total less advance → ₹6,350 to reimburse', `${await tot('total')} ${await tot('balance')}`);
pdf = await download();
check(pdf.name.includes('Rohan Mehta') && pdf.text.includes('To reimburse') && pdf.text.includes('BY CATEGORY') && pdf.text.includes('Approved by'), 'expense: reimbursement, categories, approval line', pdf.name);

// ── Timesheet to invoice ──
await open('timesheet-to-invoice', { clear: false });
await fill(line(1), 'Work done', 'Workshop');
await fill(line(1), 'Hours', '2:30');
await fill(line(1), 'Rate per hour', 2000);
await sec('Hours').getByRole('button', { name: 'Add entry' }).click();
await fill(line(2), 'Work done', 'Review call');
await fill(line(2), 'Hours', '0:50');
check((await line(2).getByLabel('Rate per hour').inputValue()) === '2000', 'timesheet: rate carries to the next entry');
check((await tot('hours')) === '3:20' && (await tot('total')) === '₹6,666.67', 'timesheet: 3:20 hours at ₹2,000', `${await tot('hours')} ${await tot('total')}`);
await seg('Round each entry up to', '15 min');
check((await tot('hours')) === '3:30' && (await tot('total')) === '₹7,000.00', 'timesheet: rounded up to 15 minutes', `${await tot('hours')} ${await tot('total')}`);
await fill(line(2), 'Hours', 'banana');
check((await line(2).getByRole('alert').count()) === 1, 'timesheet: nonsense hours flagged');
await fill(line(2), 'Hours', '1.25');
pdf = await download();
check(pdf.text.includes('Total hours') && pdf.text.includes('3:45'), 'timesheet: hours in the PDF');

// ── Letters the font can't print are pointed out ──
await open('invoice-generator');
check((await page.locator('[data-script-note]').count()) === 0, 'scripts: no note for English');
await fill(sec('Bill to'), 'Client name', 'राम ट्रेडर्स');
await page.waitForTimeout(100);
check((await page.locator('[data-script-note]').count()) === 1, 'scripts: Hindi letters flagged before download');

// ── Phones ──
await page.setViewportSize({ width: 390, height: 844 });
for (const slug of ['invoice-generator', 'gst-invoice-generator', 'expense-report', 'timesheet-to-invoice']) {
  await open(slug);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= 390, `${slug}: no sideways scroll on a phone`, w);
}
await shot('phone');
await page.setViewportSize({ width: 1360, height: 900 });

await finish(browser, errors);
