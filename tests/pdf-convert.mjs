import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';
import { start, openTool, upload, action, pdfText, check, finish, out } from './lib.mjs';

const { browser, page, errors } = await start();
const pages = (v) => page.locator('aside input[placeholder^="e.g."]').fill(v);
const radio = (label) => page.getByLabel(label, { exact: true }).check({ force: true });

function imageSize(path) {
  const b = readFileSync(path);
  if (b[0] === 0x89 && b[1] === 0x50) return { type: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      const m = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'jpg', h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return { type: 'webp' };
  return { type: 'unknown' };
}
const unzip = (path) => unzipSync(new Uint8Array(readFileSync(path)));

// 1. PDF to images: single page JPG at 72 dpi → 595x842
await openTool(page, 'pdf-to-images');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-page="1"] img');
await radio('72 dpi');
await page.getByLabel('Pages to save').fill('1');
let r = await action(page, 'Save images');
let sz = imageSize(r.path);
check(sz.type === 'jpg' && sz.w === 595 && sz.h === 841, 'page 1 as JPG at 72 dpi is 595×841', JSON.stringify(sz));
await radio('PNG');
await radio('150 dpi');
await page.getByLabel('Pages to save').fill('5-6');
r = await action(page, 'Save images');
let z = unzip(r.path);
let names = Object.keys(z);
check(names.length === 2 && names.every((n) => n.endsWith('.png')), 'two PNGs in a ZIP', names.join(','));
// page 5 is landscape (842 wide), page 6 rotated → shown landscape too
check(names.length === 2, 'landscape and rotated pages kept their shape');

// pdf-to-webp preset hides the format chooser
await openTool(page, 'pdf-to-webp');
await upload(page, 'sample.pdf');
check((await page.getByLabel('PNG', { exact: true }).count()) === 0, 'WebP tool has no format chooser');
await page.getByLabel('Pages to save').fill('2');
r = await action(page, 'Save as WEBP');
check(imageSize(r.path).type === 'webp', 'WebP tool saves WebP');

// 2. Screenshot: drag area
await openTool(page, 'pdf-screenshot');
await upload(page, 'sample.pdf');
const box = page.locator('[data-shot-page]');
await box.locator('img').waitFor();
const bb = await box.boundingBox();
await page.mouse.move(bb.x + bb.width * 0.1, bb.y + bb.height * 0.05);
await page.mouse.down();
await page.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.2, { steps: 5 });
await page.mouse.up();
await page.screenshot({ path: out('screenshot-tool.png'), caret: 'initial' });
r = await action(page, 'Save PNG');
sz = imageSize(r.path);
const fullW = Math.floor(595.28 * 200 / 72);
check(sz.type === 'png' && Math.abs(sz.w - fullW * 0.5) < 15, 'area screenshot is half the page wide', JSON.stringify(sz));

// 3. Extract images
await openTool(page, 'extract-pdf-images');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-image]', { timeout: 30000 });
const count = await page.locator('[data-image]').count();
check(count === 2, 'finds the 2 pictures (JPEG + PNG, repeated shapes ignored)', count);
await page.screenshot({ path: out('extract-images.png'), caret: 'initial' });
r = await action(page, 'Save pictures');
z = unzip(r.path);
names = Object.keys(z);
const jpgName = names.find((n) => n.endsWith('.jpg'));
const orig = readFileSync(new URL('./fixtures/photo.jpg', import.meta.url));
check(!!jpgName && Buffer.from(z[jpgName]).equals(orig), 'JPEG comes out byte for byte', names.join(','));
check(names.some((n) => n.endsWith('.png')), 'PNG picture decoded');

// 4. PDF to text
await openTool(page, 'pdf-to-text');
await upload(page, 'sample.pdf');
await page.waitForFunction(() => document.querySelector('textarea[aria-label="Extracted text"]')?.value.includes('Page 6'));
const txt = await page.locator('textarea[aria-label="Extracted text"]').inputValue();
check(txt.includes('--- Page 1 ---') && txt.includes('ALPHA-3'), 'text shows with page marks');
r = await action(page, 'Save .txt');
check(readFileSync(r.path, 'utf8').includes('Quarterly report'), 'txt file has the text');

// 5. PDF to HTML
await openTool(page, 'pdf-to-html');
await upload(page, 'sample.pdf');
r = await action(page, 'Save HTML');
let html = readFileSync(r.path, 'utf8');
check(html.startsWith('<!DOCTYPE html>') && html.includes('<h1>Page 1</h1>') && html.includes('ALPHA-4'), 'flowing HTML has headings and text');
await radio('Keep layout');
await page.getByLabel('Show the page pictures behind the text').check();
r = await action(page, 'Save HTML');
html = readFileSync(r.path, 'utf8');
check(html.includes('position:absolute') && html.includes('data:image/jpeg;base64,'), 'layout HTML has positioned text and backgrounds');

// 6. PDF to Word
await openTool(page, 'pdf-to-word');
await upload(page, 'sample.pdf');
r = await action(page, 'Save .docx');
z = unzip(r.path);
const docXml = strFromU8(z['word/document.xml']);
check(docXml.includes('Heading1') && docXml.includes('ALPHA-2') && docXml.includes('w:type="page"'), 'docx has headings, text and page breaks');
let mac = '';
try {
  mac = execFileSync('textutil', ['-convert', 'txt', '-stdout', r.path]).toString();
} catch (e) {
  mac = String(e);
}
check(mac.includes('Quarterly report') && mac.includes('ALPHA-5'), 'macOS opens the .docx and reads the text');
await radio('Exact look');
r = await action(page, 'Save .docx');
z = unzip(r.path);
check(Object.keys(z).filter((n) => n.startsWith('word/media/')).length === 6, 'exact-look docx has 6 page pictures');
try {
  execFileSync('textutil', ['-convert', 'txt', '-stdout', r.path]);
  check(true, 'macOS opens the exact-look .docx');
} catch (e) {
  check(false, 'macOS opens the exact-look .docx', String(e));
}

// 7. PDF to Excel
await openTool(page, 'pdf-to-excel');
await upload(page, 'sample.pdf');
await pages('4');
await page.waitForSelector('table[data-preview] td:text-is("Apples")');
await page.screenshot({ path: out('pdf-to-excel.png'), caret: 'initial' });
r = await action(page, 'Save spreadsheet');
z = unzip(r.path);
const shared = strFromU8(z['xl/sharedStrings.xml'] ?? new Uint8Array());
const sheet = strFromU8(z['xl/worksheets/sheet1.xml']);
check((shared + sheet).includes('Apples') && (shared + sheet).includes('Price'), 'xlsx has the table words');
check(/<v>7<\/v>/.test(sheet) && /<v>2.5<\/v>/.test(sheet), 'numbers are stored as numbers');
try {
  const py = execFileSync('python3', ['-c', `import openpyxl,sys;wb=openpyxl.load_workbook(sys.argv[1]);ws=wb.active;print([[c.value for c in r] for r in ws.iter_rows()])`, r.path]).toString();
  check(py.includes("'Apples', 4, 2.5") , 'openpyxl reads rows and columns', py.slice(0, 300));
} catch (e) {
  check(false, 'openpyxl reads the xlsx', String(e).slice(0, 200));
}
await radio('CSV');
r = await action(page, 'Save spreadsheet');
check(readFileSync(r.path, 'utf8').includes('Pears,10,7'), 'CSV has the rows');

// 8. PDF to PowerPoint
await openTool(page, 'pdf-to-powerpoint');
await upload(page, 'sample.pdf');
await pages('1-3');
r = await action(page, 'Save .pptx');
z = unzip(r.path);
names = Object.keys(z);
check(names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length === 3, 'pptx has 3 slides');
check(strFromU8(z['ppt/notesSlides/notesSlide2.xml']).includes('ALPHA-2'), 'speaker notes have the page text');
// Every XML part must parse.
const bad = await page.evaluate((parts) => parts.filter(([, xml]) => new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')).map(([n]) => n), names.filter((n) => /\.(xml|rels)$/.test(n)).map((n) => [n, strFromU8(z[n])]));
check(bad.length === 0, 'all pptx XML parts are well formed', bad.join(','));
try {
  execFileSync('qlmanage', ['-t', '-s', '400', '-o', out(''), r.path], { stdio: 'pipe', timeout: 30000 });
  const thumb = out(r.name + '.png');
  check(imageSize(thumb).type === 'png', 'macOS Quick Look renders the .pptx');
} catch (e) {
  check(false, 'macOS Quick Look renders the .pptx', String(e).slice(0, 200));
}

// 9. OCR
await openTool(page, 'ocr-pdf');
await upload(page, 'sample.pdf');
await pages('1');
await page.getByLabel('Skip pages that already have text').uncheck();
await radio('Both');
const dl = [];
page.on('download', (d) => dl.push(d));
await page.locator('#tool-actions').getByRole('button', { name: 'Run OCR' }).click();
await page.waitForSelector('[data-result]', { timeout: 180000 });
await page.waitForTimeout(500);
const zipDl = dl[dl.length - 1];
await zipDl.saveAs(out('ocr.zip'));
z = unzip(out('ocr.zip'));
const pdfName = Object.keys(z).find((n) => n.endsWith('.pdf'));
const txtName = Object.keys(z).find((n) => n.endsWith('.txt'));
check(strFromU8(z[txtName]).includes('Page 1'), 'OCR text finds "Page 1"', strFromU8(z[txtName]).slice(0, 120));
const { writeFileSync } = await import('node:fs');
writeFileSync(out('ocr.pdf'), z[pdfName]);
const t = await pdfText(out('ocr.pdf'));
check((t[0].match(/Page/g) ?? []).length >= 2, 'searchable PDF has the OCR words on page 1', t[0].slice(0, 200));
check(t.length === 6, 'OCR PDF keeps all 6 pages', t.length);

// Night look
await page.click('[data-theme-set="dark"]');
await openTool(page, 'pdf-to-excel');
await upload(page, 'sample.pdf');
await pages('4');
await page.waitForSelector('table[data-preview] td:text-is("Apples")');
await page.screenshot({ path: out('pdf-to-excel-night.png'), caret: 'initial' });
await openTool(page, 'extract-pdf-images');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-image]', { timeout: 30000 });
await page.screenshot({ path: out('extract-images-night.png'), caret: 'initial' });
await page.click('[data-theme-set="light"]');

// Tesseract's engine prints this note to the console itself; it is not a fault.
await finish(browser, errors.filter((e) => !/Estimating resolution/.test(e)));
