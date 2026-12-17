// CSV tools. Needs the dev server (npm run dev).
import { start, openTool, check, finish, upload, action, fx } from './lib.mjs';
import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';

const { browser, page, errors } = await start();
const radio = (name) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const ready = () => page.locator('[data-info]').first().waitFor({ timeout: 20000 });
const note = async () => (await page.locator('[data-note]').first().textContent())?.trim() ?? '';
const lines = (path) => readFileSync(path, 'utf8').replace(/^﻿/, '').trimEnd().split(/\r?\n/);
const text = (path) => readFileSync(path, 'utf8');

// Expected numbers straight from the fixture (it has no quoted fields).
const sales = readFileSync(fx('sales.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
const unitsBy = (region) => sales.filter((r) => r[1] === region).reduce((n, r) => n + (Number(r[3]) || 0), 0);

// ---- CSV Studio
await openTool(page, 'csv-studio');
await upload(page, 'sales.csv');
await ready();
check((await page.locator('[data-info]').textContent()).includes('61 rows × 6 columns'), 'studio: opens 61 × 6');
await page.getByRole('gridcell', { name: 'North', exact: true }).first().dblclick();
await page.getByRole('textbox', { name: /^Edit row 1/ }).fill('Nord');
await page.keyboard.press('Enter');
check((await page.getByRole('gridcell', { name: 'Nord', exact: true }).count()) === 1, 'studio: a cell can be edited');
await page.getByRole('button', { name: 'Add below' }).click();
check((await page.locator('[data-info]').textContent()).includes('62 rows'), 'studio: add a row');
await page.getByRole('gridcell', { name: 'north@example.com' }).first().click();
await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Email');
check((await page.getByRole('columnheader', { name: /^Email/ }).count()) === 1, 'studio: rename a column');
await page.getByRole('button', { name: 'Delete column' }).click();
check((await page.locator('[data-info]').textContent()).includes('× 5 columns'), 'studio: delete a column');
await page.getByRole('button', { name: 'Undo' }).click();
check((await page.locator('[data-info]').textContent()).includes('× 6 columns') && (await page.getByRole('columnheader', { name: /^Email/ }).count()) === 1, 'studio: undo brings the column back');
await page.getByRole('textbox', { name: 'Find', exact: true }).fill('Tea');
const hits = Number((await page.locator('[data-hits]').textContent()).replace(/\D/g, ''));
const teaRows = sales.filter((r) => r[2] === 'Tea').length;
check(hits === teaRows, 'studio: find counts matches', `${hits} vs ${teaRows}`);
await page.getByRole('textbox', { name: 'Replace with' }).fill('Chai');
await page.getByRole('button', { name: 'Replace all' }).click();
check((await note()).includes(`${teaRows} replaced`), 'studio: replace all', await note());
await page.getByRole('gridcell', { name: '42' }).first().click();
await page.getByRole('button', { name: 'Sort Z → A' }).click();
await radio('JSON');
let r = await action(page, /Save \.json/);
let js = JSON.parse(text(r.path));
check(js.length === 62 && js[0].Units === String(Math.max(...sales.map((x) => Number(x[3]) || 0))) && js.every((x) => x.Product !== 'Tea') && js.some((x) => x.Region === 'Nord') && 'Email' in js[0], 'studio: saved JSON has every edit, sorted', JSON.stringify(js[0]));
await radio('Excel');
r = await action(page, /Save \.xlsx/);
const wb = XLSX.read(readFileSync(r.path));
const xr = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true });
check(typeof xr[1][3] === 'number' && xr[0][5] === 'Email', 'studio: Excel keeps numbers as numbers', JSON.stringify(xr[1]));

// ---- CSV Analyzer (and Excel input)
await openTool(page, 'csv-analyzer');
await upload(page, 'sales.csv');
await ready();
const stat = async (s) => (await page.locator(`[data-stat="${s}"]`).textContent()).replace(s, '').trim();
check((await stat('Rows')) === '61' && (await stat('Missing cells')).startsWith('2') && (await stat('Repeated rows')) === '1', 'analyzer: rows, missing cells, repeated rows', `${await stat('Rows')} ${await stat('Missing cells')} ${await stat('Repeated rows')}`);
const rev = await page.locator('[data-profile="Revenue"]').textContent();
check(/Numbers/.test(await page.locator('[data-profile="Revenue"] [aria-label]').first().getAttribute('aria-label')) && rev.includes('·'), 'analyzer: "$147.00" money counts as numbers', rev);
r = await action(page, /Save report/);
const rep = lines(r.path);
check(rep[0].startsWith('Column,Kind,Filled,Missing,Unique,Min,Max') && rep.some((l) => l.startsWith('Units,Whole numbers,60,1,')), 'analyzer: report CSV', rep[4]);
await page.getByRole('button', { name: 'Change file' }).click();
await upload(page, 'book.xlsx');
await ready();
check((await page.locator('[data-info]').textContent()).includes('sheet Sales'), 'analyzer: opens the first sheet of an Excel file');

// ---- CSV Cleaner
await openTool(page, 'csv-cleaner');
await upload(page, 'messy.csv');
await ready();
await page.getByLabel('Empty out N/A, null, -').check();
await page.getByLabel('Plain numbers').check();
await radio('D/M/Y');
r = await action(page, /Save \.csv/);
let L = lines(r.path);
check(L[0] === 'Full Name,Email,Joined,Amount,Notes,Column 6' || L[0].startsWith('Full Name,Email,Joined,Amount,Notes'), 'cleaner: heading trimmed', L[0]);
check(L.length === 6, 'cleaner: empty row removed', String(L.length));
check(L[1].startsWith('Ada Lovelace,ada@example.com,2026-04-03,1200.5,,') && L[2].startsWith('grace hopper,grace@example,2026-02-01,300,two spaces'), 'cleaner: trims, single spaces, dates, plain numbers, N/A emptied', `${L[1]} | ${L[2]}`);
check(L.some((l) => l.startsWith('AlanTuring,')), 'cleaner: hidden zero-width character removed');
await radio('snake');
r = await action(page, /Save \.csv/);
check(lines(r.path)[0].startsWith('full_name,email,joined'), 'cleaner: snake_case headings', lines(r.path)[0]);

// ---- Duplicate Row Finder
await openTool(page, 'duplicate-row-finder');
await upload(page, 'messy.csv');
await ready();
check(/1 row appears more than once/.test(await note()), 'duplicates: Ada found twice, ignoring case', await note());
await page.getByLabel('Ignore upper and lower case').uncheck();
check(!/appears more than once/.test(await note()) || /No repeated/.test(await note()), 'duplicates: case matters when asked', await note());
await page.getByLabel('Ignore upper and lower case').check();
r = await action(page, /Save without repeats/);
L = lines(r.path);
check(L.length === 6 && L.filter((l) => l.startsWith('Ada Lovelace')).length === 1, 'duplicates: saved without the repeat', String(L.length));
await page.getByRole('button', { name: 'Full Name' }).click();
check(/1 row appears more than once/.test(await note()), 'duplicates: compare on chosen columns', await note());

// ---- Missing Value Analyzer
await openTool(page, 'missing-value-analyzer');
await upload(page, 'sales.csv');
await ready();
check((await page.locator('[data-col="Units"] [data-miss]').getAttribute('data-miss')) === '1' && (await page.locator('[data-col="Date"] [data-miss]').getAttribute('data-miss')) === '0', 'missing: one gap in Units, none in Date');
await radio('Average');
r = await action(page, /Save \.csv/);
L = lines(r.path);
const known = sales.map((x) => x[3]).filter(Boolean).map(Number);
const avg = known.reduce((a, b) => a + b, 0) / known.length;
const filled = L[14].split(',')[3];
check(Math.abs(Number(filled) - avg) < 0.01, 'missing: gap filled with the column average', `${filled} vs ${avg}`);
await radio('Drop row');
r = await action(page, /Save \.csv/);
check(lines(r.path).length === 60, 'missing: rows with gaps dropped', String(lines(r.path).length));

// ---- Column Splitter
await openTool(page, 'csv-split-column');
await upload(page, 'sales.csv');
await ready();
check((await note()).includes('“Date” split into 3 columns'), 'split: guesses the date column at "-"', await note());
await page.getByLabel('Column to split').selectOption({ label: 'Rep email' });
await page.getByLabel('Split at this text').fill('@');
r = await action(page, /Save \.csv/);
L = lines(r.path);
check(L[0].endsWith('Rep email 1,Rep email 2') && L[1].endsWith('north,example.com'), 'split: email split at @', `${L[0]} | ${L[1]}`);

// ---- Column Merger
await openTool(page, 'csv-merge-columns');
await upload(page, 'sales.csv');
await ready();
const chips = page.locator('fieldset', { hasText: 'Columns, in order' });
while (await chips.getByRole('button', { pressed: true }).count()) await chips.getByRole('button', { pressed: true }).first().click();
await chips.getByRole('button', { name: 'Product' }).click();
await chips.getByRole('button', { name: 'Region' }).click();
await radio('Dash');
r = await action(page, /Save \.csv/);
L = lines(r.path);
check(L[0].includes('Product Region') && L[1].includes('Tea-North') && !L[0].includes(',Region,'), 'merge: columns joined in the clicked order', `${L[0]} | ${L[1]}`);

// ---- Sort & Filter
await openTool(page, 'csv-sort-filter');
await upload(page, 'sales.csv');
await ready();
await page.locator('[data-sort="0"] select').selectOption({ label: 'Units' });
await page.getByRole('button', { name: 'Order for Units' }).click();
await page.getByRole('button', { name: 'Add filter' }).click();
const rule = page.locator('[data-rule="0"]');
await rule.getByLabel('Column').selectOption({ label: 'Region' });
await rule.getByLabel('Condition').selectOption('equals');
await rule.getByLabel('Value').fill('north');
const north = sales.filter((x) => x[1] === 'North').length;
check((await note()).startsWith(`${north} of 61 rows match`), 'sort/filter: rule keeps North rows (case ignored)', await note());
r = await action(page, /Save \.csv/);
L = lines(r.path).slice(1).map((l) => l.split(','));
const u = L.map((x) => x[3]).filter(Boolean).map(Number);
check(L.length === north && L.every((x) => x[1] === 'North') && u.every((v, i) => !i || u[i - 1] >= v), 'sort/filter: saved rows filtered and sorted high to low');
await page.getByRole('button', { name: 'Add filter' }).click();
await page.locator('[data-rule="1"]').getByLabel('Column').selectOption({ label: 'Units' });
await page.locator('[data-rule="1"]').getByLabel('Condition').selectOption('gt');
await page.locator('[data-rule="1"]').getByLabel('Value').fill('30');
const both = sales.filter((x) => x[1] === 'North' && Number(x[3]) > 30).length;
const either = sales.filter((x) => x[1] === 'North' || Number(x[3]) > 30).length;
check((await note()).startsWith(`${both} of`), 'sort/filter: every filter must match', await note());
await radio('Any filter');
check((await note()).startsWith(`${either} of`), 'sort/filter: any filter may match', `${await note()} vs ${either}`);

// ---- Validator
await openTool(page, 'csv-validator');
await upload(page, 'messy.csv');
await ready();
const verdict = await page.locator('[data-verdict]').textContent();
check(/problem/.test(verdict), 'validator: uneven row is a problem', verdict);
const issues = await page.locator('[data-issue]').allTextContents();
check(issues.some((t) => t.includes('Line 7') && t.includes('Has 7 fields, most rows have 6')), 'validator: points at line 7 with 7 fields', issues.join(' / '));
check(issues.some((t) => t.includes('Empty row')) && issues.some((t) => /no heading/.test(t)), 'validator: empty row and blank heading noted');
await page.getByLabel('Email must be').selectOption('email');
const after = await page.locator('[data-issue]').allTextContents();
check(after.some((t) => t.includes('"grace@example" is not an email address')), 'validator: column rule checks emails', after.join(' / '));
await page.locator('[data-issue]').filter({ hasText: 'grace@example' }).click();
check((await page.locator('[role=gridcell][aria-selected=true]').textContent()) === 'grace@example', 'validator: clicking a problem selects the cell');
r = await action(page, /Save report/);
check(lines(r.path)[0] === 'Kind,Line,Column,Problem' && lines(r.path).length === after.length + 1, 'validator: report lists every problem');
await page.getByRole('button', { name: 'Change file' }).click();
await upload(page, 'sales.csv');
await ready();
check(/^Valid CSV/.test(await page.locator('[data-verdict]').textContent()), 'validator: clean file is valid');

// ---- Formatter
await openTool(page, 'csv-formatter');
await upload(page, 'people.csv');
await ready();
check((await page.locator('[data-preview]').textContent()).startsWith('Name,Code,Amount'), 'formatter: semicolons become commas');
await radio('Everything');
await radio('Windows');
r = await action(page, /Save \.csv/);
let raw = text(r.path);
check(raw.startsWith('"Name","Code"') && raw.includes('\r\n') && raw.includes('"Line one\nline two"') && raw.includes('"Says ""hi"""'), 'formatter: every value quoted, CRLF, line breaks kept', JSON.stringify(raw.slice(0, 60)));
await radio('Markdown');
r = await action(page, /Save \.md/);
raw = text(r.path);
check(raw.split(/\r?\n/)[1].startsWith('| ---') && raw.includes('| Asha ') && raw.includes('Line one line two'), 'formatter: Markdown table', raw.split(/\r?\n/).slice(0, 3).join(' / '));
await radio('Lined up');
check((await page.locator('[data-preview]').textContent()).split('\n')[1].startsWith('-----'), 'formatter: lined-up text table');

// ---- Delimiter converter, TSV to CSV, CSV to TSV
await openTool(page, 'csv-delimiter-converter');
await upload(page, ['people.csv', 'sales.csv']);
await page.getByText('people.csv').waitFor();
await page.getByRole('group', { name: 'To' }).getByRole('radio', { name: ',', exact: true }).check({ force: true });
r = await action(page, /Convert to/);
const zip = await JSZip.loadAsync(readFileSync(r.path));
const p2 = await zip.file('people.csv').async('string');
check(Object.keys(zip.files).length === 2 && p2.includes('Asha,007,"1,234.50",03/04/2026,"Line one\nline two"'), 'delimiter: ; → , with quoting, as a ZIP', p2.split('\n')[1]);
await openTool(page, 'tsv-to-csv');
await upload(page, 'sales.tsv');
await page.getByText('sales.tsv').waitFor();
r = await action(page, /Convert to CSV/);
check(r.name === 'sales.csv' && lines(r.path)[1] === '2026-01-01,North,Tea,42,$147.00,north@example.com', 'tsv→csv', lines(r.path)[1]);
await openTool(page, 'csv-to-tsv');
await upload(page, 'people.csv');
await page.getByText('people.csv').waitFor();
r = await action(page, /Convert to TSV/);
check(r.name === 'people.tsv' && lines(r.path)[0] === 'Name\tCode\tAmount\tWhen\tNote', 'csv→tsv', lines(r.path)[0]);

// ---- Charts
await openTool(page, 'csv-charts');
await upload(page, 'sales.csv');
await ready();
check((await page.locator('[data-chart] svg').count()) === 1 && (await page.locator('[data-chart] svg').getAttribute('aria-label')) === 'Total Units by Date', 'charts: starts with a line of units over dates');
await radio('Bar');
await page.getByLabel('Groups').selectOption({ label: 'Region' });
await page.getByRole('button', { name: 'Show numbers' }).click();
const cells = await page.getByRole('table', { name: 'Chart numbers' }).locator('tbody tr').allTextContents();
check(cells.length === 4 && cells[0].startsWith('East') && cells.some((c) => c === `North${unitsBy('North')}`), 'charts: totals per region, largest first', cells.join(' / '));
const bar = page.locator('[data-chart] .hit').first();
await bar.hover();
check((await page.getByRole('tooltip').textContent()).includes(`Units: ${unitsBy('East')}`), 'charts: hover shows the value');
await page.getByRole('button', { name: 'Revenue' }).click();
check((await page.locator('[data-chart] [data-legend]').count()) === 2, 'charts: two series get a legend');
r = await action(page, /Save PNG/);
const png = readFileSync(r.path);
check(png.slice(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 1920, 'charts: PNG saved at 2× width', String(png.readUInt32BE(16)));
await radio('SVG');
await radio('Night');
r = await action(page, /Save SVG/);
const svg = text(r.path);
check(svg.startsWith('<svg') && svg.includes('fill="#191c1f"') && svg.includes('>North<'), 'charts: SVG with night colours', svg.slice(0, 80));
await radio('Pie');
const pct = (await page.locator('[data-chart] [data-legend]').allTextContents()).map((t) => parseFloat(t.match(/([\d.]+)%/)[1]));
check(pct.length === 4 && Math.abs(pct.reduce((a, b) => a + b, 0) - 100) < 0.5, 'charts: pie shares add to 100%', pct.join(','));
await radio('Scatter');
await page.getByLabel('Across (x)').selectOption({ label: 'Units' });
await page.getByRole('button', { name: 'Revenue' }).click();
const pts = sales.filter((x) => x[3] && x[4]).length;
check((await note()).startsWith(`${pts} points`) && (await page.locator('[data-chart] circle').count()) === pts, 'charts: scatter plots every row with both numbers', await note());

await finish(browser, errors, 'csv');
