// Browser tests for File Inspector, File Type Detector, Hex Viewer and File
// Compare. Needs: npm run dev, and tests/make-files-fixtures.mjs run once.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { start, openTool, upload, action, check, finish, fx, out, pdfInfo } from './lib.mjs';

const { browser, page, errors } = await start();
const hash = (algo, path) => createHash(algo).update(readFileSync(path)).digest('hex');
const text = (sel) => page.locator(sel).first().textContent();
const stat = (label) => page.locator(`[data-stat="${label}"]`).textContent();

// ── File Inspector ──
const png = fx('project/images/really-a-png.jpg');
await openTool(page, 'file-inspector');
await upload(page, png);
await page.waitForSelector('[data-sum=sha256] code:text-matches("^[0-9a-f]{64}$")', { timeout: 20000 });
check((await stat('Really is')).includes('PNG image'), 'inspector: a PNG named .jpg is found to be a PNG');
check((await stat('Extension')).includes('Should be .png') && (await page.locator('[data-mismatch]').count()) === 1, 'inspector: says the extension is wrong');
check((await text('[data-sum=sha256] code')) === hash('sha256', png), 'inspector: SHA-256 is right');
check((await text('[data-sum=md5] code')) === hash('md5', png) && (await text('[data-sum=sha1] code')) === hash('sha1', png), 'inspector: MD5 and SHA-1 are right');
const ihdr = readFileSync(png);
const dims = `${ihdr.readUInt32BE(16)} × ${ihdr.readUInt32BE(20)} px`;
await page.waitForSelector('text=Picture size');
check((await page.locator('main').textContent()).includes(dims), `inspector: picture size ${dims}`);
await page.getByLabel('Checksum to compare').fill(`SHA256 (really-a-png.jpg) = ${hash('sha256', png).toUpperCase()}`);
check((await page.locator('main').textContent()).includes('SHA-256 matches'), 'inspector: a pasted checksum line matches');
await page.getByLabel('Checksum to compare').fill(hash('md5', fx('photo.jpg')));
check((await page.locator('main').textContent()).includes('MD5 does not match'), 'inspector: a wrong checksum is caught');
{
  const { path } = await action(page, 'Save report');
  const r = JSON.parse(readFileSync(path, 'utf8'));
  check(r.checksums['SHA-256'] === hash('sha256', png) && r.type.extensionFits === false, 'inspector: report has the checksums and the verdict');
}
await openTool(page, 'file-inspector');
await upload(page, 'notes.txt');
await page.waitForSelector('text=Line endings');
const notes = readFileSync(fx('notes.txt'), 'utf8');
const lines = notes.split(/\n/).length - (notes.endsWith('\n') ? 1 : 0);
check((await page.locator('main').textContent()).includes('Text') && (await page.locator('table[aria-label=Content]').textContent()).includes(`Lines${lines}`), `inspector: text file, ${lines} lines`);
await openTool(page, 'file-inspector');
await upload(page, 'sample.pdf');
await page.waitForSelector('text=Pages', { timeout: 20000 });
const pages = (await pdfInfo(fx('sample.pdf'))).count;
check((await page.locator('table[aria-label=Details]').textContent()).includes(`Pages${pages}`), `inspector: PDF page count (${pages})`);
await openTool(page, 'file-inspector');
await upload(page, 'project.zip');
await page.waitForSelector('text=Files inside', { timeout: 20000 });
check((await page.locator('table[aria-label=Details]').textContent()).includes('Files inside13'), 'inspector: counts files in a ZIP');

// ── File Type Detector ──
await openTool(page, 'file-type-detector');
await page.locator('input[aria-label="Choose folder"]').setInputFiles(fx('project'));
await page.waitForFunction(() => !document.querySelector('[data-stat=Files]')?.textContent?.includes('Reading'), null, { timeout: 20000 });
check((await stat('Files')).includes('13') && (await stat('Wrong extension')).includes('1') && (await stat('Unknown kind')).includes('1'), 'types: 13 files, 1 wrong, 1 unknown');
const types = {
  'book.xlsx': 'Excel workbook', 'deck.pptx': 'PowerPoint deck', 'report.docx': 'Word document', 'photo.heic': 'HEIC image', 'song.mp3': 'MP3 audio', 'clip.mp4': 'MP4 video', 'tone.wav': 'WAV audio', 'book.ods': 'OpenDocument spreadsheet', 'book.numbers': 'Numbers spreadsheet', 'icon.ico': 'Icon', 'anim.gif': 'GIF image', 'logo.svg': 'SVG image', 'data.json': 'JSON data', 'clip.webm': 'Matroska video', 'tall.tiff': 'TIFF image', 'wide.bmp': 'Bitmap image', 'project.7z': '7-Zip archive', 'sample.rar': 'RAR archive', 'project.tar.gz': 'Gzip file', 'project.tar': 'TAR archive',
};
await page.locator('input[aria-label="Choose files"]').first().setInputFiles(Object.keys(types).map(fx));
await page.waitForFunction((n) => document.querySelectorAll('[data-types] tbody tr').length === n && !document.querySelector('[data-stat=Files]')?.textContent?.includes('Reading'), 13 + Object.keys(types).length, { timeout: 30000 });
const wrongTypes = [];
for (const [f, name] of Object.entries(types)) {
  const row = await page.locator(`[data-row="${f}"]`).textContent();
  if (!row.includes(name) || !row.includes('Fits')) wrongTypes.push(`${f}: ${row}`);
}
check(!wrongTypes.length, `types: ${Object.keys(types).length} common formats recognised and fit their names`, wrongTypes.slice(0, 3).join(' | '));
await page.getByText('Wrong only').click();
check((await page.locator('[data-types] tbody tr').count()) === 1, 'types: "Wrong only" shows just the misnamed file');
{
  const { path, name } = await action(page, 'Fix 1 name');
  check(name === 'really-a-png.png' && Buffer.compare(readFileSync(path), readFileSync(png)) === 0, 'types: fixing renames the file and keeps its bytes', name);
}
{
  const { path } = await action(page, 'Save report');
  const rows = readFileSync(path, 'utf8').trim().split('\n');
  check(rows.length === 1 + 13 + Object.keys(types).length, 'types: report lists every file');
}

// ── Hex Viewer ──
const pdf = readFileSync(fx('sample.pdf'));
await openTool(page, 'hex-viewer');
await upload(page, 'sample.pdf');
await page.waitForSelector('[data-row="0"] [data-off="3"]:not(:text("··"))');
check((await page.locator('[data-row="0"]').textContent()).includes('25504446'), 'hex: first bytes are %PDF');
check((await text('[data-value=Int8]')) === '37' && (await text('[data-value=UInt32]')) === String(pdf.readUInt32LE(0)), 'hex: inspector reads numbers at the cursor');
await page.getByText('Big', { exact: true }).click();
check((await text('[data-value=UInt32]')) === String(pdf.readUInt32BE(0)), 'hex: big-endian switch');
await page.getByPlaceholder('0x1F4, 500 or 50%').fill('0x200');
await page.getByRole('button', { name: 'Go', exact: true }).click();
check((await page.locator('aside').last().textContent()).includes('At 0x200') && (await page.locator('[data-row="32"]').count()) === 1, 'hex: go to an offset');
await page.getByLabel('Find', { exact: true }).fill('endobj');
await page.getByRole('button', { name: 'Find next' }).click();
await page.waitForSelector('[data-find]:text("Found")');
const first = pdf.indexOf('endobj', 0x200);
check((await text('[data-find]')).includes(`(${first.toLocaleString('en-US')})`) || (await text('[data-find]')).includes(`0x${first.toString(16).toUpperCase()}`), `hex: finds text after the cursor (0x${first.toString(16)})`);
await page.getByRole('button', { name: 'Find next' }).click();
await page.waitForFunction((x) => document.querySelector('[data-find]')?.textContent?.includes(x), `0x${pdf.indexOf('endobj', first + 1).toString(16).toUpperCase()}`);
check(true, 'hex: next match');
await page.getByText('Hex bytes').click();
await page.getByLabel('Find', { exact: true }).fill('FF D8 FF');
await page.getByRole('button', { name: 'Find previous' }).click();
await page.waitForFunction((x) => document.querySelector('[data-find]')?.textContent?.includes(x), `0x${pdf.indexOf(Buffer.from([0xff, 0xd8, 0xff])).toString(16).toUpperCase()}`);
check(true, 'hex: finds bytes, searching backwards');
check((await text('[data-selection]')).includes('3 bytes picked'), 'hex: the match is selected');
{
  const { path } = await action(page, 'Save selection');
  check(Buffer.compare(readFileSync(path), Buffer.from([0xff, 0xd8, 0xff])) === 0, 'hex: save the selected bytes');
}
await page.getByPlaceholder('0x1F4, 500 or 50%').fill('0');
await page.getByRole('button', { name: 'Go', exact: true }).click();
await page.locator('[data-off="16"]').first().click();
await page.locator('[data-hex]').focus();
await page.keyboard.press('Shift+ArrowRight');
await page.keyboard.press('Shift+ArrowRight');
await page.keyboard.press('Shift+ArrowDown');
check((await text('[data-selection]')).includes('19 bytes picked'), 'hex: click and shift-arrows select a range');
await page.locator('fieldset', { hasText: 'Bytes per row' }).getByText('32').click();
check((await page.locator('[data-row="1"]').textContent()).startsWith('00000020'), 'hex: 32 bytes per row');
// A big file: only what's on screen is read.
const big = out('big-60mb.bin');
const buf = Buffer.alloc(60 * 1024 * 1024);
for (let i = 0; i < buf.length; i += 4096) buf.writeUInt32LE(i, i);
buf.write('NEEDLE-AT-THE-END', buf.length - 100);
writeFileSync(big, buf);
await openTool(page, 'hex-viewer');
await upload(page, big);
await page.waitForSelector('[data-hex] [data-row]');
await page.getByPlaceholder('0x1F4, 500 or 50%').fill('50%');
await page.getByRole('button', { name: 'Go', exact: true }).click();
const half = Math.floor(buf.length / 2);
await page.waitForSelector(`[data-off="${half}"]:not(:text("··"))`);
check((await page.locator(`[data-off="${half}"]`).first().textContent()) === buf[half].toString(16).padStart(2, '0').toUpperCase(), 'hex: 60 MB file, jump to the middle');
await page.getByLabel('Find', { exact: true }).fill('NEEDLE-AT');
await page.getByRole('button', { name: 'Find next' }).click();
await page.waitForSelector('[data-find]:text("Found")', { timeout: 30000 });
check((await text('[data-find]')).includes(`0x${(buf.length - 100).toString(16).toUpperCase()}`), 'hex: search runs through the whole big file');

// ── File Compare ──
await openTool(page, 'file-compare');
await upload(page, ['project/notes/todo.txt', 'project/notes/todo copy.txt']);
await page.waitForSelector('[data-verdict]');
check((await page.locator('[data-verdict]').getAttribute('data-verdict')) === 'same', 'compare: identical files');
await openTool(page, 'file-compare');
await upload(page, ['compare-a.txt', 'compare-b.txt']);
await page.waitForSelector('[data-verdict=different]');
check((await text('[data-verdict]')).includes('1 changed, 1 added, 0 removed'), 'compare: text changes counted by line');
check((await page.locator('[data-textdiff] tr[data-kind=change]').count()) === 1, 'compare: changed line shown side by side');
{
  const { path } = await action(page, 'Save as patch');
  const p = readFileSync(path, 'utf8');
  check(p.includes('-line two') && p.includes('+line 2') && p.includes('+line five'), 'compare: patch file');
}
await page.getByText('Bytes', { exact: true }).click();
await page.waitForSelector('[data-stat="Bytes that differ"]');
check(true, 'compare: text files can be compared byte by byte too');
await openTool(page, 'file-compare');
await upload(page, ['compare-a.bin', 'compare-b.bin']);
await page.waitForSelector('[data-stat="Bytes that differ"]');
check((await stat('Bytes that differ')).includes('3') && (await stat('Places')).includes('2') && (await stat('First difference')).includes('0x64'), 'compare: 3 bytes differ in 2 places, first at 0x64');
await page.locator('[data-range="3000"]').click();
await page.waitForFunction(() => document.querySelector('[data-hexpair]')?.textContent?.includes('00000BB0'), null, { timeout: 5000 }).catch(() => {});
check((await page.locator('main').textContent()).includes('At 0xBB8') && (await page.locator('[data-hexpair]').textContent()).includes('00000BB0'), 'compare: pick a place to see both files\' bytes');
{
  const { path } = await action(page, 'Save list of differences');
  check(readFileSync(path, 'utf8').trim().split('\n').length === 3, 'compare: list of differences');
}
await page.getByRole('button', { name: 'Swap' }).click();
await page.waitForFunction(() => document.querySelector('[data-side=First]')?.textContent?.includes('compare-b.bin'), null, { timeout: 5000 }).catch(() => {});
check((await page.locator('[data-side=First]').textContent()).includes('compare-b.bin'), 'compare: swap');

await finish(browser, errors, 'inspect');
