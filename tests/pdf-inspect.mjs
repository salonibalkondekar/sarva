// Browser tests for the PDF "View and inspect" tools. Needs the dev server.
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';
import { start, openTool, upload, action, pdfInfo, check, finish, out, fx } from './lib.mjs';

// A changed copy of sample.pdf for Compare PDFs: new text on page 3, last page removed.
{
  const doc = await PDFDocument.load(readFileSync(fx('sample.pdf')));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.getPage(2).drawText('A NEW PARAGRAPH ADDED HERE', { x: 60, y: 500, size: 16, font, color: rgb(0, 0, 0) });
  doc.removePage(5);
  writeFileSync(out('changed.pdf'), await doc.save());
}

const { browser, page, errors } = await start();
const shot = (name) => page.screenshot({ path: out(`inspect-${name}.png`), caret: 'initial' });
const text = (sel) => page.locator(sel).first().innerText();

// Viewer
await openTool(page, 'pdf-viewer');
await upload(page, 'sample.pdf');
await page.waitForSelector('.pdfViewer .page canvas', { timeout: 20000 });
check((await page.locator('.pdfViewer .page').count()) === 6, 'viewer lays out 6 pages');
await page.fill('input[aria-label="Find in document"]', 'confidential');
await page.keyboard.press('Enter');
await page.waitForFunction(() => /of 6/.test(document.querySelector('[data-matches]')?.textContent ?? ''), null, { timeout: 15000 });
check((await page.locator('.textLayer .highlight').count()) > 0, 'viewer find highlights matches');
await page.getByLabel('Page number').fill('4');
await page.getByLabel('Page number').press('Enter');
await page.waitForTimeout(500);
check((await page.getByLabel('Page number').inputValue()) === '4', 'viewer jumps to page 4');
await shot('viewer');

// Presentation
await openTool(page, 'pdf-presentation-mode');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-page="6"] img');
await page.locator('#tool-actions').getByRole('button', { name: 'Start presenting' }).click();
await page.waitForSelector('[data-presenting="1"] img');
await page.keyboard.press('ArrowRight');
await page.waitForSelector('[data-presenting="2"]');
await page.keyboard.press('End');
await page.waitForSelector('[data-presenting="6"]');
check(true, 'presentation moves with arrow keys and End');
await page.waitForSelector('[data-presenting="6"] img[alt="Page 6"]');
await shot('presenting');
await page.keyboard.press('Escape');
await page.waitForSelector('[data-presenting]', { state: 'detached' });
check(true, 'presentation closes with Escape');

// Compare
await openTool(page, 'compare-pdfs');
await page.locator('[data-slot="Original"] input[type=file]').setInputFiles(fx('sample.pdf'));
await page.locator('[data-slot="Changed version"] input[type=file]').setInputFiles(out('changed.pdf'));
await page.waitForFunction(() => /differ|No differences/.test(document.querySelector('[data-compare-summary]')?.textContent ?? ''), null, { timeout: 60000 });
const summary = await text('[data-compare-summary]');
check(/2 of 6 pages/.test(summary), 'compare finds 2 differing pages', summary);
await page.getByRole('button', { name: /^Page 3/ }).click();
await page.waitForSelector('[data-text-diff]');
check((await text('[data-text-diff] ins')).includes('NEW'), 'compare shows added text');
await page.waitForSelector('[data-compare-view="3"] img');
await shot('compare');

// Metadata
await openTool(page, 'pdf-metadata');
await upload(page, 'sample.pdf');
await page.waitForFunction(() => document.querySelector('main input')?.value !== undefined);
await page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Sarva sample'));
check((await page.getByLabel('Author').inputValue()) === 'Test Author', 'metadata shows author');
await page.getByLabel('Title').fill('Edited title');
let r = await action(page, 'Save PDF', 'meta.pdf');
let info = await pdfInfo(r.path);
check(info.doc.getTitle() === 'Edited title' && info.doc.getAuthor() === 'Test Author', 'metadata edit saved', `${info.doc.getTitle()} / ${info.doc.getAuthor()}`);
await shot('metadata');

// Remove metadata
await openTool(page, 'remove-pdf-metadata');
await upload(page, 'sample.pdf');
await page.waitForSelector('text=Test Author');
r = await action(page, 'Remove and save', 'clean.pdf');
info = await pdfInfo(r.path);
check(!info.doc.getTitle() && !info.doc.getAuthor() && info.count === 6, 'metadata removed', String(info.doc.getTitle()));
check(!readFileSync(r.path, 'latin1').includes('Test Author'), 'author text gone from the file');

// Size analyzer
await openTool(page, 'pdf-size-analyzer');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-cat="Images"]');
check(true, 'size analyzer shows images');
r = await action(page, 'Download report', 'size.json');
const size = JSON.parse(readFileSync(r.path, 'utf8'));
check(size.fileSize === readFileSync(fx('sample.pdf')).length && size.categories[0].percent > 50, 'size report: images are most of the file', JSON.stringify(size.categories[0]));
await shot('size');

// Structure inspector
await openTool(page, 'pdf-structure-inspector');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-tree]');
check((await text('[data-tree]')).includes('/Catalog'), 'structure shows the catalog');
await page.getByRole('button', { name: 'All objects' }).click();
await page.getByLabel('Filter objects').fill('Font');
await page.locator('[data-tree]').waitFor();
await page.getByLabel('Go to object').fill('1');
await page.getByRole('button', { name: 'Go', exact: true }).click();
await page.waitForSelector('text=Object 1');
const firstStream = page.getByRole('button', { name: 'Show data', exact: true }).first();
// Open a page object, then its content stream.
await page.getByLabel('Filter objects').fill('Page');
await page.locator('li button', { hasText: /Page$/ }).first().click();
await page.getByLabel('Expand /Contents').first().click();
await page.getByLabel('Expand [0]').first().click();
if (await firstStream.count()) {
  await firstStream.click();
  await page.waitForSelector('[data-stream] pre');
  check((await text('[data-stream] pre')).length > 10, 'structure previews stream data');
} else check(false, 'structure previews stream data', 'no stream button');
await shot('structure');

// Page counter
await openTool(page, 'pdf-page-counter');
await upload(page, ['sample.pdf', 'short.pdf', 'locked.pdf']);
await page.waitForFunction(() => document.querySelector('[data-total]')?.textContent === '15', null, { timeout: 20000 });
check(true, 'page counter totals 15 pages');
check((await page.locator('[data-file="locked.pdf"]').innerText()).includes('Locked'), 'locked file marked');
r = await action(page, 'Download CSV', 'count.csv');
check(readFileSync(r.path, 'utf8').includes('Total,15'), 'CSV has the total');

// Page sizes
await openTool(page, 'pdf-page-size-and-orientation');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-summary]');
const sizes = await text('[data-summary]');
check(/4 pages A4 portrait/.test(sizes) && /2 pages A4 landscape/.test(sizes), 'page sizes summary', sizes);
check((await page.locator('table tbody tr').nth(5).innerText()).includes('90°'), 'page 6 rotation 90');
await shot('sizes');

// Version
await openTool(page, 'pdf-version-checker');
await upload(page, 'locked.pdf');
await page.getByLabel('Password').fill('secret');
await page.getByRole('button', { name: 'Open' }).click();
await page.waitForSelector('[data-row="Encryption"]');
check((await text('[data-row="Encryption"]')).includes('AES 256'), 'version checker sees AES-256');
check((await text('[data-row="Header version"]')).includes('PDF'), 'header version shown');

// Fonts
await openTool(page, 'pdf-font-inspector');
await upload(page, 'sample.pdf');
await page.waitForSelector('table[aria-label="Fonts"]');
const fonts = await text('table[aria-label="Fonts"]');
check(fonts.includes('Helvetica') && fonts.includes('Helvetica-Bold') && fonts.includes('No · standard'), 'fonts: Helvetica, not embedded', fonts.slice(0, 200));
await shot('fonts');

// Attachments
await openTool(page, 'pdf-attachment-extractor');
await upload(page, 'attach.pdf');
await page.waitForSelector('[data-attachment]');
check((await text('[data-attachment]')) === 'notes.txt', 'attachment listed');
r = await action(page, 'Download all', 'notes.txt');
check(readFileSync(r.path, 'utf8') === 'hello from the attachment\n', 'attachment content correct');
await openTool(page, 'pdf-attachment-extractor');
await upload(page, 'sample.pdf');
await page.waitForSelector('text=No attachments');
check(true, 'no attachments said clearly');

// Colour
await openTool(page, 'pdf-color-space-inspector');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-summary]');
check((await text('[data-summary]')) === 'RGB only', 'colour: RGB only', await text('[data-summary]'));
await shot('colour');

// Words
await openTool(page, 'pdf-word-counter');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-stat="Words"]');
const words = Number((await text('[data-stat="Words"] .h-display')).replace(/\D/g, ''));
check(words > 80 && words < 200, 'word count plausible', String(words));
await page.getByLabel('Pages to count').fill('1');
await page.waitForTimeout(300);
const one = Number((await text('[data-stat="Words"] .h-display')).replace(/\D/g, ''));
check(one > 10 && one < 25, 'page 1 word count', String(one));
await shot('words');

// Night mode screenshots
await page.evaluate(() => localStorage.setItem('sarva-theme', 'dark'));
for (const [slug, file, sel] of [
  ['pdf-size-analyzer', 'sample.pdf', '[data-cat="Images"]'],
  ['pdf-font-inspector', 'sample.pdf', 'table'],
  ['pdf-word-counter', 'sample.pdf', '[data-stat="Words"]'],
  ['pdf-structure-inspector', 'sample.pdf', '[data-tree]'],
  ['pdf-viewer', 'sample.pdf', '.pdfViewer .page canvas'],
]) {
  await openTool(page, slug);
  await upload(page, file);
  await page.waitForSelector(sel);
  await page.waitForTimeout(600);
  await page.screenshot({ path: out(`inspect-night-${slug}.png`), caret: 'initial' });
}
await page.evaluate(() => localStorage.setItem('sarva-theme', 'light'));

await finish(browser, errors);
