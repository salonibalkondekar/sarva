// Browser tests for Text, Markdown, HTML, Word, PowerPoint and Excel to PDF.
// Needs the dev server (npm run dev) and fixtures (node tests/make-create-fixtures.mjs).
import { PDFName, PDFRawStream, PDFDict } from '@cantoo/pdf-lib';
import { start, openTool, upload, action, pdfInfo, pdfText, check, finish, out } from './lib.mjs';

const { browser, page, errors } = await start();

function imageCount(doc) {
  let n = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFRawStream ? obj.dict : obj instanceof PDFDict ? null : null;
    if (dict && dict.get(PDFName.of('Subtype'))?.toString() === '/Image') n += 1;
  }
  return n;
}
function linkCount(doc) {
  let n = 0;
  for (const p of doc.getPages()) {
    const annots = p.node.Annots();
    if (annots) n += annots.size();
  }
  return n;
}
const all = (texts) => texts.join(' ');

// ---- Text to PDF ----
await openTool(page, 'text-to-pdf');
await page.getByRole('textbox', { name: 'Text' }).fill('Hello from Sarva\n\tIndented line\nŻółć Ελληνικά');
let r = await action(page, 'Create PDF');
let info = await pdfInfo(r.path);
let text = all(await pdfText(r.path));
check(info.count === 1 && info.pages[0].w === 595, 'text: one A4 page', JSON.stringify(info.pages));
check(text.includes('Hello from Sarva') && text.includes('Ελληνικά') && text.includes('Żółć'), 'text: typed text incl. non-Latin is selectable', text.slice(0, 120));
await upload(page, 'letter.txt');
await page.waitForFunction(() => document.querySelector('textarea')?.value.includes('Dear neighbour'));
await page.getByLabel('Monospace').check({ force: true });
await page.getByLabel('Line numbers').check();
await page.getByLabel('Letter').check({ force: true });
r = await action(page, 'Create PDF');
info = await pdfInfo(r.path);
text = all(await pdfText(r.path));
check(r.name === 'letter.pdf', 'text: file name from the .txt', r.name);
check(info.pages[0].w === 612 && text.includes('Café crème') && text.includes('Kind regards'), 'text: letter size, file content kept');
await page.screenshot({ path: out('create-text.png'), caret: 'initial' });

// ---- Markdown to PDF ----
await openTool(page, 'markdown-to-pdf');
await upload(page, 'notes.md');
await page.waitForSelector('iframe[title="Preview"]');
await page.waitForTimeout(800);
await page.screenshot({ path: out('create-markdown.png'), caret: 'initial' });
await page.getByLabel('PDF pages').check({ force: true });
await page.waitForSelector('[data-page="1"] img', { timeout: 20000 });
check(true, 'markdown: PDF page preview shows');
r = await action(page, 'Create PDF');
info = await pdfInfo(r.path);
text = all(await pdfText(r.path));
check(r.name === 'notes.pdf', 'markdown: file name', r.name);
check(['Meeting Notes', 'three', 'Book the hall', 'Draft agenda', 'Asha', 'const total', 'Remember the deadline'].every((t) => text.includes(t)), 'markdown: headings, lists, tasks, table, code, quote in PDF', text.slice(0, 200));
check(text.includes('alert(1)'), 'markdown: raw HTML shown as text, not run');
check(linkCount(info.doc) >= 1, 'markdown: link is clickable');

// ---- HTML to PDF ----
await openTool(page, 'html-to-pdf');
await upload(page, 'page.html');
await page.waitForSelector('iframe[title="Preview"]');
r = await action(page, 'Create PDF');
info = await pdfInfo(r.path);
text = all(await pdfText(r.path));
check(r.name === 'page.pdf', 'html: file name', r.name);
check(['Product Sheet', 'Model X', '90 seconds', 'Limited offer', 'Auto shut-off', '2200 W', 'Buy now'].every((t) => text.includes(t)), 'html: content in PDF', text.slice(0, 200));
check(!text.includes('evil'), 'html: scripts ignored');
check(imageCount(info.doc) === 1, 'html: embedded picture kept, web picture skipped', imageCount(info.doc));
check((await page.locator('[data-result]').innerText()).includes('left out'), 'html: says a web picture was left out');

// ---- Word to PDF ----
await openTool(page, 'word-to-pdf');
await upload(page, 'report.docx');
await page.waitForSelector('[data-page="1"] img', { timeout: 30000 });
await page.screenshot({ path: out('create-word.png'), caret: 'initial' });
r = await action(page, 'Create PDF');
info = await pdfInfo(r.path);
text = all(await pdfText(r.path));
check(r.name === 'report.pdf', 'word: file name', r.name);
check(['Annual River Report', 'bold words', 'italic words', 'Findings', 'Water quality improved', 'Fish counts doubled', 'North gate', '6.8', 'End of report'].every((t) => text.includes(t)), 'word: headings, text, list, table in PDF', text.slice(0, 200));
check(imageCount(info.doc) === 1, 'word: picture embedded', imageCount(info.doc));

// ---- PowerPoint to PDF ----
await openTool(page, 'powerpoint-to-pdf');
await upload(page, 'deck.pptx');
await page.waitForSelector('[data-page="2"] img', { timeout: 30000 });
await page.screenshot({ path: out('create-pptx.png'), caret: 'initial' });
r = await action(page, 'Create PDF');
info = await pdfInfo(r.path);
const slides = await pdfText(r.path);
check(info.count === 2 && info.pages[0].w === 720 && info.pages[0].h === 405, 'pptx: 2 pages at slide size', JSON.stringify(info.pages));
check(slides[0].includes('Quarterly Results') && slides[0].includes('Revenue grew') && slides[0].includes('Costs stayed flat') && slides[0].includes('Shape label'), 'pptx: slide 1 text (placeholders + shape)', slides[0]);
check(slides[1].includes('Thank you for listening') && slides[1].includes('West') && slides[1].includes('420'), 'pptx: slide 2 text and table', slides[1]);
check(!all(slides).includes('Click to add'), 'pptx: layout prompts not drawn');
check(imageCount(info.doc) === 1, 'pptx: picture embedded', imageCount(info.doc));

// ---- Excel to PDF ----
await openTool(page, 'excel-to-pdf');
await upload(page, 'sales.xlsx');
await page.waitForSelector('[data-page="1"] img', { timeout: 30000 });
r = await action(page, 'Create PDF');
info = await pdfInfo(r.path);
let sheets = await pdfText(r.path);
check(info.pages[0].w > info.pages[0].h, 'excel: landscape by default');
check(all(sheets).includes('Month 80') && all(sheets).includes('Figures are estimates'), 'excel: both sheets in PDF');
check(info.count >= 3 && sheets[1].includes('Revenue') && sheets[1].includes('Month'), 'excel: header row repeated on page 2', `${info.count} pages`);
await page.getByLabel('Notes').uncheck();
await page.waitForTimeout(400);
r = await action(page, 'Create PDF');
sheets = await pdfText(r.path);
check(!all(sheets).includes('Figures are estimates'), 'excel: unticked sheet left out');

// Night mode screenshot
await page.click('[data-theme-set="dark"]');
await page.waitForTimeout(300);
await page.screenshot({ path: out('create-excel-night.png'), caret: 'initial' });
await openTool(page, 'markdown-to-pdf');
await upload(page, 'notes.md');
await page.waitForSelector('iframe[title="Preview"]');
await page.waitForTimeout(800);
await page.screenshot({ path: out('create-markdown-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

await finish(browser, errors);
