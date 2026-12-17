import { start, openTool, upload, action, pdfInfo, pdfText, check, finish, out } from './lib.mjs';
import { statSync } from 'node:fs';
const preview = async () => {
  try {
    await page.waitForSelector('[data-preview] img', { timeout: 20000 });
  } catch (e) {
    console.log('PREVIEW MISSING:', await page.locator('main section').innerText());
    await page.screenshot({ path: out('layout-fail.png') });
    throw e;
  }
};

const { browser, page, errors } = await start();
const field = (label) => page.getByRole('spinbutton', { name: new RegExp('^' + label) });

// Crop: default 10 mm all round
await openTool(page, 'crop-pdf');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-crop-frame]');
await page.waitForTimeout(600);
await page.screenshot({ path: out('crop.png'), caret: 'initial' });
let r = await action(page, 'Crop PDF');
let info = await pdfInfo(r.path);
let cb = info.doc.getPage(0).getCropBox();
check(Math.abs(cb.width - (595.28 - 56.69)) < 1 && Math.abs(cb.x - 28.35) < 1, 'crop sets a smaller CropBox', JSON.stringify(cb));
check(info.doc.getPage(0).getMediaBox().width > 590, 'crop keeps MediaBox unless cut');
const cb6 = info.doc.getPage(5).getCropBox();
check(cb6.width < 595 && cb6.height < 842, 'crop works on the turned page');
// Drag the bottom-right grip in by a bit
const before = await field('Right').inputValue();
const grip = await page.locator('[data-grip="se"]').boundingBox();
await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
await page.mouse.down();
await page.mouse.move(grip.x - 40, grip.y - 40, { steps: 5 });
await page.mouse.up();
check(Number(await field('Right').inputValue()) > Number(before), 'dragging the frame changes the margins');
// Auto-trim + cut
await page.getByRole('button', { name: 'Auto-trim white margins' }).click();
await page.waitForSelector('text=Each page is trimmed to its own content');
await page.getByLabel('Cut the pages for good').check();
r = await action(page, 'Crop PDF');
info = await pdfInfo(r.path);
const mb = info.doc.getPage(0).getMediaBox();
check(mb.width < 560 && mb.height < 800, 'auto-trim + cut shrinks the page', `${mb.width}x${mb.height}`);

// Resize to Letter
await openTool(page, 'resize-pdf-pages');
await upload(page, 'sample.pdf');
await page.getByLabel('Letter').check({ force: true });
await preview();
r = await action(page, 'Resize pages');
info = await pdfInfo(r.path);
check(info.count === 6 && info.pages[0].w === 612 && info.pages[0].h === 792, 'resize to Letter', JSON.stringify(info.pages[0]));
check(info.pages[4].w === 792 && info.pages[4].h === 612 && info.pages[5].w === 792 && info.pages[5].rot === 0, 'landscape and turned pages become Letter landscape', JSON.stringify(info.pages.slice(4)));
let text = await pdfText(r.path);
check(text[0].includes('Page 1'), 'resized text still selectable');

// Margins: grow 10 mm
await openTool(page, 'add-margins-to-pdf');
await upload(page, 'sample.pdf');
r = await action(page, 'Add margins');
info = await pdfInfo(r.path);
check(info.pages[0].w === 652 && info.pages[0].h === 899, 'margins grow page by 20 mm each way', JSON.stringify(info.pages[0]));
// Shrink with colour
await page.getByLabel('Keep size, shrink content').check({ force: true });
await page.getByLabel('Margin colour code').fill('#ffeeaa');
r = await action(page, 'Add margins');
info = await pdfInfo(r.path);
check(info.pages[0].w === 595 && info.pages[0].h === 842, 'shrink keeps the page size');

// N-up
await openTool(page, 'n-up-pdf');
await upload(page, 'sample.pdf');
await preview();
await page.screenshot({ path: out('nup.png'), caret: 'initial' });
r = await action(page, 'Make N-up PDF');
info = await pdfInfo(r.path);
check(info.count === 2 && info.pages[0].w === 595 && info.pages[0].h === 842, '4-up: 2 A4 portrait sheets', JSON.stringify(info.pages));
await page.getByLabel('2', { exact: true }).check({ force: true });
r = await action(page, 'Make N-up PDF');
info = await pdfInfo(r.path);
check(info.count === 3 && info.pages[0].w === 842, '2-up: 3 landscape sheets', JSON.stringify(info.pages));

// Booklet
await openTool(page, 'pdf-booklet-maker');
await upload(page, 'sample.pdf');
await preview();
await page.screenshot({ path: out('booklet.png'), caret: 'initial' });
r = await action(page, 'Make booklet');
info = await pdfInfo(r.path);
check(info.count === 4 && info.pages.every((p) => p.w === 842 && p.h === 595), 'booklet: 6 pages → 2 sheets, 4 landscape sides', JSON.stringify(info.pages));
text = await pdfText(r.path);
check(text[0].includes('Page 1') && !text[0].includes('Page 2'), 'booklet front of sheet 1 has page 1 (and a blank)', text[0].slice(0, 80));

// Compress
await openTool(page, 'compress-pdf');
await upload(page, 'sample.pdf');
r = await action(page, 'Compress PDF');
const orig = statSync(new URL('./fixtures/sample.pdf', import.meta.url)).size;
const size = statSync(r.path).size;
check(size < orig * 0.8, 'compress makes it smaller', `${orig} → ${size}`);
text = await pdfText(r.path);
check(text[1].includes('Page 2') && text[1].includes('ALPHA-2'), 'compressed text still selectable');
check(await page.locator('[data-result]').innerText().then((t) => /smaller/.test(t)), 'compress shows the saving');
await page.screenshot({ path: out('compress.png'), caret: 'initial' });
await page.getByLabel('Maximum').check({ force: true });
r = await action(page, 'Compress PDF');
info = await pdfInfo(r.path);
check(info.count === 6, 'maximum mode keeps page count');
// Already-small file keeps original
await openTool(page, 'compress-pdf');
await upload(page, 'short.pdf');
r = await action(page, 'Compress PDF');
check(statSync(r.path).size <= statSync(new URL('./fixtures/short.pdf', import.meta.url)).size, 'never bigger than the original');

// Night screenshot
await page.click('[data-theme-set="dark"]');
await openTool(page, 'crop-pdf');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-crop-frame]');
await page.waitForTimeout(600);
await page.screenshot({ path: out('crop-night.png'), caret: 'initial' });
await openTool(page, 'n-up-pdf');
await upload(page, 'sample.pdf');
await preview();
await page.screenshot({ path: out('nup-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

await finish(browser, errors);
