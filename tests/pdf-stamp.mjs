import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { start, openTool, upload, action, pdfInfo, pdfText, check, finish, out, fx, BASE } from './lib.mjs';

const { browser, page, errors } = await start();
const today = new Date();
const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

async function items(path, n) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), verbosity: 0, isEvalSupported: false }).promise;
  const p = await doc.getPage(n);
  const c = await p.getTextContent();
  return { items: c.items, view: p.view };
}

// ---- Page numbers
await openTool(page, 'pdf-page-numbers');
await upload(page, 'sample.pdf');
await page.getByLabel('Page 1 of N').check({ force: true });
await page.waitForSelector('[data-overlay] span');
check((await page.locator('[data-overlay] span').innerText()) === 'Page 1 of 6', 'preview shows Page 1 of 6');
let r = await action(page, 'Add page numbers');
let text = await pdfText(r.path);
check(text[0].includes('Page 1 of 6') && text[5].includes('Page 6 of 6'), 'page numbers stamped', text[0]);
// Page 6 is turned 90°: the number must be drawn turned too, so it reads upright, at the visible bottom.
{
  const { items: its, view } = await items(r.path, 6);
  const it = its.find((i) => i.str.includes('Page 6 of 6'));
  const [a, b] = it?.transform ?? [];
  check(it && Math.abs(a) < 0.01 && b > 0 && it.transform[4] > view[2] / 2, 'number on rotated page is upright at the visible bottom', JSON.stringify(it?.transform));
}
await page.getByLabel('Skip first').fill('1');
await page.getByLabel('1', { exact: true }).check({ force: true });
r = await action(page, 'Add page numbers');
text = await pdfText(r.path);
check(!/\b1\b(?!\.)/.test(text[0].replace(/Page 1|page 1|ALPHA-1/g, '')) && text[1].includes(' 1'), 'skip first page starts numbering on page 2');
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
await page.screenshot({ path: out('stamp-numbers-night.png'), caret: 'initial' });
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));

// ---- Header & footer
await openTool(page, 'pdf-header-and-footer');
await upload(page, 'sample.pdf');
await page.waitForTimeout(300);
await page.locator('[data-group="header"]').getByLabel('Centre').fill('{page}/{pages} draft');
await page.getByLabel('Draw a line under the header and over the footer').check();
r = await action(page, 'Add header & footer');
text = await pdfText(r.path);
check(text[0].includes('Sarva sample') && text[0].includes('sample.pdf') && text[0].includes('Page 1 of 6') && text[2].includes('3/6 draft'), 'header and footer tokens filled in', text[0]);
await page.getByLabel('Skip the first page').check();
r = await action(page, 'Add header & footer');
text = await pdfText(r.path);
check(!text[0].includes('sample.pdf') && text[1].includes('sample.pdf'), 'skip first page');

// ---- Date
await openTool(page, 'add-date-to-pdf');
await upload(page, 'sample.pdf');
await page.getByLabel('Format').selectOption('iso');
await page.getByLabel('Text before the date').fill('Signed on');
await page.getByLabel('Pages').fill('1');
r = await action(page, 'Add date');
text = await pdfText(r.path);
check(text[0].includes(`Signed on ${iso}`) && !text[1].includes(iso), 'date stamped on page 1 only', text[0]);
await page.getByLabel('Pick a date').check({ force: true });
await page.getByLabel('Date to use').fill('2025-03-09');
r = await action(page, 'Add date');
text = await pdfText(r.path);
check(text[0].includes('Signed on 2025-03-09'), 'picked date used');

// ---- Watermark
await openTool(page, 'pdf-watermark');
await upload(page, 'sample.pdf');
await page.getByLabel('Watermark text').fill('DRAFT COPY');
await page.getByLabel('Pages').fill('2-3');
await page.getByLabel('Next page').click();
await page.waitForSelector('[data-overlay] span');
await page.screenshot({ path: out('stamp-watermark.png'), caret: 'initial' });
r = await action(page, 'Add watermark');
text = await pdfText(r.path);
check(!text[0].includes('DRAFT COPY') && text[1].includes('DRAFT COPY') && text[2].includes('DRAFT COPY') && !text[3].includes('DRAFT COPY'), 'watermark on pages 2-3 only');
await page.getByLabel('Tiled').check({ force: true });
await page.getByLabel('Behind content').check({ force: true });
r = await action(page, 'Add watermark', 'tiled.pdf');
text = await pdfText(r.path);
{
  const { items: its } = await items(r.path, 2);
  // Count text-drawing operators in the page's first content stream (the watermark's, when behind).
  const { doc } = await pdfInfo(r.path);
  const { decodePDFRawStream, PDFArray } = await import('@cantoo/pdf-lib');
  const contents = doc.getPage(1).node.Contents();
  const firstStream = doc.context.lookup(contents instanceof PDFArray ? contents.get(0) : contents);
  const ops = new TextDecoder().decode(decodePDFRawStream(firstStream).decode());
  const n = (ops.match(/T[jJ]\b/g) ?? []).length;
  // Behind: the watermark is drawn before the page's own text.
  const first = its.findIndex((i) => i.str.includes('DRAFT'));
  const own = its.findIndex((i) => i.str.includes('Page 2'));
  check(n >= 4 && first >= 0 && first < own, 'tiled watermark repeats, behind the content', `${n} copies, first ${first}, own ${own}`);
}
await page.getByLabel('Image', { exact: true }).check({ force: true });
await page.getByLabel('Choose watermark image').setInputFiles(fx('wide.png'));
await page.waitForSelector('[data-overlay] img');
r = await action(page, 'Add watermark');
const wi = await pdfInfo(r.path);
check(wi.count === 6 && wi.size > 200000, 'image watermark saved', wi.size);

// ---- Bates
await openTool(page, 'pdf-bates-numbering');
await upload(page, ['sample.pdf', 'short.pdf']);
await page.waitForSelector('text=ABC000007 – ABC000009');
r = await action(page, 'Add Bates numbers');
check(r.name.endsWith('.zip'), 'bates gives a zip', r.name);
{
  const z = unzipSync(new Uint8Array(readFileSync(r.path)));
  const names = Object.keys(z);
  check(names.some((n) => n.includes('ABC000001-ABC000006')) && names.some((n) => n.includes('ABC000007-ABC000009')), 'bates file names carry ranges', names.join(', '));
  const second = names.find((n) => n.startsWith('short'));
  const tmp = out('bates-short.pdf');
  (await import('node:fs')).writeFileSync(tmp, z[second]);
  const t2 = await pdfText(tmp);
  check(t2[0].includes('ABC000007') && t2[2].includes('ABC000009'), 'numbering continues into the second file');
}

// ---- Fill form
await openTool(page, 'fill-pdf-form');
await upload(page, 'form.pdf');
await page.waitForSelector('[data-found]');
check((await page.locator('[data-found]').innerText()).includes('4 fields'), 'finds 4 fields');
await page.getByRole('textbox', { name: 'name' }).fill('Ada Lovelace');
await page.getByRole('checkbox', { name: 'agree' }).check();
await page.getByRole('combobox', { name: 'country' }).selectOption('France');
await page.getByRole('radio', { name: 'large' }).check();
await page.screenshot({ path: out('stamp-fill.png'), caret: 'initial' });
r = await action(page, 'Save filled PDF');
{
  const { doc } = await pdfInfo(r.path);
  const f = doc.getForm();
  check(f.getTextField('name').getText() === 'Ada Lovelace' && f.getCheckBox('agree').isChecked() && f.getDropdown('country').getSelected()[0] === 'France' && f.getRadioGroup('size').getSelected() === 'large', 'filled values saved');
}
await page.getByLabel('Flatten after filling').check();
r = await action(page, 'Save filled PDF');
{
  const { doc } = await pdfInfo(r.path);
  text = await pdfText(r.path);
  check(doc.getForm().getFields().length === 0 && text[0].includes('Ada Lovelace'), 'fill + flatten keeps the typed text');
}
await openTool(page, 'fill-pdf-form');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-found]');
check((await page.locator('[data-found]').innerText()).includes('no fillable fields'), 'says when there are no fields');

// ---- Flatten
await openTool(page, 'flatten-pdf-form');
await upload(page, 'form.pdf');
await page.waitForSelector('[data-found]:has-text("Found 4")');
r = await action(page, 'Flatten PDF');
{
  const { doc } = await pdfInfo(r.path);
  check(doc.getForm().getFields().length === 0, 'flatten removes fields');
}
await openTool(page, 'flatten-pdf-form');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-found]:has-text("no form fields")');
r = await action(page, 'Flatten PDF');
const fi = await pdfInfo(r.path);
check(fi.count === 6, 'whole-page flatten on a PDF without fields', fi.count);

// Change file works
await page.getByRole('button', { name: 'Change file' }).click();
await page.waitForSelector('text=Drop a PDF form to flatten');
check(true, 'change file returns to the drop box');

void BASE;
await finish(browser, errors);
