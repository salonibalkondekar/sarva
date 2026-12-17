// Browser test for Images to PDF. Needs the dev server running:
//   npm run dev    then    node tests/images-to-pdf.mjs
import { chromium } from 'playwright-core';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:4321/sarva';
const fx = (n) => new URL(`./fixtures/${n}`, import.meta.url).pathname;
const out = (n) => new URL(`./out/${n}`, import.meta.url).pathname;
let failed = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failed += 1;
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

// Home page and theme switch
await page.goto(`${BASE}/`);
check((await page.locator('h1').innerText()).includes('Every tool'), 'home page loads');
await page.click('[data-theme-set="dark"]');
check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'night mode switches on');
await page.screenshot({ path: out('home-night.png'), caret: 'initial' });
await page.reload();
check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'night mode is remembered after reload');
await page.click('[data-theme-set="light"]');
check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'light', 'day mode switches back');
await page.screenshot({ path: out('home-day.png'), caret: 'initial' });

// Search
await page.waitForTimeout(800);
await page.click('[data-search-open]');
await page.fill('dialog input', 'images to pdf');
await page.waitForSelector('dialog a[href$="/tools/images-to-pdf/"]');
check(true, 'search finds Images to PDF');
await page.keyboard.press('Escape');
check(!(await page.locator('dialog').evaluate((d) => d.open)), 'Escape closes search');

// Home drop zone hands the file to the tool
await page.setInputFiles('main input[type=file]', [fx('photo.jpg')]);
await page.click('button:has-text("Images to PDF")');
await page.waitForURL('**/tools/images-to-pdf/');
await page.screenshot({ path: out('tool-empty.png'), caret: 'initial' }).catch(() => {});
await page.waitForSelector('section[aria-label="Images"] li img');
check((await page.locator('section[aria-label="Images"] li').count()) === 1, 'file dropped on home arrives in the tool');

// Add two more, reorder, rotate
await page.setInputFiles('main input[type=file]', [fx('wide.png'), fx('tall.jpg')]);
await page.waitForFunction(() => document.querySelectorAll('section[aria-label="Images"] li').length === 3);
check(true, 'three images listed');
await page.click('button[aria-label="Move tall.jpg up"]');
const order = await page.locator('section[aria-label="Images"] li [data-name]').allInnerTexts();
check(order.join() === 'photo.jpg,tall.jpg,wide.png', `reorder works (${order.join(', ')})`);
await page.click('button[aria-label="Rotate tall.jpg"]');
await page.screenshot({ path: out('tool-day.png'), caret: 'initial' });
check(await page.locator('#tool-actions button:has-text("Create PDF")').isVisible(), 'Create PDF button is in the top bar');
check(await page.locator('#tool-actions button:has-text("Add images")').isVisible(), 'Add images button is in the top bar');

// Related menu, Local popover, favourite star
await page.click('button[popovertarget="related-pop"]');
check(await page.locator('#related-pop').isVisible(), 'Related menu opens');
await page.screenshot({ path: out('related.png'), caret: 'initial' });
await page.keyboard.press('Escape');
await page.click('button[popovertarget="local-pop"]');
check(await page.locator('#local-pop').isVisible(), 'Local popover opens');
await page.screenshot({ path: out('local.png'), caret: 'initial' });
await page.keyboard.press('Escape');
await page.click('[data-fav]');
check((await page.getAttribute('[data-fav]', 'aria-pressed')) === 'true', 'star marks the tool as a favourite');

const pick = (group, option) => page.click(`fieldset:has(legend:text-is("${group}")) label:text-is("${option}")`);

async function make(label, expectPages) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Create PDF")')]);
  await page.waitForSelector('[data-result]');
  const path = out(`${label}.pdf`);
  await download.saveAs(path);
  const pdf = await PDFDocument.load(readFileSync(path));
  const sizes = pdf.getPages().map((p) => p.getSize()).map((s) => `${Math.round(s.width)}x${Math.round(s.height)}`);
  check(pdf.getPageCount() === expectPages, `${label}: ${pdf.getPageCount()} pages, ${readFileSync(path).length} bytes, name ${download.suggestedFilename()}`);
  return { sizes, bytes: readFileSync(path).length };
}

// A4, automatic orientation: all three pictures end up landscape
const a4 = await make('a4-original', 3);
check(a4.sizes.join() === '842x595,842x595,842x595', `A4 automatic orientation (${a4.sizes.join(', ')})`);

await pick('Orientation', 'Portrait');
const portrait = await make('a4-portrait', 3);
check(portrait.sizes.every((s) => s === '595x842'), `forced portrait (${portrait.sizes.join(', ')})`);

await pick('Image placement', 'Fill page');
const fill = await make('a4-fill', 3);
check(fill.sizes.every((s) => s === '595x842'), 'fill page keeps the page size');

await pick('Page size', 'Fit image');
await pick('Margin', 'None');
const fit = await make('fit', 3);
check(new Set(fit.sizes).size > 1, `fit-to-image page sizes differ (${fit.sizes.join(', ')})`);

await pick('Quality', 'Small file');
await page.fill('label:has-text("File name") input', 'My scans');
const small = await make('small', 3);
check(small.bytes < fit.bytes, `small quality is smaller (${small.bytes} < ${fit.bytes})`);

// Wrong file type is skipped with a message
writeFileSync(out('note.txt'), 'hello');
await page.setInputFiles('main input[type=file]', [out('note.txt')]);
await page.waitForSelector('text=Skipped 1 file');
check(true, 'non-image file is skipped with a message');

// Night mode screenshot of the tool
await page.click('[data-theme-set="dark"]');
await page.screenshot({ path: out('tool-night.png'), caret: 'initial' });
await page.click('button:has-text("Remove all")');
await page.waitForSelector('text=Drop images to make a PDF');
await page.screenshot({ path: out('tool-empty-night.png'), caret: 'initial' });

// Favourite shows on home; privacy page works
await page.click('[data-theme-set="light"]');
await page.goto(`${BASE}/`);
await page.waitForSelector('text=Your favourites');
check(true, 'favourite appears on the home page');
await page.goto(`${BASE}/privacy/`);
await page.waitForSelector('text=used');
check((await page.locator('li:has-text("Web Workers")').count()) === 1, 'privacy page lists browser features');
page.once('dialog', (d) => d.accept());
await page.click('button:has-text("Erase local data")');
await page.waitForSelector('text=Erased.');
check((await page.evaluate(() => localStorage.getItem('sarva-favourites'))) === null, 'Erase local data clears favourites');
await page.screenshot({ path: out('privacy.png'), caret: 'initial' });

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/`);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check(overflow <= 0, `no sideways scroll on a phone (${overflow}px)`);
await page.screenshot({ path: out('home-phone.png'), caret: 'initial' });

check(errors.length === 0, `no browser errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
