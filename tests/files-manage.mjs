// Browser tests for File Size Analyzer, Folder Overview, Batch Rename,
// Duplicate File Finder and Batch Image Processor. Needs: npm run dev, and
// tests/make-files-fixtures.mjs run once.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { ZipReader, BlobReader, Uint8ArrayWriter, configure } from '@zip.js/zip.js';
import { start, openTool, upload, action, check, finish, fx, out } from './lib.mjs';

configure({ useWebWorkers: false });
const { browser, page, errors } = await start();
const stat = (label) => page.locator(`[data-stat="${label}"]`).textContent();
const folder = () => page.locator('input[aria-label="Choose folder"]').first().setInputFiles(fx('project'));
async function zipNames(path) {
  const r = new ZipReader(new BlobReader(new Blob([readFileSync(path)])));
  const e = await r.getEntries();
  return Object.fromEntries(e.filter((x) => !x.directory).map((x) => [x.filename, () => x.getData(new Uint8ArrayWriter())]));
}
const walk = (d, p = '') => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n), `${p}${n}/`) : [{ path: `${p}${n}`, size: statSync(join(d, n)).size }]));
const files = walk(fx('project'));
const total = files.reduce((n, f) => n + f.size, 0);

// ── File Size Analyzer ──
await openTool(page, 'file-size-analyzer');
await folder();
await page.waitForSelector('[data-stat=Files]');
check((await stat('Files')).includes(String(files.length)), `sizes: ${files.length} files`);
check((await stat('Total')).includes(total.toLocaleString('en-US')), 'sizes: total in bytes is right');
check((await page.locator('[data-bar=Documents]').count()) === 1 && (await page.locator('[data-bar=Spreadsheets]').textContent()).includes('2 files'), 'sizes: grouped by kind');
await page.getByText('Extension', { exact: true }).click();
check((await page.locator('[data-bar=".csv"]').textContent()).includes('2 files'), 'sizes: grouped by extension');
await page.locator('fieldset', { hasText: 'Group by' }).getByText('Folder', { exact: true }).click();
check((await page.locator('[data-bar="project/data"]').count()) === 1, 'sizes: grouped by folder');
check((await page.locator('[data-biggest] tbody tr').first().textContent()).includes('random.bin'), 'sizes: biggest file first');
const kb = (await stat('Total')).match(/^Total([\d.]+ [KMGT]?B)/)?.[1];
await page.getByText('1024 bytes').click();
const kib = (await stat('Total')).match(/^Total([\d.]+ [KMGT]?B)/)?.[1];
check(kb === '1.03 MB' && kib === '1008 KB', `sizes: 1000 vs 1024 units (${kb} / ${kib})`);
check((await page.locator('[data-bands] th').count()) >= 4, 'sizes: size bands drawn');
{
  const { path } = await action(page, 'Save report');
  const rows = readFileSync(path, 'utf8').trim().split('\n');
  check(rows.length === files.length + 1 && rows[1].startsWith('random.bin'), 'sizes: report lists every file, biggest first');
}

// ── Folder Overview ──
await openTool(page, 'folder-overview');
await folder();
await page.waitForSelector('[data-stat=Folders]');
check((await stat('Files')).includes('13') && (await stat('Folders')).includes('7') && (await stat('Deepest')).includes('3 levels') && (await stat('Empty files')).includes('1'), 'folder: 13 files, 7 folders, 3 levels, 1 empty');
check((await page.locator('[role=treeitem]').nth(1).getAttribute('data-path')) === 'project/docs', 'folder: biggest sub-folder first');
await page.locator('[data-big-folders] button', { hasText: 'project/data/old' }).click();
check((await page.locator('[role=treeitem][data-path="project/data/old"]').getAttribute('aria-selected')) === 'true', 'folder: clicking a big folder opens it in the tree');
{
  const { path } = await action(page, 'Save tree');
  const t = readFileSync(path, 'utf8');
  check(t.startsWith('project/') && t.includes('├── docs/') && t.includes('random.bin') && t.includes('└── '), 'folder: text tree');
}
{
  const { path } = await action(page, 'Save JSON');
  const j = JSON.parse(readFileSync(path, 'utf8'));
  check(j.children[0].name === 'project' && j.children[0].files === 13, 'folder: JSON tree');
}
{
  const { path } = await action(page, 'Save list');
  check(readFileSync(path, 'utf8').trim().split('\n').length === 14, 'folder: CSV list');
}

// ── Batch Rename ──
await openTool(page, 'batch-rename');
await folder();
await page.waitForSelector('[data-names]');
const newOf = (old) => page.locator(`[data-old="${old}"] [data-new]`).first().textContent();
await page.getByRole('textbox', { name: 'Pattern', exact: true }).fill('{n} {name}');
await page.locator('fieldset', { hasText: 'Order' }).getByText('Name', { exact: true }).click();
await page.locator('fieldset', { hasText: 'Spaces' }).getByText('a-b').click();
check((await newOf('random.bin')) === '01-random.bin' && (await newOf('README.md')) === '13-README.md', 'rename: numbers in name order', `${await newOf('random.bin')} ${await newOf('README.md')}`);
await page.getByLabel('Digits').fill('3');
check((await newOf('random.bin')) === '001-random.bin', 'rename: number digits');
{
  const { path } = await action(page, 'Save renamed files');
  const names = Object.keys(await zipNames(path));
  check(names.length === 13 && names.includes('project/big/001-random.bin') && names.includes('project/notes/012-todo.txt'), 'rename: ZIP keeps folders, new names', names.slice(0, 3).join(','));
}
await page.getByRole('button', { name: 'Reset rules' }).click();
await page.getByLabel('Find', { exact: true }).fill('todo');
await page.getByLabel('Replace with').fill('task');
check((await newOf('todo copy.txt')) === 'task copy.txt', 'rename: find and replace');
await page.locator('fieldset', { hasText: 'Capitals' }).getByText('ABC', { exact: true }).click();
check((await newOf('todo copy.txt')) === 'TASK COPY.txt', 'rename: capitals, extension kept');
await page.getByRole('button', { name: 'Reset rules' }).click();
await page.getByText('Use a pattern').click();
await page.getByLabel('Find', { exact: true }).fill('^(\\w+) .*$');
await page.getByLabel('Replace with').fill('$1');
{
  const pair = [await newOf('todo copy.txt'), await newOf('todo.txt')].sort().join(',');
  check(pair === 'todo (2).txt,todo.txt' && (await page.locator('[data-count]').textContent()).includes('1 would clash'), 'rename: pattern with a group; a clash gets a number', pair);
}
await page.getByLabel('Find', { exact: true }).fill('(');
check((await page.locator('aside').last().textContent()).includes('This pattern has a mistake') && (await page.locator('#tool-actions').getByRole('button', { name: /Save renamed/ }).isDisabled()), 'rename: a broken pattern is caught');
await openTool(page, 'batch-rename');
await upload(page, ['gps.jpg', 'photo.jpg']);
await page.waitForSelector('[data-names]');
await page.getByRole('textbox', { name: 'Pattern', exact: true }).fill('{taken} {name}');
await page.waitForFunction(() => document.querySelector('[data-old="gps.jpg"] [data-new]')?.textContent?.startsWith('2024-05-17'), null, { timeout: 10000 }).catch(() => {});
check((await newOf('gps.jpg')) === '2024-05-17 gps.jpg', 'rename: date the photo was taken', await newOf('gps.jpg'));
{
  const { path } = await action(page, 'Save list');
  check(readFileSync(path, 'utf8').includes('2024-05-17 gps.jpg'), 'rename: list of old and new names');
}

// ── Duplicate File Finder ──
await openTool(page, 'duplicate-file-finder');
await folder();
await page.waitForFunction(() => /\d/.test(document.querySelector('[data-stat="Sets of copies"]')?.textContent ?? ''));
check((await stat('Sets of copies')).includes('2') && (await stat('Extra copies')).includes('2'), 'dupes: 2 sets of copies found, names differ');
check((await stat('Files checked')).includes('1 empty file skipped'), 'dupes: empty files are not called copies');
check(await page.getByLabel('Keep project/notes/todo.txt').isChecked() && !(await page.getByLabel('Keep project/notes/todo copy.txt').isChecked()), 'dupes: keeps the first, leaves out the copy');
{
  const { path } = await action(page, 'Save without copies');
  const names = Object.keys(await zipNames(path));
  check(names.length === 11 && !names.includes('project/notes/todo copy.txt') && !names.includes('project/data/old/sales-backup.csv'), 'dupes: ZIP without the copies', `${names.length}`);
}
await page.locator('fieldset', { hasText: "Keep the copy that's" }).getByText('Oldest').click();
check(await page.getByLabel('Keep project/notes/todo.txt').isChecked(), 'dupes: keep the oldest');
await page.locator('fieldset', { hasText: "Keep the copy that's" }).getByText('Newest').click();
await page.waitForFunction(() => (document.querySelector('[aria-label="Keep project/notes/todo copy.txt"]'))?.checked, null, { timeout: 3000 }).catch(() => {});
check(await page.getByLabel('Keep project/notes/todo copy.txt').isChecked() && !(await page.getByLabel('Keep project/notes/todo.txt').isChecked()), 'dupes: keep the newest');
await page.locator('input[aria-label="Choose files"]').first().setInputFiles([fx('photo-small.jpg')]);
await page.getByText('Also find look-alike photos').click();
await page.waitForSelector('[data-group=near]', { timeout: 15000 });
const near = await page.locator('[data-group=near]').textContent();
check(near.includes('photo.jpg') && near.includes('photo-small.jpg') && (await page.locator('[data-group=near]').count()) === 1, 'dupes: a resized copy of a photo is found as a look-alike');
{
  await page.getByRole('button', { name: 'Save report' }).click();
}

// ── Batch Image Processor ──
const dims = (p) => {
  const o = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', p], { encoding: 'utf8' });
  return `${o.match(/pixelWidth: (\d+)/)[1]}x${o.match(/pixelHeight: (\d+)/)[1]}`;
};
await openTool(page, 'batch-image-processor');
await upload(page, ['photo.jpg', 'wide.png', 'tall.jpg']);
await page.waitForSelector('[data-item="tall.jpg"] [data-name]');
await page.getByLabel('Longest side').fill('400');
await page.getByText('Rename').click();
await page.getByLabel('New name').fill('trip-{n}');
let plain;
{
  const { path } = await action(page, 'Process all', 'bip-plain.zip');
  const z = await zipNames(path);
  const names = Object.keys(z).sort();
  check(names.join(',') === 'trip-01.jpg,trip-02.png,trip-03.jpg', 'images: renamed with numbers, formats kept', names.join(','));
  const sizes = [];
  for (const n of names) {
    const p = out(`bip-${n}`);
    const { writeFileSync } = await import('node:fs');
    writeFileSync(p, await z[n]());
    sizes.push(dims(p));
  }
  check(sizes.join(',') === '400x248,400x236,247x400', 'images: longest side 400 px, shape kept', sizes.join(','));
  plain = createHash('sha256').update(await z['trip-01.jpg']()).digest('hex');
}
await page.getByText('Add a text watermark').click();
await page.getByRole('textbox', { name: 'Watermark' }).fill('© Test');
await page.locator('fieldset', { hasText: 'Save as' }).getByText('WebP').click();
{
  const { path } = await action(page, 'Process all', 'bip-mark.zip');
  const z = await zipNames(path);
  const names = Object.keys(z).sort();
  check(names.every((n) => n.endsWith('.webp')), 'images: converted to WebP');
}
await page.locator('fieldset', { hasText: 'Save as' }).getByText('Same').click();
{
  const { path } = await action(page, 'Process all', 'bip-mark2.zip');
  const z = await zipNames(path);
  const marked = createHash('sha256').update(await z['trip-01.jpg']()).digest('hex');
  check(marked !== plain, 'images: watermark changes the picture');
}
await page.locator('fieldset', { hasText: 'Size' }).first().getByText('Keep', { exact: true }).click();
await page.waitForTimeout(300);
{
  const t = await page.locator('[data-item="photo.jpg"]').textContent();
  check(t.includes('800×495') && !t.includes('→ 400'), 'images: "Keep" leaves the size alone', t);
}

await finish(browser, errors, 'manage');
