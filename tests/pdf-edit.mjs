import { PDFName, PDFDict, PDFArray } from '@cantoo/pdf-lib';
import { start, openTool, upload, action, pdfInfo, pdfText, check, finish, out, fx } from './lib.mjs';

const { browser, page, errors } = await start();

async function openWith(slug, file = 'sample.pdf') {
  await openTool(page, slug);
  await upload(page, file);
  await page.waitForSelector('[data-page-svg="1"]');
  await page.waitForTimeout(400);
}
const svg = (n) => page.locator(`[data-page-svg="${n}"]`);
async function clickAt(n, fx_, fy) {
  await svg(n).scrollIntoViewIfNeeded();
  const b = await svg(n).boundingBox();
  await page.mouse.click(b.x + b.width * fx_, b.y + b.height * fy);
}
async function dragOn(n, x0, y0, x1, y1) {
  await svg(n).scrollIntoViewIfNeeded();
  const b = await svg(n).boundingBox();
  await page.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * ((x0 + x1) / 2), b.y + b.height * ((y0 + y1) / 2), { steps: 4 });
  await page.mouse.move(b.x + b.width * x1, b.y + b.height * y1, { steps: 4 });
  await page.mouse.up();
}
const tool = (name) => page.getByRole('toolbar').getByRole('button', { name, exact: true }).click();

function images(doc, i) {
  const res = doc.getPages()[i].node.Resources();
  const xo = res?.lookup(PDFName.of('XObject'), PDFDict);
  if (!xo) return 0;
  return xo.keys().filter((k) => xo.lookup(k)?.dict?.get(PDFName.of('Subtype'))?.toString() === '/Image').length;
}

// ---- PDF Editor
await openWith('pdf-editor');
await tool('Text');
await clickAt(1, 0.15, 0.4);
await page.keyboard.type('Hello Sarva');
await page.keyboard.press('Escape');
await tool('Rectangle');
await dragOn(1, 0.5, 0.5, 0.8, 0.6);
await tool('Whiteout');
await dragOn(1, 0.1, 0.17, 0.5, 0.2);
await page.locator('input[aria-label="Choose an image"]').setInputFiles(fx('photo.jpg'));
await page.waitForSelector('text=Click on a page to place the image');
await clickAt(1, 0.5, 0.8);
// Line then delete it with the keyboard
await tool('Line');
await dragOn(1, 0.1, 0.9, 0.4, 0.92);
await tool('Select and move');
const before = await page.locator('[data-page-svg="1"] [data-obj]').count();
await clickAt(1, 0.25, 0.91);
await page.keyboard.press('Delete');
const after = await page.locator('[data-page-svg="1"] [data-obj]').count();
check(after === before - 1, 'Delete key removes the selected object', `${before} -> ${after}`);
await page.keyboard.press('Control+z');
check((await page.locator('[data-page-svg="1"] [data-obj]').count()) === before, 'undo brings it back');
await page.screenshot({ path: out('pdf-editor.png'), caret: 'initial' });
let r = await action(page, 'Save PDF', 'edit-1.pdf');
let info = await pdfInfo(r.path);
let text = await pdfText(r.path);
check(info.count === 6, 'editor keeps 6 pages', info.count);
check(text[0].includes('Hello Sarva'), 'typed text is in the PDF', text[0].slice(0, 120));
check(text[0].includes('Page 1') && text[1].includes('ALPHA-2'), 'original text is kept');
check(images(info.doc, 0) >= 1, 'placed image is embedded on page 1');

// Rotated page: text goes where it was put (page 6 has /Rotate 90)
await openWith('pdf-editor');
await svg(6).scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
await tool('Text');
await clickAt(6, 0.3, 0.4);
await page.keyboard.type('Rotated note');
await page.keyboard.press('Escape');
r = await action(page, 'Save PDF', 'edit-2.pdf');
text = await pdfText(r.path);
check(text[5].includes('Rotated note'), 'text on a rotated page is saved');

// ---- Annotator
await openWith('pdf-annotator');
await tool('Highlight');
await dragOn(1, 0.08, 0.16, 0.6, 0.19);
await tool('Sticky note');
await clickAt(1, 0.85, 0.3);
await page.getByLabel('Comment').fill('Please check this number');
await tool('Draw');
await dragOn(2, 0.2, 0.6, 0.6, 0.7);
await page.screenshot({ path: out('pdf-annotator.png'), caret: 'initial' });
r = await action(page, 'Save PDF', 'edit-3.pdf');
check(r.name.includes('annotated'), 'annotator file name', r.name);
info = await pdfInfo(r.path);
const annots = info.doc.getPages()[0].node.lookup(PDFName.of('Annots'), PDFArray);
const note = annots?.lookup(0, PDFDict);
check(!!note && note.get(PDFName.of('Subtype')).toString() === '/Text', 'sticky note is a real PDF comment');
check(!!note && note.lookup(PDFName.of('Contents')).decodeText() === 'Please check this number', 'comment text saved');

// ---- Studio
await openWith('pdf-studio');
await page.getByRole('button', { name: 'Delete page 3' }).click();
await page.getByRole('button', { name: 'Turn page 2' }).click();
await page.getByRole('button', { name: 'Go to page 1' }).click();
await page.getByRole('button', { name: 'Blank page' }).click();
await page.waitForTimeout(800);
await tool('Text');
await clickAt(1, 0.2, 0.5);
await page.keyboard.type('Studio text');
await page.keyboard.press('Escape');
await page.screenshot({ path: out('pdf-studio.png'), caret: 'initial' });
r = await action(page, 'Save PDF', 'edit-4.pdf');
info = await pdfInfo(r.path);
text = await pdfText(r.path);
check(info.count === 6, 'studio: one deleted, one blank added', info.count);
check(text[0].includes('Studio text') && text[1].trim() === '' && text[2].includes('Page 2'), 'studio: blank page after page 1', JSON.stringify(text.map((t) => t.slice(0, 12))));
check(info.pages[2].rot === 90, 'studio: page 2 turned', JSON.stringify(info.pages.map((p) => p.rot)));
check(!text.some((t) => t.includes('Page 3')), 'studio: page 3 gone');

// ---- Sign
await openWith('sign-pdf');
await page.getByLabel('Type', { exact: true }).check({ force: true });
await page.getByLabel('Your name').fill('Ada Lovelace');
await page.getByRole('button', { name: 'Use signature' }).click();
await clickAt(1, 0.6, 0.75);
await page.getByRole('button', { name: 'Add date' }).click();
await page.screenshot({ path: out('sign-pdf.png'), caret: 'initial' });
r = await action(page, 'Save signed PDF', 'edit-5.pdf');
check(r.name.includes('signed'), 'signed file name', r.name);
info = await pdfInfo(r.path);
text = await pdfText(r.path);
check(images(info.doc, 0) >= 1, 'signature image is on page 1');
check(/\d{4}/.test(text[0].split('ALPHA-1.')[1] ?? text[0]), 'date text added');
// Drawn signature too
await page.getByRole('button', { name: 'New signature' }).click();
const pad = await page.getByLabel('Signature pad. Draw with your mouse, finger or pen.').boundingBox();
await page.mouse.move(pad.x + 20, pad.y + 80);
await page.mouse.down();
for (let k = 0; k < 12; k += 1) await page.mouse.move(pad.x + 20 + k * 15, pad.y + 60 + (k % 2 ? 30 : -10));
await page.mouse.up();
await page.getByRole('button', { name: 'Use signature' }).click();
await clickAt(2, 0.3, 0.8);
check((await page.locator('[data-page-svg="2"] image').count()) === 1, 'drawn signature placed');

// ---- Redact
await openWith('redact-pdf');
await page.getByLabel('Words or phrases').fill('ALPHA-2');
await page.getByRole('button', { name: 'Mark matches' }).click();
await page.waitForSelector('text=Marked 1 match');
check(true, 'search marks the phrase');
await tool('Redact area');
await dragOn(4, 0.08, 0.06, 0.4, 0.13);
await page.screenshot({ path: out('redact-pdf.png'), caret: 'initial' });
r = await action(page, 'Redact and save', 'edit-6.pdf');
info = await pdfInfo(r.path);
text = await pdfText(r.path);
check(info.count === 6, 'redacted file keeps 6 pages');
check(!text[1].includes('ALPHA-2') && !text[1].includes('river'), 'redacted page has no extractable text');
check(text[0].includes('ALPHA-1') && text[2].includes('ALPHA-3'), 'other pages keep their text');
check(!text[3].includes('Page 4'), 'drawn box page is redacted too');
check(!info.doc.getTitle(), 'metadata removed by default', info.doc.getTitle());
const raw = (await import('node:fs')).readFileSync(r.path, 'latin1');
check(!raw.includes('ALPHA-2'), 'hidden text is not left anywhere in the file');

// Night mode look
await page.click('[data-theme-set="dark"]');
await openWith('pdf-editor');
await tool('Rectangle');
await dragOn(1, 0.3, 0.3, 0.6, 0.4);
await page.screenshot({ path: out('pdf-editor-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

// Phone width: pages fit, no sideways scroll of the whole page
await page.setViewportSize({ width: 390, height: 844 });
await openWith('pdf-annotator');
const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check(wide <= 1, 'no sideways scroll on a phone', wide);
await page.screenshot({ path: out('pdf-annotator-phone.png'), caret: 'initial' });

await finish(browser, errors);
